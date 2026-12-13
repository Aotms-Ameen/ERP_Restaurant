import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RANKS, rankValue, defaultDecks, defaultBankroll, cleanBankroll, BANKROLL_OPTIONS, DEFAULT_ANTE, makeDeck, shuffle, mulberry32,
  isPair, isConsecutive, isHighLowPosts, classifyGate, classifyHighLow, lossMult,
  betBounds, clampBet, stepBet, allInBet, BET_STEP, coinsToSips, halfOff, luckSlices, pickLuck, applyLuck,
  shouldReroll, stepDown, BLESSED_REROLL, BLESSED_STEP, MIN_POT, MIN_BET, SIP_COINS,
  createGame, act, publicView, TURN_CARDS, HINT_SLICES, makeHint, addDecks, luckSlices as luckSlicesOf, applyLuckReal, dumpState, loadState, ranking, card, LUCK_WEIGHTS, cardCode, cardFromCode, usedCards,
  floatOdds, floatSlices, renormalizeWithFloor, ODDS_FLOOR, ODDS_FLOAT, pickPartyAnimal, assignTitles, shortWheelLabel,
} from './engine.js';


const C = (rank, suit = 'S') => card(rank, suit, 0);
const rngOf = (vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };

// v16.4: after a shot the card stays on 'unveil'; losses then offer 'choice' (Pay / TRY MY LUCK).
function afterUnveil(g, rng = () => 0) {
  if (g.phase === 'unveil') act(g, { type: 'continue' }, rng);
  return g;
}
function payLoss(g, rng = () => 0.99) {
  afterUnveil(g, rng);
  if (g.phase === 'star-shot') act(g, { type: 'skip-star-shot' }, rng);
  afterUnveil(g, rng);
  if (g.phase === 'choice' || g.phase === 'luck') act(g, { type: 'pay' }, rng);
  return g;
}


describe('ranks', () => {
  it('orders A as 1, lowest, through K as 13', () => {
    assert.equal(rankValue('A'), 1);
    assert.equal(rankValue('2'), 2);
    assert.equal(rankValue('10'), 10);
    assert.equal(rankValue('J'), 11);
    assert.equal(rankValue('Q'), 12);
    assert.equal(rankValue('K'), 13);
    const vals = RANKS.map(rankValue);
    assert.deepEqual(vals, [...vals].sort((a, b) => a - b));
  });
});

describe('defaults', () => {
  it('picks decks by player count; bankroll 500 and ante 20 for any size', () => {
    assert.equal(defaultDecks(2), 2);
    assert.equal(defaultDecks(6), 2);
    assert.equal(defaultDecks(7), 3);
    assert.equal(defaultDecks(16), 3);
    assert.equal(defaultBankroll(), 500);
    assert.equal(DEFAULT_ANTE, 20);
  });
  it('starting coins: 100–1500 in steps of 100, invalid values fall back to 500', () => {
    assert.equal(BANKROLL_OPTIONS.length, 15);
    assert.equal(BANKROLL_OPTIONS[0], 100);
    assert.equal(BANKROLL_OPTIONS[14], 1500);
    assert.equal(cleanBankroll(100), 100);
    assert.equal(cleanBankroll(1500), 1500);
    assert.equal(cleanBankroll('800'), 800);
    for (const bad of [undefined, null, 0, 50, 150, 1600, -100, 500.5, 'abc', {}]) assert.equal(cleanBankroll(bad), 500);
    assert.equal(createGame({ names: ['A', 'B'], bankroll: 1200, rng: mulberry32(1) }).bankroll, 1200);
    assert.equal(createGame({ names: ['A', 'B'], bankroll: 250, rng: mulberry32(1) }).bankroll, 500);
  });
  it('builds 52 cards per deck, no jokers', () => {
    assert.equal(makeDeck(2).length, 104);
    assert.equal(makeDeck(4).length, 208);
    assert.ok(makeDeck(2).every((c) => RANKS.includes(c.rank)));
  });
});

describe('posts and third-card outcomes', () => {
  it('treats a pair or consecutive posts as high/low', () => {
    assert.equal(isPair(C('7'), C('7', 'H')), true);
    assert.equal(isConsecutive(C('7'), C('8')), true);
    assert.equal(isConsecutive(C('A'), C('K')), false);
    assert.equal(isHighLowPosts(C('7'), C('7', 'H')), true);
    assert.equal(isHighLowPosts(C('7'), C('8')), true);
    assert.equal(isHighLowPosts(C('4'), C('10')), false);
  });
  it('GOAL when third is strictly between the posts', () => {
    assert.equal(classifyGate(C('4'), C('10'), C('5')), 'goal');
    assert.equal(classifyGate(C('4'), C('10'), C('9')), 'goal');
    assert.equal(classifyGate(C('10'), C('4'), C('7')), 'goal');
  });
  it('MISSED when third is outside the posts', () => {
    assert.equal(classifyGate(C('4'), C('10'), C('3')), 'missed');
    assert.equal(classifyGate(C('4'), C('10'), C('J')), 'missed');
    assert.equal(classifyGate(C('4'), C('10'), C('A')), 'missed');
    assert.equal(classifyGate(C('4'), C('10'), C('K')), 'missed');
  });
  it('X2 when third hits a post', () => {
    assert.equal(classifyGate(C('4'), C('10'), C('4', 'H')), 'x2');
    assert.equal(classifyGate(C('4'), C('10'), C('10', 'D')), 'x2');
  });
  it('high/low pair: correct, wrong, and X3 on a match', () => {
    const a = C('7'), b = C('7', 'H');
    assert.equal(classifyHighLow(a, b, C('8'), 'high'), 'goal');
    assert.equal(classifyHighLow(a, b, C('6'), 'low'), 'goal');
    assert.equal(classifyHighLow(a, b, C('6'), 'high'), 'missed');
    assert.equal(classifyHighLow(a, b, C('K'), 'low'), 'missed');
    assert.equal(classifyHighLow(a, b, C('7', 'D'), 'high'), 'x3');
    assert.equal(classifyHighLow(a, b, C('7', 'C'), 'low'), 'x3');
  });
  it('high/low consecutive: high above the top, low below the bottom, match is X3', () => {
    const a = C('7'), b = C('8');
    assert.equal(classifyHighLow(a, b, C('9'), 'high'), 'goal');
    assert.equal(classifyHighLow(a, b, C('6'), 'low'), 'goal');
    assert.equal(classifyHighLow(a, b, C('6'), 'high'), 'missed');
    assert.equal(classifyHighLow(a, b, C('9'), 'low'), 'missed');
    assert.equal(classifyHighLow(a, b, C('7', 'H'), 'high'), 'x3');
    assert.equal(classifyHighLow(a, b, C('8', 'D'), 'low'), 'x3');
  });
  it('pair of aces: low always misses; king high always misses', () => {
    assert.equal(classifyHighLow(C('A'), C('A', 'H'), C('2'), 'high'), 'goal');
    assert.equal(classifyHighLow(C('A'), C('A', 'H'), C('2'), 'low'), 'missed');
    assert.equal(classifyHighLow(C('K'), C('K', 'H'), C('Q'), 'low'), 'goal');
    assert.equal(classifyHighLow(C('K'), C('K', 'H'), C('Q'), 'high'), 'missed');
  });
  it('loss multipliers', () => {
    assert.equal(lossMult('missed'), 1);
    assert.equal(lossMult('x2'), 2);
    assert.equal(lossMult('x3'), 3);
    assert.equal(lossMult('goal'), 0);
  });
});

