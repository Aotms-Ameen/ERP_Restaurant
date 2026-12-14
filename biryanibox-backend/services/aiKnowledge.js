// Reading the material, deterministically.
//
// The standalone product searches in Postgres (`to_tsvector`, `word_similarity`)
// because it may hold thousands of sources across workspaces. The restaurant
// holds a handful, so the same three signals are computed here in JavaScript:
//
//   1. every word of the question is in the chunk   -> strongest
//   2. some of the words are in the chunk           -> middle
//   3. the characters overlap closely (Dice)        -> spelling variants
//
// What is kept from the original, because it is the part that matters:
//
//   * the question is folded here, never in the database, so the same fold runs
//     over the question and over the material — it only has to be consistent;
//   * the fold is deliberately shallow (a plural, a participle, a trailing `e`);
//   * chunks prefer a paragraph, then a sentence, then a line to end on, with
//     480 characters of overlap so an answer across a cut survives;
//   * a confidence band never lets a chunk that matched less of the question
//     outrank one that matched more, whatever the overlap happened to be.
//
// Everything in this file is pure. It is what makes an answer testable without
// a database and a network.

const CHUNK_CHARS = 3200;
const OVERLAP_CHARS = 480;
const MAX_CHUNKS = 5000;
const BOUNDARY_LOOKBACK = 300;

/** Rows that reach the answer composer. More than this is an essay. */
const TOP_K = 6;

/** The similarity a chunk has to clear when it shares no word at all. */
const MIN_SIMILARITY = 0.5;

/** One CSV block, in records. Chosen so a block stays well under a chunk. */
const CSV_ROWS = 40;

/**
 * Words that carry no subject.
 *
 * Greetings are in here on purpose: `hello` has nothing to retrieve, and a
 * chunk that happens to contain it answers the greeting wrongly.
 */
const STOPWORDS = new Set(
  (
    'a an the and or but if of to in on at for with by from as into over under ' +
    'is are was were be been being am do does did done have has had having ' +
    'can could will would shall should may might must ' +
    'i me my mine we us our ours you your yours he him his she her hers it its ' +
    'they them their theirs this that these those there here ' +
    'what which who whom whose when where why how ' +
    'any some more most much many very just also only same own other each both all such than then so too ' +
    'about above below after before again against between during through ' +
    'please thanks thank hi hello hey dear sir madam ok okay yes no not'
  ).split(' '),
);

// ── The fold ────────────────────────────────────────────────────────────────

