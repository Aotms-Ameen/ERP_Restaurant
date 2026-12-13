// Shared 🎡 geometry + label layout for every Party Animal wheel (TRY MY LUCK, Get Drink & Hint, Party Star).
// Client-safe (no node APIs). The SERVER already picks the winner; the phone only animates to that slice.

export const CX = 130;
export const CY = 130;
export const R = 100;
export const VIEW = 260;
// v16.2: a longer, strongly-eased spin (starts fast, visibly slows, settles on the server result).
// v16.3: cruise at a lively pace for up to 10s, then ease down only after a tap or the timer.
export const CRUISE_MS = 10_000;
export const CRUISE_REDUCED_MS = 3_000;
export const CRUISE_PERIOD_MS = 750; // legacy (v16.3 constant cruise)
export const SPIN_MS = 5800; // fallback duration
export const SPIN_TURNS = 5;
export const SPIN_EASE = 'cubic-bezier(0.08, 0.82, 0.05, 1)';
export const REDUCE_SPIN_MS = 800;
// v16.4: cruise ACCELERATES (faster and faster). On tap/timeout the wheel only DECELERATES
// from its current speed down to a stop on the server slice — it must never speed up after the click.
export const CRUISE_W0 = 220;      // deg/s at t=0
export const CRUISE_WMAX = 1080;   // deg/s cap (~3 turns/s)
export const CRUISE_ACCEL = 90;    // deg/s² — reaches max in ~9.5s
export const MIN_STOP_MS = 2500;
export const REDUCE_W0 = 180;
export const REDUCE_WMAX = 360;
export const REDUCE_ACCEL = 80;

export function pt(angle, r, cx = CX, cy = CY) {
  const a = (angle * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

export function sliceArcs(slices, colorOf) {
  const list = slices || [];
  const total = list.reduce((a, s) => a + (Number(s.pct) || 0), 0) || 1;
  let acc = 0;
  return list.map((s, i) => {
    const a0 = (acc / total) * 360;
    acc += Number(s.pct) || 0;
    const a1 = (acc / total) * 360;
    return { ...s, a0, a1, mid: (a0 + a1) / 2, deg: a1 - a0, color: s.color || (colorOf ? colorOf(s, i) : '#ffb27a') };
  });
}

export function wrapWords(words, maxLen) {
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && next.length > maxLen) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

// Fit a slice label at 390px: wrap / smaller type, always INSIDE the rim (outside looked ugly).
function splitLong(words, maxLen) {
  const out = [];
  for (const w of words) {
    if (w.length <= maxLen) out.push(w);
    else {
      // Prefer a natural split for "Everyone"
      if (/^everyone$/i.test(w)) { out.push('Every', 'one'); continue; }
      for (let i = 0; i < w.length; i += maxLen) out.push(w.slice(i, i + maxLen));
    }
  }
  return out;
}
function scriptTokens(label, maxLen) {
  const s = String(label || '').trim();
  if (!s) return ['?'];
  const cjk = /[\u4e00-\u9fff\u3400-\u4dbf]/;
  const thai = /[\u0E00-\u0E7F]/;
  if ((cjk.test(s) || thai.test(s)) && !/\s/.test(s)) {
    const size = s.length <= 4 ? s.length : (s.length <= 8 ? 2 : 3);
    const out = [];
    for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size));
    return out;
  }
  return splitLong(s.split(/\s+/).filter(Boolean), maxLen);
}
export function fitLabel(label, deg) {
  const raw = String(label || '').trim();
  if (raw.includes(' / ')) {
    const parts = raw.split(' / ').map((s) => s.trim()).filter(Boolean);
    const fits = parts.map((p) => fitLabel(p, deg));
    const lines = fits.flatMap((f) => f.lines);
    const font = Math.max(5.5, Math.min(...fits.map((f) => f.font)) * (parts.length > 1 ? 0.9 : 1));
    const r = Math.min(...fits.map((f) => f.r));
    return { lines: lines.length ? lines : ['?'], font, r, outside: false };
  }
  const words = scriptTokens(raw, deg >= 30 ? 10 : 6);
  const src = words.length ? words : ['?'];
  if (deg >= 48) {
    const lines = wrapWords(src, deg >= 70 ? 14 : 10);
    const long = lines.some((l) => l.length > 11);
    return { lines, font: long ? 8.2 : 9.6, r: 56, outside: false };
  }
  if (deg >= 30) {
    return { lines: wrapWords(src, 8), font: 7.6, r: 62, outside: false };
  }
  // Tight slices (5% ≈ 18°, or a 16-player Party Star wheel): sit near the rim but still inside.
  return { lines: wrapWords(src, 6), font: deg >= 22 ? 6.6 : 6.1, r: 84, outside: false };
}

export function layoutLabels(arcs) {
  return (arcs || []).map((a, i) => {
    const fit = fitLabel(a.shortLabel || a.label, a.deg);
    return { ...a, ...fit, r: fit.r, outside: false };
  });
}

const CHAR_W = 0.62;
const LINE_GAP = 1.15;

export function labelBoxes(laid) {
  const boxes = [];
  for (const a of laid) {
    const lineH = a.font * LINE_GAP;
    const n = a.lines.length;
    const rot = a.outside ? 0 : (a.mid * Math.PI) / 180;
    a.lines.forEach((line, i) => {
      const w = Math.max(1, line.length) * a.font * CHAR_W;
      const r = a.outside ? a.r + i * lineH : a.r + (i - (n - 1) / 2) * lineH;
      const [cx, cy] = pt(a.mid, r);
      boxes.push({ cx, cy, w, h: a.font, rot, id: a.id, line });
    });
  }
  return boxes;
}