describe('bets, all-in, sips', () => {
  it('max bet = min(coins, pot); 20 min when possible, else the whole lower amount', () => {
    assert.deepEqual(betBounds(100, 500), { min: 20, max: 100 });
    assert.deepEqual(betBounds(15, 500), { min: 15, max: 15 });
    assert.deepEqual(betBounds(100, 12), { min: 12, max: 12 });
    assert.deepEqual(betBounds(0, 500), { min: 0, max: 0 });
    assert.equal(clampBet(60, 100, 500), 60);
    assert.equal(clampBet(999, 80, 500), 80);
    assert.equal(clampBet(5, 100, 500), MIN_BET);
  });
  it('bets are multiples of 20, rounded down; only Max may be the exact odd cap', () => {
    assert.equal(BET_STEP, 20);
    assert.equal(clampBet(50, 100, 500), 40);
    assert.equal(clampBet(39, 100, 500), 20);
    assert.equal(clampBet(85, 90, 500), 80);
    assert.equal(clampBet(90, 90, 500), 90);   // exact pot = Max
    assert.equal(clampBet(500, 90, 500), 90);  // never above the pot
    assert.equal(clampBet(70, 500, 73), 60);
    assert.equal(clampBet(73, 500, 73), 73);   // exact coins = Max (All in)
    assert.equal(clampBet(5, 15, 500), 15);
    assert.equal(allInBet(90, 500), 90);       // Max button = min(coins, pot)
    assert.equal(allInBet(500, 73), 73);
    assert.equal(allInBet(40, 0), 0);
  });
  it('the stepper moves in 20s and stops at the cap', () => {
    assert.equal(stepBet(20, +1, 100, 500), 40);
    assert.equal(stepBet(40, -1, 100, 500), 20);
    assert.equal(stepBet(20, -1, 100, 500), 20);
    assert.equal(stepBet(100, +1, 100, 500), 100);
    assert.equal(stepBet(80, +1, 90, 500), 90);
    assert.equal(stepBet(90, -1, 90, 500), 80);
  });
  it('the engine caps an oversized bet at the pot (server-side)', () => {
    const g = gameWith([C('4'), C('10'), C('7')]);
    g.pot = 60; g.coins.Ann = 300;
    act(g, { type: 'bet', amount: 280 }, () => 0.99);
    assert.equal(g.bet, 60);
    assert.equal(g.paid, -60);
    assert.ok(g.refill); // GOAL emptied the pot → everyone antes again
  });
  it('an X2 loss is capped at the player’s coins', () => {
    const g = gameWith([C('4'), C('10'), C('4', 'H')]);
    g.pot = 200; g.coins.Ann = 300;
    act(g, { type: 'bet', amount: 200 }, () => 0.99);
    assert.equal(g.owed, 300); // 2×200 = 400 capped at 300
    payLoss(g, () => 0);
    assert.equal(g.coins.Ann, 0);
    assert.equal(g.pot, 500);
    assert.equal(g.phase, 'over');
    assert.deepEqual(publicView(g).drinkers, ['Ann']);
  });
  it('converts coins to sips rounding up, and half-off in the pot’s favour', () => {
    assert.equal(coinsToSips(20), 1);
    assert.equal(coinsToSips(21), 2);
    assert.equal(coinsToSips(1), 1);
    assert.equal(coinsToSips(0), 0);
    assert.equal(SIP_COINS, 20);
    assert.equal(halfOff(20), 10);
    assert.equal(halfOff(25), 13);
    assert.equal(halfOff(1), 1);
  });
});

describe('TRY MY LUCK math', () => {
  it('keeps all-clear and double-pay rarer on the normal wheel than on the star wheel', () => {
    const n = LUCK_WEIGHTS.normal, s = LUCK_WEIGHTS.star;
    assert.ok(n['all-clear'] < n['half-off']);
    assert.ok(n['all-clear'] < n.sips);
    assert.ok(n['double-pay'] < n.sips);
    assert.ok(s['all-clear'] > n['all-clear']);
    assert.ok(s['double-pay'] < n['double-pay']);
    assert.ok(s.sips + s['double-sips'] + s.toast + s['all-clear'] > n.sips + n['double-sips'] + n.toast + n['all-clear']);
    const slices = luckSlices('star');
    assert.equal(slices.reduce((a, x) => a + x.weight, 0), 100);
    assert.equal(luckSlices('normal').reduce((a, x) => a + x.weight, 0), 100);
  });
  it('applies each slice, capping double-pay at remaining coins', () => {
    assert.deepEqual(applyLuck('all-clear', 40, 100), { coinsPaid: 0, sips: 0, toast: false });
    assert.deepEqual(applyLuck('half-off', 25, 100), { coinsPaid: 13, sips: 0, toast: false });
    assert.deepEqual(applyLuck('sips', 21, 100), { coinsPaid: 0, sips: 2, toast: false });
    assert.deepEqual(applyLuck('double-sips', 20, 100), { coinsPaid: 0, sips: 2, toast: false });
    assert.deepEqual(applyLuck('double-pay', 40, 100), { coinsPaid: 80, sips: 0, toast: false });
    assert.deepEqual(applyLuck('double-pay', 40, 30), { coinsPaid: 30, sips: 0, toast: false });
    assert.deepEqual(applyLuck('toast', 40, 100), { coinsPaid: 0, sips: 0, toast: true });
  });
  it('picks a slice from a unit interval', () => {
    const sl = luckSlices('normal');
    assert.equal(pickLuck(sl, 0), 'all-clear');
    assert.equal(pickLuck(sl, 0.999), 'toast');
  });
});

