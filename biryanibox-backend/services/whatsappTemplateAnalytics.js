// Folding Meta's per-day template analytics into what the screen renders.
//
// Everything here is computed from the same list of days Meta answered with.
// The ratios are recomputed from window totals rather than summed: a
// cost-per-delivered figure is only meaningful as Σspent ÷ Σdelivered, and
// adding thirty daily ratios would answer a different question.

const DAY_MS = 86_400_000;

/**
 * Folds Meta's per-day, per-template points into one total per template.
 *
 * Summing is right here because both quantities are counts of money and
 * messages, not ratios: the spend per delivery is derived later, if at all, so
 * no daily ratio is ever added to another. Points Meta labels with no template
 * are dropped — they cannot be attributed to a row on screen.
 */
const totalsByTemplate = (points) => {
  const totals = new Map();

  for (const point of points) {
    if (point.templateId === null) continue;

    const total = totals.get(point.templateId) ?? { delivered: 0, spent: null };

    total.delivered += point.delivered ?? 0;

    if (point.amountSpent !== null) {
      total.spent = (total.spent ?? 0) + point.amountSpent;
    }

    totals.set(point.templateId, total);
  }

  return totals;
};

/** A day bucket as Meta names it: the UTC date of the bucket's first second. */
const dayKeyOf = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);

/**
 * One entry per day in the window, including days with no traffic.
 *
 * Meta omits empty days. Drawing only the days it sent would compress a quiet
 * fortnight into nothing and make the line lie about the shape of the month.
 */
const buildSeries = (points, start, end) => {
  const buckets = new Map();

  for (const point of points) {
    if (point.start === null) continue;

    const date = dayKeyOf(point.start);
    const bucket = buckets.get(date) ?? { date, sent: 0, delivered: 0, read: 0, clicked: 0, spent: null };

    bucket.sent += point.sent ?? 0;
    bucket.delivered += point.delivered ?? 0;
    bucket.read += point.read ?? 0;
    bucket.clicked += point.clicked ?? 0;

    if (point.amountSpent !== null) {
      bucket.spent = (bucket.spent ?? 0) + point.amountSpent;
    }

    buckets.set(date, bucket);
  }

  const series = [];
  const from = Date.parse(`${dayKeyOf(start)}T00:00:00.000Z`);
  const to = Date.parse(`${dayKeyOf(end)}T00:00:00.000Z`);

  // A window is capped at ninety days upstream; the bound here only protects
  // against a clock or parameter surprise turning this into a runaway loop.
  for (let at = from, day = 0; at <= to && day < 120; at += DAY_MS, day += 1) {
    const date = new Date(at).toISOString().slice(0, 10);

    series.push(buckets.get(date) ?? { date, sent: 0, delivered: 0, read: 0, clicked: 0, spent: null });
  }

  return series;
};

/** Window totals, with spend kept null when Meta never named one. */
const totalsOf = (series) => {
  let spent = null;

  for (const day of series) {
    if (day.spent !== null) spent = (spent ?? 0) + day.spent;
  }

  return {
    sent: series.reduce((total, day) => total + day.sent, 0),
    delivered: series.reduce((total, day) => total + day.delivered, 0),
    read: series.reduce((total, day) => total + day.read, 0),
    clicked: series.reduce((total, day) => total + day.clicked, 0),
    spent,
  };
};

/**
 * The three money tiles.
 *
 * A ratio with no denominator is null rather than zero: "no deliveries, so no
 * cost per delivery" and "zero per delivery" are different sentences, and only
 * one of them is true.
 */
const costFacts = (totals) => {
  const ratio = (count) => {
    if (totals.spent === null || count <= 0) return null;
    return Math.round((totals.spent / count) * 1e6) / 1e6;
  };

  return {
    amountSpent: totals.spent,
    perDelivered: ratio(totals.delivered),
    perUrlClick: ratio(totals.clicked),
  };
};

module.exports = {
  totalsByTemplate,
  dayKeyOf,
  buildSeries,
  totalsOf,
  costFacts,
};
