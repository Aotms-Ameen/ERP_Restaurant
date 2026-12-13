import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sliceArcs, fitLabel, layoutLabels, labelBoxes, overlappingPairs,
  landingAngle, landingFrom, pointerHits, SPIN_TURNS, SPIN_MS, CRUISE_MS,
  cruiseSpeed, stopPlan, stopAt , CRUISE_W0, CRUISE_WMAX,
} from './spin-wheel.js';
import { luckSlices, hintSlices } from './dragon-gate/engine.js';

const names = (n) => Array.from({ length: n }, (_, i) => ({ id: `P${i + 1}`, label: `Player${i + 1}`, pct: 100 / n }));

function pairsOf(slices) {
  const laid = layoutLabels(sliceArcs(slices, (_, i) => '#000'));
  return { laid, pairs: overlappingPairs(labelBoxes(laid)) };
}

describe('v16.2 wheel labels', () => {
  it('wraps long labels on wide slices and puts tight slices just outside the rim', () => {
    const wide = fitLabel('1 shot, no hint', 90);
    assert.equal(wide.outside, false);
    assert.ok(wide.lines.length >= 1);
    const tight = fitLabel('Everyone', 18);
    assert.equal(tight.outside, false);
    assert.ok(tight.r < 100); // inside the rim (R=100)
    assert.ok(tight.lines.join(' ').toLowerCase().includes('every'));
    const mid = fitLabel('Pay double', 36);
    assert.equal(mid.outside, false);
  });

  for (const [name, slices] of [
    ['TRY MY LUCK (coins)', luckSlices('normal', 'coins').map((s) => ({ id: s.id, label: s.label, pct: s.pct }))],
    ['TRY MY LUCK (real)', luckSlices('normal', 'real').map((s) => ({ id: s.id, label: s.label, pct: s.pct }))],
    ['TRY MY LUCK (star, real)', luckSlices('star', 'real').map((s) => ({ id: s.id, label: s.label, pct: s.pct }))],
    ['Get Drink & Hint', hintSlices().map((s) => ({ id: s.id, label: s.label, pct: s.pct }))],
    ['Party Star 2 players', names(2)],
    ['Party Star 16 players', names(16)],
  ]) {
    it(`no overlapping labels: ${name}`, () => {
      const { laid, pairs } = pairsOf(slices);
      assert.equal(laid.length, slices.length);
      assert.ok(laid.every((a) => a.lines.join(' ').trim().length > 0));
      assert.deepEqual(pairs, [], pairs.map(([a, b]) => `${a.line}×${b.line}`).join(', '));
    });
  }
});

describe('v16.2 spin landing', () => {
  it('cruises for 10 seconds, then eases down over several seconds (reveal stays until a tap)', () => {
    assert.equal(CRUISE_MS, 10_000);
    assert.ok(SPIN_MS >= 5000);
  });
  it('the pointer sits inside the already-chosen winner slice at the end of the spin', () => {
    const arcs = sliceArcs(luckSlices('normal', 'real').map((s) => ({ id: s.id, label: s.label, pct: s.pct })));
    for (const win of arcs) {
      for (const u of [0, 0.3, 0.5, 0.8, 1]) {
        const rot = landingAngle(win, SPIN_TURNS, u);
        assert.ok(pointerHits(win, rot), `${win.id} u=${u} rot=${rot}`);
      }
    }
    const many = sliceArcs(names(16));
    for (const win of many) assert.ok(pointerHits(win, landingAngle(win, SPIN_TURNS, 0.4)), win.id);
  });
  it('eases down from any cruise angle onto the already-chosen winner', () => {
    const arcs = sliceArcs(luckSlices('normal', 'real').map((s) => ({ id: s.id, label: s.label, pct: s.pct })));
    for (const current of [0, 40, 190, 359.5, 1440, -30]) {
      for (const win of arcs) {
        const end = landingFrom(current, win, SPIN_TURNS, 0.5);
        assert.ok(end >= current + 360 * SPIN_TURNS, 'always keeps turning forward');
        assert.ok(pointerHits(win, end), `${win.id} from ${current} → ${end}`);
      }
    }
  });
});


describe('v16.4 labels stay inside the rim', () => {
  it('never places a label outside, including Everyone and a 16-player Party Star wheel', () => {
    const cases = [
      luckSlices('normal', 'coins').map((s) => ({ id: s.id, label: s.shortLabel || s.label, pct: s.pct })),
      luckSlices('normal', 'real').map((s) => ({ id: s.id, label: s.shortLabel || s.label, pct: s.pct })),
      hintSlices().map((s) => ({ id: s.id, label: s.shortLabel || s.label, pct: s.pct })),
      names(16),
      [{ id: 'all', label: 'Everyone', shortLabel: 'Everyone', pct: 5 }, { id: 'rest', label: 'Rest', pct: 95 }],
    ];
    for (const slices of cases) {
      const { laid } = pairsOf(slices);
      assert.ok(laid.every((a) => a.outside === false && a.r < 100), laid.filter((a) => a.outside || a.r >= 100).map((a) => a.label || a.lines).join(','));
    }
  });
});

describe('v16.4 cruise accelerates, stop only decelerates', () => {
  it('cruise speed only increases over the 10s window, and never exceeds the cap', () => {
    const samples = [0, 500, 1500, 4000, 8000, 10000].map((ms) => cruiseSpeed(ms));
    for (let i = 1; i < samples.length; i++) assert.ok(samples[i] >= samples[i - 1], `${samples[i - 1]} → ${samples[i]}`);
    assert.ok(samples[0] >= CRUISE_W0 - 1);
    assert.ok(samples.at(-1) <= CRUISE_WMAX + 1);
    assert.ok(samples[0] < samples[3]);
  });
  it('after a click the planned speed only falls, and the pointer still lands on the winner', () => {
    const arcs = sliceArcs(luckSlices('normal', 'real').map((s) => ({ id: s.id, label: s.label, pct: s.pct })));
    for (const current of [0, 40, 190, 900]) {
      for (const omega of [220, 500, 1080]) {
        for (const win of arcs) {
          const plan = stopPlan(current, omega, win, 2, 0.5);
          assert.ok(plan.accel < 0, 'deceleration only');
          let prev = plan.speed + 1;
          for (const t of [0, 200, 600, 1200, plan.durationMs / 2, plan.durationMs]) {
            const { speed, theta } = stopAt(plan, t);
            assert.ok(speed <= prev + 1e-6, `speed rose ${prev} → ${speed} at t=${t}`);
            prev = speed;
            if (t === 0) assert.ok(Math.abs(speed - omega) < 1 || speed <= omega);
          }
          const end = stopAt(plan, plan.durationMs);
          assert.ok(end.speed <= 1e-3);
          assert.ok(pointerHits(win, end.theta), `${win.id} from ${current} @${omega} → ${end.theta}`);
        }
      }
    }
  });
});