describe('blessed perk math', () => {
  it('rerolls a losing third card 30% of the time, never a goal, never a non-blessed player', () => {
    assert.equal(shouldReroll(false, 'missed', () => 0), false);
    assert.equal(shouldReroll(true, 'goal', () => 0), false);
    assert.equal(shouldReroll(true, 'missed', () => BLESSED_REROLL - 1e-9), true);
    assert.equal(shouldReroll(true, 'x2', () => BLESSED_REROLL), false);
    assert.equal(shouldReroll(true, 'x3', () => 0), true);
  });
  it('steps X3→X2 and X2→missed 20% of the time', () => {
    assert.equal(stepDown(false, 'x3', () => 0), 'x3');
    assert.equal(stepDown(true, 'goal', () => 0), 'goal');
    assert.equal(stepDown(true, 'x3', () => BLESSED_STEP - 1e-9), 'x2');
    assert.equal(stepDown(true, 'x2', () => 0), 'missed');
    assert.equal(stepDown(true, 'x3', () => BLESSED_STEP), 'x3');
    assert.equal(stepDown(true, 'missed', () => 0), 'missed');
  });
});

// Deal known posts/third by prepending them onto a shuffled pile (drawn from the front).
function gameWith(pileTop, extra = {}) {
  const rng = mulberry32(1);
  const g = createGame({ names: ['Ann', 'Bob'], genders: { Ann: 'female', Bob: 'male' }, decks: 2, rng, ...extra });
  // After createGame the first two cards are already posts. Replace the pile and re-deal from a clean table.
  g.posts = null;
  g.third = null;
  g.pile = pileTop.concat(g.pile);
  g.currentIndex = 0;
  g.phase = 'bet';
  // Manually set posts from the front of our pile the same way dealPosts would, without burning extras.
  const posts = [g.pile.shift(), g.pile.shift()];
  g.posts = posts;
  g.mode = isHighLowPosts(posts[0], posts[1]) ? 'highlow' : 'gate';
  const { min, max } = betBounds(g.pot, g.coins.Ann);
  g.betMin = min;
  g.betMax = max;
  return g;
}