/** Lowercase, unaccented, punctuation-free, single-spaced. */
function squash(input) {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * The shallow fold. Every branch is bounded by length, because an unbounded
 * suffix rule is how `thing` becomes `th` and `seed` stops matching `seeds`.
 */
function fold(word) {
  if (word.length <= 3) return word;

  if (word.length > 4 && word.endsWith('ies')) {
    word = `${word.slice(0, -3)}y`;
  } else if (
    // `business`, `status`, `analysis` end in a letter that only looks plural.
    !word.endsWith('ss') &&
    !word.endsWith('us') &&
    !word.endsWith('is') &&
    word.length > 4 &&
    word.endsWith('es')
  ) {
    word = word.slice(0, -2);
  } else if (!word.endsWith('ss') && !word.endsWith('us') && !word.endsWith('is') && word.endsWith('s')) {
    word = word.slice(0, -1);
  }

  if (word.length > 5 && word.endsWith('ing')) word = word.slice(0, -3);
  else if (word.length > 5 && word.endsWith('ed')) word = word.slice(0, -2);

  // `price` and `pricing` differ only by this `e` once the suffix is gone.
  if (word.length > 4 && word.endsWith('e')) word = word.slice(0, -1);

  return word;
}

/** Every meaningful, folded word. Duplicates are kept. */
function tokensOf(input) {
  const out = [];

  for (const word of squash(input).split(' ')) {
    // One letter is never a subject a business document answers.
    if (word.length < 2 || STOPWORDS.has(word)) continue;
    out.push(fold(word));
  }

  return out;
}

/** The question as one search string and its distinct folded words. */
function normalize(question) {
  const text = squash(question);
  // Deduplicated: a repeated word must not make a chunk look twice as relevant.
  const terms = [...new Set(tokensOf(text))];

  return { text, terms };
}

// ── Splitting ───────────────────────────────────────────────────────────────

/**
 * A cut between a high and a low surrogate would store half a character at
 * each end of two chunks, so it moves one unit in the asked-for direction.
 */
function wholePointAt(text, at, direction) {
  if (at <= 0 || at >= text.length) return at;

  const before = text.charCodeAt(at - 1);
  const after = text.charCodeAt(at);
  const inside = before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;

  return inside ? at + direction : at;
}

/** A paragraph, then a sentence, then a line, then nothing. */
function boundaryOf(text, from, to) {
  const window = text.slice(from, to);

  const paragraph = window.lastIndexOf('\n\n');
  if (paragraph >= 0) return from + paragraph + 2;

  const sentence = Math.max(
    window.lastIndexOf('. '),
    window.lastIndexOf('? '),
    window.lastIndexOf('! '),
  );
  if (sentence >= 0) return from + sentence + 2;

  const line = window.lastIndexOf('\n');
  if (line >= 0) return from + line + 1;

  return null;
}

function splitText(raw) {
  const text = String(raw || '').replace(/\r\n?/g, '\n').trim();

  if (text.length === 0) return [];
  if (text.length <= CHUNK_CHARS) return [text];

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const hard = Math.min(start + CHUNK_CHARS, text.length);
    const end = wholePointAt(
      text,
      hard < text.length
        ? (boundaryOf(text, Math.max(start + CHUNK_CHARS - BOUNDARY_LOOKBACK, start + 1), hard) ?? hard)
        : hard,
      -1,
    );

    const piece = text.slice(start, end).trim();
    if (piece.length > 0) chunks.push(piece);

    if (end >= text.length) break;

    // Always forward: a boundary found far back would otherwise loop forever.
    start = wholePointAt(text, Math.max(end - OVERLAP_CHARS, start + 1), 1);
  }

  return chunks;
}

/**
 * Blocks to chunks, without ever claiming a location it does not have.
 *
 * Two blocks are packed only when they share a page, a sheet and a heading and
 * neither is a table slice: a row range that spans two blocks is a range the
 * citation would have to invent, and a repeated header line in the middle of a
 * chunk reads like a second table.
 */
function chunkBlocks(blocks) {
  const chunks = [];
  let open = null;

  const flush = () => {
    if (open && open.text.trim().length > 0) chunks.push(open);
    open = null;
  };

  for (const block of Array.isArray(blocks) ? blocks : []) {
    const pieces = block.text.length <= CHUNK_CHARS ? [block.text] : splitText(block.text);

    for (const piece of pieces) {
      const compatible =
        open !== null &&
        open.page === block.page &&
        open.sheet === block.sheet &&
        open.heading === block.heading &&
        open.rowFrom === undefined &&
        block.rowFrom === undefined &&
        open.text.length + piece.length + 2 <= CHUNK_CHARS;

      if (compatible && open) {
        open.text = `${open.text}\n\n${piece}`;
        continue;
      }

      flush();
      open = {
        text: piece,
        ...(block.page !== undefined ? { page: block.page } : {}),
        ...(block.sheet !== undefined ? { sheet: block.sheet } : {}),
        ...(block.rowFrom !== undefined ? { rowFrom: block.rowFrom } : {}),
        ...(block.rowTo !== undefined ? { rowTo: block.rowTo } : {}),
        ...(block.heading !== undefined ? { heading: block.heading } : {}),
      };
    }
  }

  flush();
  return chunks.slice(0, MAX_CHUNKS);
}

/** A typed note or a plain-text file: one block, split by `splitText`. */
function textBlocks(text) {
  return [{ text: String(text || '') }];
}

/**
 * Rows to blocks, keeping the record range.
 *
 * A CSV is a one-sheet table named `CSV`, so its rows are described as records
 * — the same distinction the citation labels make, and it is decided by MIME,
 * never by the sheet name.
 */