function corners(b) {
  const hw = b.w / 2, hh = b.h / 2, c = Math.cos(b.rot), s = Math.sin(b.rot);
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [b.cx + x * c - y * s, b.cy + x * s + y * c]);
}

export function boxesOverlap(a, b) {
  const ca = corners(a), cb = corners(b);
  const axes = [];
  for (const pts of [ca, cb]) {
    for (let i = 0; i < 4; i++) {
      const x = pts[(i + 1) % 4][0] - pts[i][0], y = pts[(i + 1) % 4][1] - pts[i][1];
      const len = Math.hypot(x, y) || 1;
      axes.push([-y / len, x / len]);
    }
  }
  for (const [ax, ay] of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const [x, y] of ca) { const p = x * ax + y * ay; minA = Math.min(minA, p); maxA = Math.max(maxA, p); }
    for (const [x, y] of cb) { const p = x * ax + y * ay; minB = Math.min(minB, p); maxB = Math.max(maxB, p); }
    if (maxA < minB || maxB < minA) return false;
  }
  return true;
}

export function overlappingPairs(boxes) {
  const pairs = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxes[i].id === boxes[j].id) continue;
      if (boxesOverlap(boxes[i], boxes[j])) pairs.push([boxes[i], boxes[j]]);
    }
  }
  return pairs;
}

// Pointer sits at 0° (top). Rotate the wheel by (360×turns − landing angle) so that point ends under the pointer.
export function landingAngle(win, turns = SPIN_TURNS, u = 0.5) {
  const t = Math.min(1, Math.max(0, u));
  const inside = win.a0 + (win.a1 - win.a0) * (0.22 + t * 0.56);
  return 360 * turns - inside;
}

// From a cruise angle (any number of turns already), ease down so the pointer lands inside the winner slice.
export function landingFrom(currentDeg, win, turns = SPIN_TURNS, u = 0.5) {
  const t = Math.min(1, Math.max(0, u));
  const inside = win.a0 + (win.a1 - win.a0) * (0.22 + t * 0.56);
  const land = ((-inside) % 360 + 360) % 360;
  const cur = ((currentDeg % 360) + 360) % 360;
  let extra = (land - cur + 360) % 360;
  if (extra < 30) extra += 360;
  return currentDeg + extra + 360 * turns;
}

export function cruiseSpeed(elapsedMs, reduced = false) {
  const w0 = reduced ? REDUCE_W0 : CRUISE_W0;
  const wMax = reduced ? REDUCE_WMAX : CRUISE_WMAX;
  const acc = reduced ? REDUCE_ACCEL : CRUISE_ACCEL;
  const t = Math.max(0, elapsedMs) / 1000;
  return Math.min(wMax, w0 + acc * t);
}

// Constant deceleration from `speed` deg/s down to 0 that lands inside the winner slice.
// The planned speed is monotonically decreasing — it never increases after the click.
export function stopPlan(currentDeg, speed, win, turns = 2, u = 0.5, minMs = MIN_STOP_MS) {
  const omega = Math.max(40, Number(speed) || 0);
  let tTurns = Math.max(1, turns);
  let end = landingFrom(currentDeg, win, tTurns, u);
  let s = end - currentDeg;
  const need = omega * (minMs / 1000) / 2; // s = ω T / 2 for stop from ω in time T
  while (s < need && tTurns < 16) {
    tTurns += 1;
    end = landingFrom(currentDeg, win, tTurns, u);
    s = end - currentDeg;
  }
  const accel = -(omega * omega) / (2 * s); // negative
  const durationMs = (2 * s / omega) * 1000;
  return { end, speed: omega, accel, durationMs, distance: s };
}

// Sample the stop plan: theta and omega at t milliseconds after the click. omega only falls.
export function stopAt(plan, tMs) {
  const t = Math.max(0, Math.min(plan.durationMs, tMs)) / 1000;
  const omega = Math.max(0, plan.speed + plan.accel * t);
  const theta = (plan.end - plan.distance) + plan.speed * t + 0.5 * plan.accel * t * t;
  return { theta, speed: omega };
}

export function angleUnderPointer(rotation, original) {
  const a = ((original + rotation) % 360 + 360) % 360;
  return a > 180 ? a - 360 : a;
}

export function landedOn(win, rotation) {
  const a = ((win.mid + rotation) % 360 + 360) % 360;
  // mid of the winner should sit near 0° (the pointer); allow the full slice
  const lo = ((win.a0 + rotation) % 360 + 360) % 360;
  const hi = ((win.a1 + rotation) % 360 + 360) % 360;
  if (lo <= hi) return lo <= 0 && 0 <= hi || lo <= 360 && 0 <= hi && lo > hi;
  return 0 >= lo || 0 <= hi;
}

export function pointerHits(win, rotation, eps = 0.05) {
  // 0° after rotation is inside (a0, a1), with a tiny epsilon so a boundary still counts
  const p = ((0 - rotation) % 360 + 360) % 360; // pre-rotation angle now under the pointer
  const lo = win.a0 + eps, hi = win.a1 - eps;
  if (win.a1 - win.a0 >= 360 - 1e-6) return true;
  if (lo <= hi) return p >= lo && p <= hi;
  return p >= lo || p <= hi;
}