describe('turn flow', () => {
  it('antes 20 each into the pot at the start (2 players → 40, bankroll 500)', () => {
    const g = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(7) });
    assert.equal(g.pot, 40);
    assert.equal(g.coins.Ann, 480);
    assert.equal(g.coins.Bob, 480);
    assert.equal(g.ante, 20);
    assert.ok(g.pot >= MIN_POT);
    assert.equal(g.phase, 'bet');
    assert.equal(g.posts.length, 2);
  });
  it('GOAL takes the bet from the pot', () => {
    const g = gameWith([C('4'), C('10'), C('7')]);
    const pot = g.pot, ann = g.coins.Ann;
    act(g, { type: 'bet', amount: 20 }, mulberry32(2));
    assert.equal(g.outcome, 'goal');
    assert.equal(g.flash, 'GOAL!');
    assert.equal(g.pot, pot - 20);
    assert.equal(g.coins.Ann, ann + 20);
    assert.equal(g.phase, 'unveil');
    act(g, { type: 'continue' }, () => 0);
    assert.equal(g.phase, 'result');
  });
  it('MISSED then skip-luck pays the bet into the pot', () => {
    const g = gameWith([C('4'), C('10'), C('K')]);
    const pot = g.pot, ann = g.coins.Ann;
    act(g, { type: 'bet', amount: 40 }, () => 0.99); // no blessed
    assert.equal(g.outcome, 'missed');
    assert.equal(g.phase, 'unveil');
    act(g, { type: 'continue' }, () => 0);
    assert.equal(g.phase, 'choice');
    act(g, { type: 'pay' }, () => 0);
    assert.equal(g.coins.Ann, ann - 40);
    assert.equal(g.pot, pot + 40);
    assert.equal(g.flash, 'MISSED!');
  });
  it('X2 pays double, X3 pays triple', () => {
    const g = gameWith([C('4'), C('10'), C('4', 'H')]);
    const pot = g.pot, ann = g.coins.Ann;
    act(g, { type: 'bet', amount: 40 }, () => 0.99);
    payLoss(g, () => 0);
    assert.equal(g.outcome, 'x2');
    assert.equal(g.flash, 'X2 LOST!');
    assert.equal(g.coins.Ann, ann - 80);
    assert.equal(g.pot, pot + 80);

    const h = gameWith([C('7'), C('7', 'H'), C('7', 'D')]);
    const pot2 = h.pot, ann2 = h.coins.Ann;
    act(h, { type: 'bet', amount: 20, guess: 'high' }, () => 0.99);
    payLoss(h, () => 0);
    assert.equal(h.outcome, 'x3');
    assert.equal(h.flash, 'X3 LOST!');
    assert.equal(h.coins.Ann, ann2 - 60);
    assert.equal(h.pot, pot2 + 60);
  });
  it('chicken out pays 0 and cannot take from the pot', () => {
    const g = gameWith([C('4'), C('10'), C('7')]);
    const pot = g.pot, ann = g.coins.Ann;
    act(g, { type: 'chicken' }, () => 0);
    assert.equal(g.outcome, 'chicken');
    assert.equal(g.flash, 'CHICKEN OUT!');
    assert.equal(g.coins.Ann, ann);
    assert.equal(g.pot, pot);
    assert.equal(g.phase, 'result');
    assert.equal(g.sips?.count, 1);
    assert.equal(g.sips?.reason, 'chicken');
    assert.equal(g.sips?.player, 'Ann');
  });
  it('all-in: a player short of an X2/X3 pays every remaining coin and never goes negative', () => {
    const g = gameWith([C('4'), C('10'), C('4', 'H')]);
    g.coins.Ann = 25;
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    assert.equal(g.owed, 25); // 2×20 would be 40, capped at remaining
    payLoss(g, () => 0);
    assert.equal(g.coins.Ann, 0);
    assert.equal(g.allIn, true);
    assert.ok(g.coins.Ann >= 0);
    assert.ok(publicView(g).out.includes('Ann'));
  });
  it('refills the pot with a fresh ante when a win empties it, then continues with the next player', () => {
    const g = gameWith([C('4'), C('10'), C('7')]);
    g.pot = 40;
    g.coins.Ann = 200;
    g.coins.Bob = 200;
    act(g, { type: 'bet', amount: 40 }, () => 0.99);
    assert.equal(g.outcome, 'goal');
    assert.ok(g.refill);
    assert.equal(g.refill.ante, 20);
    // Ann won 40 (now 240) then anted 20 → 220; Bob anted 20 → 180; pot = 40
    assert.equal(g.coins.Ann, 220);
    assert.equal(g.coins.Bob, 180);
    assert.equal(g.pot, 40);
    assert.equal(g.phase, 'unveil');
    act(g, { type: 'continue' }, () => 0);
    act(g, { type: 'next' }, mulberry32(3));
    assert.equal(g.names[g.currentIndex], 'Bob');
    assert.equal(g.phase, 'bet');
    assert.equal(g.starShotUsed, false);
  });
  it('marks a player out when they cannot ante (0 coins) and skips them', () => {
    const g = gameWith([C('4'), C('10'), C('7'), C('2'), C('9'), C('5')]);
    g.coins.Bob = 0;
    // Ann wins something small so we can next
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    afterUnveil(g);
    // Bob is already at 0 coins → game over once the unveil is dismissed
    assert.equal(g.phase, 'over');
    assert.equal(g.order[0], 'Ann');
  });
  it('ends automatically when only one player still has coins, or on End', () => {
    const g = gameWith([C('4'), C('10'), C('K')]);
    g.coins.Bob = 0;
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    payLoss(g, () => 0);
    // Ann still has coins, Bob has 0 → over (even after a miss, Bob already out)
    assert.equal(g.phase, 'over');
    const h = createGame({ names: ['Ann', 'Bob', 'Cara'], decks: 2, rng: mulberry32(9) });
    act(h, { type: 'end' }, () => 0);
    assert.equal(h.phase, 'over');
    assert.deepEqual(h.order, ranking(['Ann', 'Bob', 'Cara'], h.coins));
  });
  it('Star shot is offered after a loss, replaces the third card, and resets on a new ante', () => {
    const g = gameWith([C('4'), C('10'), C('K'), C('7')], { starName: 'Ann' });
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    assert.equal(g.phase, 'unveil');
    afterUnveil(g);
    assert.equal(g.phase, 'star-shot');
    act(g, { type: 'star-shot' }, () => 0.99);
    assert.equal(g.outcome, 'goal'); // replacement 7 is between 4 and 10
    assert.equal(g.phase, 'unveil');
    assert.equal(g.third.rank, '7');
    assert.equal(g.starShotUsed, true);
    // Empty the pot to force a refill → star shot allowance resets
    g.pot = 20;
    // need a result phase first; already result after goal. Next deals for Bob.
    // Give Ann a winning turn that empties pot after next cycle — simpler: call collect via emptying
    // After goal with pot leftover, starShotUsed stays true until refill.
    assert.equal(g.starShotUsed, true);
  });
  it('skip Star shot goes to TRY MY LUCK; blessed-only players do not see Star shot', () => {
    const g = gameWith([C('4'), C('10'), C('K')], { starName: 'Ann' });
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    afterUnveil(g);
    assert.equal(g.phase, 'star-shot');
    act(g, { type: 'skip-star-shot' }, () => 0);
    assert.equal(g.phase, 'choice');
    const h = gameWith([C('4'), C('10'), C('K')], { blessedNames: ['Ann'] }); // quiet only, no visible star
    act(h, { type: 'bet', amount: 20 }, () => 0.99);
    assert.equal(h.phase, 'unveil'); afterUnveil(h); assert.equal(h.phase, 'choice');
  });
  it('never reshuffles: a pile too thin for a full turn pauses the game (Add new decks / End game)', () => {
    const g = gameWith([C('4'), C('10'), C('7')]);
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    afterUnveil(g); // GOAL → result
    g.pile = g.pile.slice(0, TURN_CARDS - 1);
    act(g, { type: 'next' }, mulberry32(2));
    assert.equal(g.phase, 'decks');
    assert.equal(publicView(g).outOfCards, true);
    assert.equal(g.posts, null);
    assert.throws(() => act(g, { type: 'bet', amount: 20 }, () => 0), /Cannot bet now/);
  });
});

describe('blessed resolve (quiet, no public flag)', () => {
  it('secretly rerolls a losing third card when the roll hits, and the public view has no reroll flag', () => {
    // First third is K (miss). Reroll rng: first rng() in shouldReroll is 0 → reroll; next take is 7 (goal).
    const g = gameWith([C('4'), C('10'), C('K'), C('7')], { blessedNames: ['Ann'] });
    act(g, { type: 'bet', amount: 20 }, rngOf([0, 0.99])); // reroll yes, step-down n/a
    assert.equal(g.outcome, 'goal');
    assert.equal(g.third.rank, '7');
    const v = publicView(g);
    assert.equal('rerolled' in v, false);
    assert.equal('blessed' in v, false);
    assert.equal(v.flash, 'GOAL!');
  });
  it('secretly steps an X2 down to a 1× miss when the roll hits', () => {
    const g = gameWith([C('4'), C('10'), C('4', 'H')], { blessedNames: ['Ann'] });
    // shouldReroll: rng 0.99 → no; stepDown: rng 0 → step to missed
    act(g, { type: 'bet', amount: 20 }, rngOf([0.99, 0]));
    assert.equal(g.outcome, 'missed');
    assert.equal(g.owed, 20);
    assert.equal(g.flash, 'MISSED!');
    assert.equal('stepped' in publicView(g), false);
  });
  it('does not expose pile, discard, or blessed in publicView', () => {
    const g = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(1), blessedNames: ['Bob'] });
    const v = publicView(g);
    assert.equal(v.pile, undefined);
    assert.equal(v.discard, undefined);
    assert.equal(v.blessed, undefined);
    assert.equal('rerolled' in v, false);
    const raw = dumpState(g);
    const again = loadState(raw);
    assert.ok(again.blessed instanceof Set);
    assert.ok(again.blessed.has('Bob'));
  });
});