function tableBlocks(text, sheet = 'Sheet 1') {
  const lines = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) return { blocks: [], rows: 0 };

  const header = lines[0];
  const rows = lines.slice(1);

  if (rows.length === 0) {
    return { blocks: [{ text: header, sheet, rowFrom: 1, rowTo: 1 }], rows: 1 };
  }

  const blocks = [];

  for (let at = 0; at < rows.length; at += CSV_ROWS) {
    const slice = rows.slice(at, at + CSV_ROWS);
    const body = [header, ...slice].join('\n');

    // The header is repeated so a block read on its own still says what the
    // columns are; the row range covers the data rows, not the header.
    blocks.push({ text: body, sheet, rowFrom: at + 1, rowTo: at + slice.length });
  }

  return { blocks, rows: rows.length };
}

// ── Scoring ─────────────────────────────────────────────────────────────────

/** Character bigrams of the squashed text, for a wordless similarity. */
function bigrams(text) {
  const value = squash(text).replace(/ /g, '');
  const out = new Set();

  for (let at = 0; at < value.length - 1; at += 1) out.add(value.slice(at, at + 2));

  return out;
}

/** Sørensen–Dice over bigrams: 0 when nothing is shared, 1 when identical. */
function similarityOf(left, right) {
  const a = bigrams(left);
  const b = bigrams(right);

  if (a.size === 0 || b.size === 0) return 0;

  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared += 1;

  return (2 * shared) / (a.size + b.size);
}

/**
 * One confidence per chunk, on a 0–1 scale the citation badge can show.
 *
 * The bands touch but never overlap, which is what keeps the ordering honest:
 *
 * - every term present     0.85 … 1.00
 * - some term present      0.55 … 0.85
 * - similarity only        0.00 … 0.50
 */
function confidenceOf({ allTerms, someTerms, rank, similarity }) {
  // `rank / (rank + 1)` maps an unbounded rank into 0–1. Here the rank is the
  // share of the question the chunk covers.
  const strength = rank / (rank + 1);

  if (allTerms) return 0.85 + 0.15 * strength;
  if (someTerms) return 0.55 + 0.15 * strength + 0.15 * similarity;

  return 0.5 * similarity;
}

/**
 * The rows that reach the answer composer, most relevant first.
 *
 * A chunk that matched a term is kept: the term being there at all is evidence
 * a similarity floor cannot supply. A chunk found only by character overlap
 * has to clear the floor.
 */
function rankChunks({ question, rows, minSimilarity = MIN_SIMILARITY }) {
  const query = normalize(question);
  if (query.terms.length === 0) return [];

  const wanted = new Set(query.terms);
  const hits = [];

  for (const row of Array.isArray(rows) ? rows : []) {
    const words = new Set(tokensOf(row.text));
    let matched = 0;

    for (const term of wanted) if (words.has(term)) matched += 1;

    const allTerms = matched === wanted.size;
    const someTerms = matched > 0;
    const similarity = similarityOf(query.text, row.text);

    if (!allTerms && !someTerms && similarity < minSimilarity) continue;

    hits.push({
      chunk: {
        id: row.id,
        text: row.text,
        sourceId: row.source_id,
        title: row.title,
        mime: row.mime ?? null,
        page: row.page ?? null,
        sheet: row.sheet ?? null,
        rowFrom: row.row_from ?? null,
        rowTo: row.row_to ?? null,
        heading: row.heading ?? null,
      },
      allTerms,
      someTerms,
      rank: matched / wanted.size,
      similarity,
    });
  }

  return hits
    .map((hit) => ({ ...hit.chunk, score: confidenceOf(hit) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, TOP_K);
}

module.exports = {
  CHUNK_CHARS,
  OVERLAP_CHARS,
  MAX_CHUNKS,
  TOP_K,
  MIN_SIMILARITY,
  squash,
  fold,
  tokensOf,
  normalize,
  splitText,
  chunkBlocks,
  textBlocks,
  tableBlocks,
  similarityOf,
  confidenceOf,
  rankChunks,
};