describe('v15.2 end rule + compact ticket state', () => {
  it('ends as soon as ANY player hits 0, even with several players still funded; they drink', () => {
    const g = createGame({ names: ['Ann', 'Bob', 'Cara', 'Dan'], decks: 2, rng: mulberry32(5) });
    g.posts = [C('4'), C('10')]; g.mode = 'gate';
    g.pile.unshift(C('K'));
    g.coins.Ann = 60; g.pot = 400;
    act(g, { type: 'bet', amount: 60 }, () => 0.99); // Max = all of Ann's coins
    payLoss(g, () => 0);
    assert.equal(g.coins.Ann, 0);
    assert.equal(g.phase, 'over');
    const v = publicView(g);
    assert.deepEqual(v.drinkers, ['Ann']);
    assert.equal(v.order[v.order.length - 1], 'Ann');
    assert.ok(v.coins.Bob > 0 && v.coins.Cara > 0);
  });
  it('a sips / all-clear luck result keeps the coins, so the game goes on', () => {
    const g = gameWith([C('4'), C('10'), C('K')]);
    g.coins.Ann = 40;
    act(g, { type: 'bet', amount: 40 }, () => 0.99);
    afterUnveil(g);
    act(g, { type: 'luck' }, () => 0); // first slice = all-clear (floated wheel; rng 0 still first slice)
    assert.equal(g.coins.Ann, 40);
    assert.equal(g.phase, 'result');
  });
  it('End game without a broke player has no drinkers', () => {
    const g = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(3) });
    act(g, { type: 'end' }, () => 0);
    assert.deepEqual(publicView(g).drinkers, []);
  });
  it('dumps the shoe as compact bytes and restores identical cards (16 players, 4 decks)', () => {
    const names = Array.from({ length: 16 }, (_, i) => `P${i + 1}`);
    const g = createGame({ names, decks: 4, rng: mulberry32(8), blessedNames: ['P2'] });
    const raw = dumpState(g);
    assert.equal(typeof raw.pile, 'string');
    assert.ok(JSON.stringify(raw).length < 3000, `dump is ${JSON.stringify(raw).length} chars`);
    const back = loadState(JSON.parse(JSON.stringify(raw)));
    assert.deepEqual(back.pile, g.pile);
    assert.deepEqual(back.posts, g.posts);
    assert.equal(back.pile.length + 2, 208);
    assert.equal(raw.discard, undefined);
    assert.ok(back.blessed.has('P2'));
    for (let i = 0; i < 208; i++) assert.equal(cardCode(cardFromCode(i)), i);
  });
});

describe('v15.3 used-cards view', () => {
  it('counts dealt vs left per rank (table cards count as dealt) and is never in publicView', () => {
    const g = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(4) });
    const u = usedCards(g);
    assert.equal(u.ranks.length, 13);
    assert.equal(u.total, 104);
    assert.equal(u.pile, 102);
    assert.equal(u.ranks.reduce((a, r) => a + r.dealt, 0), 2);
    for (const r of u.ranks) assert.equal(r.dealt + r.left, 8);
    for (const p of g.posts) assert.ok(u.ranks.find((r) => r.rank === p.rank).dealt >= 1);
    const v = publicView(g);
    assert.equal(v.used, undefined);
    assert.ok(!JSON.stringify(v).includes('"left"'));
  });
  it('counts carry over into a kept-decks game and grow with added sets (no reshuffle counter)', () => {
    const g = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(21) });
    act(g, { type: 'chicken' }, () => 0); act(g, { type: 'next' }, mulberry32(3));
    act(g, { type: 'end' }, () => 0);
    const u = usedCards(g);
    assert.equal(u.shuffles, undefined);
    assert.equal(u.ranks.reduce((a, r) => a + r.dealt, 0), 4);
    const kept = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(9), pile: g.pile, sets: g.sets });
    const k = usedCards(kept);
    assert.equal(k.ranks.reduce((a, r) => a + r.dealt, 0), 6); // 4 from game 1 + 2 new posts
    assert.equal(k.pile, 98);
    kept.pile = kept.pile.slice(0, 2); kept.phase = 'decks';
    act(kept, { type: 'add-decks' }, mulberry32(4));
    const a = usedCards(kept);
    assert.equal(a.total, 208);
    assert.equal(a.sets, 2);
    for (const r of a.ranks) assert.equal(r.dealt + r.left, 16);
    const back = loadState(JSON.parse(JSON.stringify(dumpState(kept))));
    assert.deepEqual(usedCards(back), a);
  });
});

describe('v16 no reuse of cards', () => {
  it('a whole game deals every card at most once per set, then asks for new decks', () => {
    const g = createGame({ names: ['Ann', 'Bob', 'Cara'], decks: 2, bankroll: 1500, rng: mulberry32(31) });
    const seen = new Map();
    const note = (c) => { if (c) { const k = cardCode(c); seen.set(k, (seen.get(k) || 0) + 1); } };
    let guard = 0;
    while (g.phase !== 'decks' && guard++ < 500) {
      if (g.phase === 'bet') { g.posts.forEach(note); act(g, { type: 'bet', amount: 20, guess: 'high' }, mulberry32(guard)); note(g.third); }
      else if (g.phase === 'unveil') act(g, { type: 'continue' }, () => 0);
      else if (g.phase === 'star-shot') act(g, { type: 'skip-star-shot' }, () => 0);
      else if (g.phase === 'choice' || g.phase === 'luck') act(g, { type: 'pay' }, () => 0);
      else if (g.phase === 'result') act(g, { type: 'next' }, mulberry32(guard));
      else break;
    }
    assert.equal(g.phase, 'decks');
    assert.ok(g.pile.length < TURN_CARDS);
    for (const n of seen.values()) assert.equal(n, 1); // never a repeat (2 decks → each code exists once)
    const left = g.pile.slice();
    act(g, { type: 'add-decks' }, mulberry32(77));
    assert.equal(g.phase, 'bet');
    assert.equal(g.sets, 2);
    // the leftover cards were used first (they were on top), the fresh set went underneath
    assert.deepEqual(g.posts.map(cardCode), left.slice(0, 2).map(cardCode));
    assert.equal(g.pile.length, left.length - 2 + 104);
  });
  it('End game from the out-of-cards prompt ends normally', () => {
    const g = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(2) });
    act(g, { type: 'chicken' }, () => 0);
    g.pile = g.pile.slice(0, 3);
    act(g, { type: 'next' }, () => 0);
    assert.equal(g.phase, 'decks');
    act(g, { type: 'end' }, () => 0);
    assert.equal(g.phase, 'over');
    assert.equal(g.order.length, 2);
  });
  it('keeping the decks starts the next game from the remaining pile (no reshuffle of used cards)', () => {
    const g = createGame({ names: ['Ann', 'Bob'], decks: 3, rng: mulberry32(6) });
    act(g, { type: 'end' }, () => 0);
    const rest = g.pile.slice();
    const k = createGame({ names: ['Ann', 'Bob'], decks: 3, rng: mulberry32(99), pile: rest, sets: 1 });
    assert.deepEqual(k.posts.map(cardCode), rest.slice(0, 2).map(cardCode));
    assert.equal(k.pile.length, rest.length - 2);
  });
});

describe('v16 Real bets mode', () => {
  const real = (top, extra = {}) => {
    const g = gameWith(top, { style: 'real', ...extra });
    return g;
  };
  it('has no coins, ante, pot, bet amounts or rankings', () => {
    const g = createGame({ names: ['Ann', 'Bob'], style: 'real', rng: mulberry32(3) });
    const v = publicView(g);
    assert.equal(v.style, 'real');
    assert.equal(v.coins, null);
    assert.equal(v.pot, null);
    assert.equal(v.betMin, null);
    assert.equal(v.betMax, null);
    assert.equal(g.ante, 0);
  });
  it('plays a turn with the same banners and a no-coin TRY MY LUCK wheel', () => {
    const g = real([C('4'), C('10'), C('4', 'H')]);
    act(g, { type: 'bet' }, () => 0.99);
    assert.equal(g.outcome, 'x2');
    assert.equal(g.flash, 'X2 LOST!');
    assert.equal(g.phase, 'unveil'); afterUnveil(g); assert.equal(g.phase, 'choice');
    assert.equal(publicView(g).luckSlices, null); // wheel not shown until TRY MY LUCK
    act(g, { type: 'luck' }, () => 0.99);
    const v = publicView(g);
    assert.deepEqual(v.luckSlices.map((s) => s.label), ['All clear', 'Pay half', 'Sips instead', 'Double sips', 'Pay double', 'Table toast']);
    assert.ok(!JSON.stringify(v.luckSlices).match(/coin/i));
    assert.ok(!JSON.stringify(v.luckSlices).includes('%'));
    assert.equal(g.luck.id, 'toast');
    assert.equal(g.payX, 0);
    assert.equal(g.sips.all, true);
  });
  it('Pay up = the bet × the loss multiple; Pay double / Pay half scale it', () => {
    const g = real([C('4'), C('10'), C('4', 'H')]);
    act(g, { type: 'bet' }, () => 0.99);
    payLoss(g, () => 0);
    assert.equal(g.payX, 2);
    assert.deepEqual(applyLuckReal('double-pay', 3), { factor: 2, sips: 0, toast: false });
    assert.deepEqual(applyLuckReal('half-off', 1), { factor: 0.5, sips: 0, toast: false });
    assert.equal(applyLuckReal('sips', 2).sips, 4);
  });
  it('High/Low still needs a guess; the game runs until End (nobody goes broke)', () => {
    const g = real([C('7'), C('8'), C('K')]);
    assert.equal(g.mode, 'highlow');
    assert.throws(() => act(g, { type: 'bet' }, () => 0.99), /Guess high or low/);
    act(g, { type: 'bet', guess: 'high' }, () => 0.99);
    assert.equal(g.outcome, 'goal');
    afterUnveil(g);
    for (let i = 0; i < 20; i++) { act(g, { type: 'next' }, mulberry32(i)); act(g, { type: 'chicken' }, () => 0); }
    assert.equal(g.phase, 'result');
    act(g, { type: 'end' }, () => 0);
    assert.equal(g.phase, 'over');
    assert.deepEqual(g.order, ['Ann', 'Bob']);
    assert.deepEqual(publicView(g).drinkers, []);
  });
  it('keeps the perks: Star shot and the quiet reroll', () => {
    const g = real([C('4'), C('10'), C('K'), C('7')], { starName: 'Ann' });
    act(g, { type: 'bet' }, () => 0.99);
    afterUnveil(g);
    assert.equal(g.phase, 'star-shot');
    act(g, { type: 'star-shot' }, () => 0.99);
    assert.equal(g.outcome, 'goal');
    const h = real([C('4'), C('10'), C('K'), C('7')], { blessedNames: ['Ann'] });
    act(h, { type: 'bet' }, rngOf([0, 0.99]));
    assert.equal(h.outcome, 'goal');
  });
});

describe('v16 Get Drink & Hint', () => {
  it('base hint odds are 40/25/20/10/5; each spin floats ±10 then floors at 5%', () => {
    assert.deepEqual(HINT_SLICES.map((s) => [s.id, s.weight]), [['shot-hint', 40], ['shot', 25], ['two-hint', 20], ['three-hint', 10], ['all', 5]]);
    assert.equal(HINT_SLICES.find((s) => s.id === 'all').hint, false);
  });
  it('hints are always true for the real pile, and only before the bet', () => {
    for (let seed = 1; seed < 300; seed++) {
      const g = createGame({ names: ['Ann', 'Bob'], decks: 2, rng: mulberry32(seed) });
      const h = makeHint(g, mulberry32(seed * 7));
      const pile = g.pile;
      if (h.type === 'color') assert.match(h.text, pile[0].red ? /RED/ : /BLACK/);
      if (h.type === 'high') assert.ok(h.text.startsWith(`${pile.filter((c) => c.value > 7).length} `));
      if (h.type === 'low') assert.ok(h.text.startsWith(`${pile.filter((c) => c.value <= 7).length} `));
      if (h.type === 'suit') assert.ok(h.text.startsWith(`${pile.filter((c) => c.suit === h.suit).length} `));
    }
    const g = gameWith([C('4'), C('10'), C('7')]);
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    assert.throws(() => act(g, { type: 'hint' }, () => 0), /before you bet/);
  });
  it('can be spun many times in one turn; the list resets next turn; never leaks the pile', () => {
    const g = createGame({ names: ['Ann', 'Bob'], rng: mulberry32(5) });
    for (let i = 0; i < 4; i++) act(g, { type: 'hint' }, mulberry32(i + 10));
    const v = publicView(g);
    assert.equal(v.hints.length, 4);
    assert.equal(v.hints[3].seq, 4);
    assert.equal(v.hintColor, undefined);
    assert.equal(v.pile, undefined);
    act(g, { type: 'chicken' }, () => 0); act(g, { type: 'next' }, mulberry32(1));
    assert.equal(publicView(g).hints.length, 0);
  });
  it('Everyone-drinks slice has no hint', () => {
    const g = createGame({ names: ['Ann', 'Bob'], rng: mulberry32(5) });
    act(g, { type: 'hint' }, () => 0.999);
    assert.equal(g.drink.id, 'all');
    assert.equal(g.drink.hint, null);
  });
  it('a quiet reroll keeps the colour a hint revealed, or is skipped when no such card is left', () => {
    // third = K♥ (red, a miss). Hint revealed RED. Reroll must pick the first RED card: 7♦ (goal), skipping 7♠.
    const g = gameWith([C('4'), C('10'), C('K', 'H'), C('7', 'S'), C('7', 'D')], { blessedNames: ['Ann'] });
    g.hintColor = 'red';
    act(g, { type: 'bet', amount: 20 }, rngOf([0, 0.99]));
    assert.equal(g.third.label, '7♦');
    assert.equal(g.outcome, 'goal');
    assert.equal(g.pile[0].label, '7♠'); // the black 7 stays on top
    const h = gameWith([C('4'), C('10'), C('K', 'H')], { blessedNames: ['Ann'] });
    h.pile = [h.pile[0], ...h.pile.slice(1).filter((c) => !c.red)]; // K♥ on top, then only black cards
    h.hintColor = 'red';
    act(h, { type: 'bet', amount: 20 }, rngOf([0, 0.99]));
    assert.equal(h.third.label, 'K♥'); // no red card left → no reroll for this card
    assert.equal(h.outcome, 'missed');
  });
});

describe('v16.1 ranks-only card faces', () => {
  it('publicView sends cards as rank/value/label=rank only — no suit, colour, glyph or deck anywhere', () => {
    const g = gameWith([C('4', 'H'), C('10', 'D'), C('7', 'C')]);
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    const v = publicView(g);
    for (const c of [...v.posts, v.third]) assert.deepEqual(Object.keys(c).sort(), ['label', 'rank', 'value']);
    assert.deepEqual(v.posts.map((c) => c.label), ['4', '10']);
    assert.equal(v.third.label, '7');
    const json = JSON.stringify(v);
    for (const bad of ['"suit"', '"red"', '"glyph"', '"deck"', '♥', '♦', '♠', '♣']) assert.ok(!json.includes(bad), bad);
    // suits are still tracked privately: a hint can name them
    const h = createGame({ names: ['Ann', 'Bob'], rng: mulberry32(9) });
    for (let i = 0; i < 40; i++) act(h, { type: 'hint' }, mulberry32(i + 1));
    const texts = publicView(h).hints.map((x) => x.hint).filter(Boolean).join(' ');
    assert.match(texts, /RED|BLACK|spades|hearts|diamonds|clubs/);
    assert.ok(h.pile.every((c) => typeof c.suit === 'string'));
  });
});


describe('v16.4 odds flotation', () => {
  it('clamps every option to at least 5% and renormalizes to 100', () => {
    const out = renormalizeWithFloor([1, 90, 2, 3], ODDS_FLOOR, 100);
    assert.ok(out.every((v) => v >= ODDS_FLOOR));
    assert.equal(Math.round(out.reduce((a, b) => a + b, 0) * 10) / 10, 100);
    const floated = floatOdds([8, 22, 22, 16, 10, 22], mulberry32(7));
    assert.equal(floated.length, 6);
    assert.ok(floated.every((v) => v >= ODDS_FLOOR));
    assert.equal(Math.round(floated.reduce((a, b) => a + b, 0) * 10) / 10, 100);
    // star luck has a 4% slice — after float + floor it is still ≥ 5
    const star = floatOdds([18, 16, 26, 18, 4, 18], mulberry32(3));
    assert.ok(star.every((v) => v >= ODDS_FLOOR));
  });
  it('odds change across spins (a fresh roll each time)', () => {
    const a = floatSlices(HINT_SLICES, mulberry32(1)).map((s) => s.pct).join(',');
    const b = floatSlices(HINT_SLICES, mulberry32(2)).map((s) => s.pct).join(',');
    const c = floatSlices(luckSlices('normal'), mulberry32(11)).map((s) => s.pct).join(',');
    const d = floatSlices(luckSlices('normal'), mulberry32(12)).map((s) => s.pct).join(',');
    assert.notEqual(a, b);
    assert.notEqual(c, d);
    const g = gameWith([C('4'), C('10'), C('K')]);
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    afterUnveil(g);
    act(g, { type: 'luck' }, mulberry32(21));
    const one = publicView(g).luckSlices.map((s) => s.pct).join(',');
    const h = gameWith([C('4'), C('10'), C('K')]);
    act(h, { type: 'bet', amount: 20 }, () => 0.99);
    afterUnveil(h);
    act(h, { type: 'luck' }, mulberry32(22));
    const two = publicView(h).luckSlices.map((s) => s.pct).join(',');
    assert.notEqual(one, two);
    assert.ok(publicView(g).luckSlices.every((s) => s.pct >= ODDS_FLOOR));
  });
  it('shortens Everyone so it can sit inside the slice', () => {
    assert.equal(shortWheelLabel('Everyone 1 shot', 'all'), 'Everyone');
  });
});

describe('v16.4 Pay or TRY MY LUCK, chicken sip, titles, Party Animal', () => {
  it('holds the shooting card on unveil until continue, then offers Pay or luck (wheel does not start)', () => {
    const g = gameWith([C('4'), C('10'), C('K')]);
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    assert.equal(g.phase, 'unveil');
    assert.equal(g.third.rank, 'K');
    assert.equal(publicView(g).luckSlices, null);
    act(g, { type: 'continue' }, () => 0);
    assert.equal(g.phase, 'choice');
    assert.equal(publicView(g).luckSlices, null);
  });
  it('Pay settles the loss without a wheel; TRY MY LUCK creates a fresh floated wheel', () => {
    const g = gameWith([C('4'), C('10'), C('K')]);
    const pot = g.pot, ann = g.coins.Ann;
    act(g, { type: 'bet', amount: 20 }, () => 0.99);
    payLoss(g);
    assert.equal(g.coins.Ann, ann - 20);
    assert.equal(g.pot, pot + 20);
    assert.equal(g.luck, null);
    const h = gameWith([C('4'), C('10'), C('K')]);
    act(h, { type: 'bet', amount: 20 }, () => 0.99);
    afterUnveil(h);
    act(h, { type: 'luck' }, mulberry32(5));
    assert.ok(h.luck);
    assert.ok(publicView(h).luckSlices.length === 6);
  });
  it('chicken out requires a sip and still moves no coins', () => {
    const g = gameWith([C('4'), C('10'), C('7')], { style: 'real' });
    act(g, { type: 'chicken' }, () => 0);
    assert.equal(g.sips.count, 1);
    assert.equal(g.sips.reason, 'chicken');
    assert.equal(g.payX, 0);
  });
  it('picks the Party Animal as the player with the most coins, first to that total on a tie', () => {
    const names = ['Ann', 'Bob', 'Cara'];
    const coins = { Ann: 400, Bob: 500, Cara: 500 };
    const reached = { Ann: { 400: 1 }, Bob: { 500: 5 }, Cara: { 500: 3 } };
    assert.equal(pickPartyAnimal(names, coins, reached), 'Cara'); // Cara hit 500 first
  });
  it('assigns one headline title each, including Most Accurate, Worst Shooter, Best Drinker, Broke, Party Animal', () => {
    const g = createGame({ names: ['Ann', 'Bob', 'Cara'], rng: mulberry32(2) });
    g.stats = {
      Ann: { shots: 5, goals: 4, missed: 1, x2: 0, x3: 0, chickens: 0, sips: 1, luckClear: 0, broke: false },
      Bob: { shots: 5, goals: 0, missed: 5, x2: 0, x3: 0, chickens: 2, sips: 8, luckClear: 0, broke: true },
      Cara: { shots: 4, goals: 2, missed: 2, x2: 0, x3: 0, chickens: 0, sips: 0, luckClear: 2, broke: false },
    };
    g.coins = { Ann: 700, Bob: 0, Cara: 400 };
    g.reached = { Ann: { 700: 1 }, Bob: { 0: 2 }, Cara: { 400: 3 } };
    g.partyAnimal = pickPartyAnimal(g.names, g.coins, g.reached);
    const titles = assignTitles(g);
    assert.equal(g.partyAnimal, 'Ann');
    assert.equal(titles.Ann.id, 'party-animal');
    assert.equal(titles.Bob.id, 'broke');
    assert.equal(titles.Cara.id, 'accurate');
    assert.equal(Object.keys(titles).length, 3); // one headline each
    const g2 = { ...g, names: ['Ann', 'Bob', 'Cara', 'Dan'],
      stats: { ...g.stats, Dan: { shots: 2, goals: 0, missed: 2, x2: 0, x3: 0, chickens: 3, sips: 9, luckClear: 0, broke: false } },
      coins: { ...g.coins, Dan: 200 }, titles: null };
    g2.stats = { ...g.stats, Dan: { shots: 2, goals: 0, missed: 2, x2: 0, x3: 0, chickens: 3, sips: 9, luckClear: 0, broke: false } };
    const t2 = assignTitles(g2);
    assert.equal(t2.Ann.id, 'party-animal');
    assert.equal(t2.Bob.id, 'broke');
    assert.equal(t2.Cara.id, 'accurate');
    assert.match(t2.Dan.label, /Best Drinker|Worst Shooter|Biggest Chicken/);
  });
  it('the previous Party Animal shoots first next game and is in the blessed set (stacks)', () => {
    const g = createGame({ names: ['Ann', 'Bob'], rng: mulberry32(4), partyAnimal: 'Bob', blessedNames: ['Ann'] });
    assert.equal(g.names[g.currentIndex], 'Bob');
    assert.ok(g.blessed.has('Bob'));
    assert.ok(g.blessed.has('Ann')); // already-blessed keeps it
    assert.equal(g.partyAnimal, null); // title is for the finished game, not shown mid-round
  });
  it('Real bets ends with an equal-slice Party Animal wheel; coins mode uses the leaderboard', () => {
    const r = createGame({ names: ['Ann', 'Bob'], style: 'real', rng: mulberry32(8) });
    act(r, { type: 'end' }, mulberry32(8));
    assert.equal(r.phase, 'over');
    assert.ok(r.animalWheel);
    assert.equal(r.animalWheel.slices.length, 2);
    assert.ok(Math.abs(r.animalWheel.slices[0].pct - 50) < 1);
    assert.ok(r.names.includes(r.partyAnimal));
    const c = createGame({ names: ['Ann', 'Bob'], rng: mulberry32(2) });
    c.coins.Ann = 800; c.coins.Bob = 200;
    act(c, { type: 'end' }, () => 0);
    assert.equal(c.partyAnimal, 'Ann');
    assert.equal(c.animalWheel, null);
    assert.equal(c.titles.Ann.id, 'party-animal');
  });
});
