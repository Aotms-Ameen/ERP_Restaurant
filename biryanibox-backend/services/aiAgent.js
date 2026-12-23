// The assistant as the app uses it: one row of settings, the material it reads,
// the answers it gives and the record of both.
//
// The pieces underneath are pure — `aiKnowledge` splits and scores,
// `aiAnswer` composes and cleans, `aiExtract` reads a file. This file is the
// half that talks to Postgres and Supabase Storage, so a route handler stays a
// translation between HTTP and these calls.
//
// Two behaviours are deliberate:
//
//   * A deployment that has not run the assistant migration keeps its old
//     assistant. `state()` reports `available: false` and a customer reply
//     falls back to the `WhatsAppSettings.knowledge` text, exactly as before.
//   * Indexing is synchronous. The standalone product queues it; a restaurant
//     corpus is small enough that a note is searchable before the response
//     returns, and a status the screen polls still ends in READY or FAILED.
const crypto = require('crypto');
const prisma = require('../config/prisma');
const wa = require('./whatsappService');
const knowledge = require('./aiKnowledge');
const answer = require('./aiAnswer');
const extract = require('./aiExtract');
const aiUsage = require('../utils/aiUsage');
const {
  putWhatsAppObject,
  signWhatsAppObject,
  readWhatsAppObject,
  removeWhatsAppObject,
  isConfigured: storageConfigured,
} = require('../config/supabase');

/** The singleton row. One assistant per number, and the number is the workspace. */
const ID = 'assistant';

/** Reply ceilings the screen offers, in characters. */
const CAPS = [500, 900, 1200, 1600];

const MAX_NOTE = 40000;
const MAX_PROMPT = 8000;
const MAX_DESCRIPTION = 300;
const MAX_NAME = 80;
const MAX_KEYWORDS = 20;
const MAX_KEYWORD_CHARS = 40;

const MIN_DIGITS = 7;
const MAX_NUMBERS = 50;

/** The shared multer limit for this route; the copy says 25 MB. */
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

/** One page of the activity table, and its ceiling. */
const PAGE = 25;
const MAX_PAGE = 100;

const CHUNKS_PER_WRITE = 500;

/** A refusal the route can turn into a status without guessing at the message. */
class AssistantError extends Error {
  constructor(message, status = 400, code = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const isMissingTable = (err) => err && err.code === 'P2021';

const missing = () => new AssistantError(
  'The assistant is not in this database yet. Run the migration prisma/migrations/20261216100000_whatsapp_assistant and reload.',
  503,
  'ASSISTANT_MIGRATION',
);

// ── The setting ─────────────────────────────────────────────────────────────

/** What an empty assistant is, so the screen renders before the first save. */
const defaults = () => ({
  id: ID,
  name: 'Biryani Box assistant',
  description: '',
  system_prompt: '',
  max_reply_chars: 900,
  escalate_keywords: [],
  is_active: false,
  reply_mode: 'LIVE',
  allowed_numbers: [],
  updated_at: null,
});

const words = (input) => {
  const list = Array.isArray(input) ? input : String(input || '').split(/[\n,;]+/);
  const seen = new Set();

  for (const entry of list) {
    const value = String(entry || '').trim().slice(0, MAX_KEYWORD_CHARS);
    if (value) seen.add(value);
  }

  return [...seen];
};

/**
 * The store's own country for a bare ten-digit mobile.
 *
 * Meta sends every number in full international form (`919876543210`), while an
 * owner copying their own number from a phone writes it the way it is printed
 * locally (`9876543210`). Compared digit for digit those never match, so test
 * mode would answer nobody — the list is saved complete, and a list saved
 * before this rule still matches because the comparison applies it as well.
 * The same rule the storefront booking uses (routes/leads.js); anything in
 * another country is the owner's to write in full.
 */
const withCountry = (digits) => (/^\d{10}$/.test(digits) ? `91${digits}` : digits);

/**
 * Whole form's worth of numbers, digits only, without repeats.
 *
 * `+91 98765-43210` and `919876543210` are the same number and must compare as
 * such — Meta's `wa_id` carries no plus, no spaces and no punctuation.
 */
const numbers = (input) => {
  const list = Array.isArray(input) ? input : String(input || '').split(/[\n,;]+/);
  const seen = new Set();

  for (const entry of list) {
    const digits = withCountry(String(entry || '').replace(/\D/g, ''));
    if (digits) seen.add(digits);
  }

  return [...seen];
};

/** Whether this contact may receive an automated reply. */
const answers = (mode, allowed, contactId) => {
  if (mode !== 'TEST') return true;

  const digits = String(contactId || '').replace(/\D/g, '');
  if (!digits) return false;

  return (Array.isArray(allowed) ? allowed : []).some((entry) => {
    const value = String(entry || '').replace(/\D/g, '');
    return value.length > 0 && (value === digits || withCountry(value) === digits);
  });
};

/**
 * The row, created on first read so the screen always has something to edit.
 *
 * Throws `missing()` when the table is absent: reads that can survive that
 * decide for themselves; a save cannot.
 */
async function ensure() {
  try {
    const row = await prisma.whatsAppAssistant.findUnique({ where: { id: ID } });
    if (row) return row;

    return await prisma.whatsAppAssistant.create({ data: { id: ID } });
  } catch (err) {
    if (isMissingTable(err)) throw missing();
    throw err;
  }
}

/** The row if it exists, defaults otherwise — for work that must not fail. */
async function current() {
  try {
    const row = await prisma.whatsAppAssistant.findUnique({ where: { id: ID } });
    return row || defaults();
  } catch (err) {
    if (isMissingTable(err)) return defaults();
    throw err;
  }
}

const agentOf = (row) => ({
  name: row.name || 'Biryani Box assistant',
  systemPrompt: String(row.system_prompt || '').trim(),
  maxReplyChars: CAPS.includes(Number(row.max_reply_chars)) ? Number(row.max_reply_chars) : 900,
});

/** Apply the owner's edits, refusing anything the screen could not have meant. */
async function save(input) {
  const data = {};

  if (input.name !== undefined) {
    data.name = String(input.name || '').trim().slice(0, MAX_NAME) || 'Biryani Box assistant';
  }

  if (input.description !== undefined) {
    data.description = String(input.description || '').slice(0, MAX_DESCRIPTION);
  }

  if (input.system_prompt !== undefined) {
    data.system_prompt = String(input.system_prompt || '').slice(0, MAX_PROMPT);
  }

  if (input.max_reply_chars !== undefined) {
    const value = Number(input.max_reply_chars);
    if (!CAPS.includes(value)) {
      throw new AssistantError(`A reply is capped at one of ${CAPS.join(', ')} characters.`);
    }
    data.max_reply_chars = value;
  }

  if (input.escalate_keywords !== undefined) {
    const list = words(input.escalate_keywords);
    if (list.length > MAX_KEYWORDS) {
      throw new AssistantError(`Name at most ${MAX_KEYWORDS} words that ask for a person.`);
    }
    data.escalate_keywords = list;
  }

  try {
    await prisma.whatsAppAssistant.upsert({
      where: { id: ID },
      create: { id: ID, ...data },
      update: data,
    });
  } catch (err) {
    if (isMissingTable(err)) throw missing();
    throw err;
  }

  return state();
}

/**
 * Switching on, and only with something to read.
 *
 * An assistant with no READY source answers nothing, and switching it on
 * anyway would look like it was working — so the refusal says what to do first.
 */
async function setActive(active) {
  await ensure();

  if (active) {
    const ready = await prisma.whatsAppAssistantSource.count({ where: { status: 'READY' } });
    if (ready === 0) {
      throw new AssistantError(
        'Add material first — the assistant can only be switched on once one source has been indexed.',
        409,
        'ASSISTANT_UNTRAINED',
      );
    }
  }

  await prisma.whatsAppAssistant.update({ where: { id: ID }, data: { is_active: Boolean(active) } });
  return state();
}

/** Who the assistant answers: everyone, or the numbers on the list. */
async function replyMode({ mode, numbers: entries }) {
  const next = String(mode || '').toUpperCase() === 'TEST' ? 'TEST' : 'LIVE';
  const digits = numbers(entries);
  const short = digits.filter((entry) => entry.length < MIN_DIGITS);

  if (short.length > 0) {
    throw new AssistantError(
      `These entries are too short to be a phone number: ${short.join(', ')}. Include the country code.`,
    );
  }

  if (digits.length > MAX_NUMBERS) {
    throw new AssistantError(`Keep the list to ${MAX_NUMBERS} numbers.`);
  }

  if (next === 'TEST' && digits.length === 0) {
    throw new AssistantError('Add at least one number, or switch to LIVE.');
  }

  await ensure();
  await prisma.whatsAppAssistant.update({
    where: { id: ID },
    data: { reply_mode: next, allowed_numbers: digits },
  });

  return state();
}

// ── Material ────────────────────────────────────────────────────────────────

const titleOf = (text) => {
  const first = String(text || '').split('\n').find((line) => line.trim().length > 0) || '';
  return first.trim().slice(0, 60) || 'Note';
};

const safeName = (filename) => String(filename || 'file')
  .trim()
  .replace(/[^\w.\-]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(-120) || 'file';

/** Chunks into rows, then the status that says whether the source is searchable. */
async function indexSource(source, blocks) {
  try {
    const drafts = knowledge.chunkBlocks(blocks);

    if (drafts.length === 0) {
      throw new Error('There was no text in this source to index.');
    }

    await prisma.whatsAppAssistantChunk.deleteMany({ where: { source_id: source.id } });

    for (let at = 0; at < drafts.length; at += CHUNKS_PER_WRITE) {
      const batch = drafts.slice(at, at + CHUNKS_PER_WRITE).map((chunk) => ({
        source_id: source.id,
        text: chunk.text,
        page: chunk.page ?? null,
        sheet: chunk.sheet ?? null,
        row_from: chunk.rowFrom ?? null,
        row_to: chunk.rowTo ?? null,
        heading: chunk.heading ?? null,
      }));

      await prisma.whatsAppAssistantChunk.createMany({ data: batch });
    }

    return await prisma.whatsAppAssistantSource.update({
      where: { id: source.id },
      data: {
        status: 'READY',
        error: null,
        char_count: String(source.body || '').length,
        chunk_count: drafts.length,
        indexed_at: new Date(),
      },
    });
  } catch (err) {
    return prisma.whatsAppAssistantSource.update({
      where: { id: source.id },
      data: {
        status: 'FAILED',
        error: String(err?.message || 'This source could not be indexed.').slice(0, 500),
        char_count: 0,
        chunk_count: 0,
        indexed_at: null,
      },
    });
  }
}

/** A note the owner typed. Searchable before the response returns. */
async function addNote({ title, text }) {
  await ensure();

  const body = String(text || '').replace(/\r\n?/g, '\n').trim().slice(0, MAX_NOTE);
  if (!body) throw new AssistantError('Write the fact, the policy or the price list first.');

  const row = await prisma.whatsAppAssistantSource.create({
    data: {
      kind: 'TEXT',
      title: String(title || '').trim().slice(0, MAX_NAME) || titleOf(body),
      mime: 'text/plain',
      size: Buffer.byteLength(body),
      body,
      status: 'PROCESSING',
      meta: { kind: 'document' },
    },
  });

  return indexSource(row, knowledge.textBlocks(body));
}

/** A file, read by `aiExtract` and kept in the private bucket for later. */
async function addFile({ buffer, mime, filename }) {
  await ensure();

  if (!buffer || buffer.length === 0) throw new AssistantError('Choose a file to upload.');
  if (buffer.length > MAX_SOURCE_BYTES) throw new AssistantError('Files are limited to 25 MB.');

  let extracted;
  try {
    extracted = extract.extract({ buffer, mime, filename });
  } catch (err) {
    throw new AssistantError(String(err?.message || 'That file could not be read.'));
  }

  let row = await prisma.whatsAppAssistantSource.create({
    data: {
      kind: 'FILE',
      title: String(filename || 'Uploaded file').trim().slice(0, MAX_NAME) || 'Uploaded file',
      mime: mime || 'application/octet-stream',
      size: buffer.length,
      body: extracted.text,
      status: 'PROCESSING',
      meta: extracted.meta,
    },
  });

  if (storageConfigured) {
    const path = `assistant/${row.id}-${safeName(filename)}`;
    const stored = await putWhatsAppObject(path, buffer, mime);

    if (stored) {
      row = await prisma.whatsAppAssistantSource.update({
        where: { id: row.id },
        data: { storage_path: stored },
      });
    }
  }

  return indexSource(row, extracted.blocks);
}

/** Removes the row, its chunks and the original, in that order. */
async function retire(source) {
  await prisma.whatsAppAssistantSource.delete({ where: { id: source.id } }).catch(() => {});
  if (source?.storage_path) await removeWhatsAppObject(source.storage_path);
}

/**
 * A new version of an existing file.
 *
 * The predecessor keeps answering until the new one is READY — an index that
 * fails must not silence the document that was working.
 */
async function replaceFile(sourceId, { buffer, mime, filename }) {
  const previous = await prisma.whatsAppAssistantSource.findUnique({ where: { id: sourceId } });
  if (!previous) throw new AssistantError('That source is no longer here.', 404);

  if (!buffer || buffer.length === 0) throw new AssistantError('Choose a file to upload.');
  if (buffer.length > MAX_SOURCE_BYTES) throw new AssistantError('Files are limited to 25 MB.');

  let extracted;
  try {
    extracted = extract.extract({ buffer, mime, filename });
  } catch (err) {
    throw new AssistantError(String(err?.message || 'That file could not be read.'));
  }

  let row = await prisma.whatsAppAssistantSource.create({
    data: {
      kind: 'FILE',
      title: String(filename || previous.title).trim().slice(0, MAX_NAME) || previous.title,
      mime: mime || 'application/octet-stream',
      size: buffer.length,
      body: extracted.text,
      status: 'PROCESSING',
      meta: extracted.meta,
      replaces_source_id: previous.id,
    },
  });

  if (storageConfigured) {
    const path = `assistant/${row.id}-${safeName(filename)}`;
    const stored = await putWhatsAppObject(path, buffer, mime);

    if (stored) {
      row = await prisma.whatsAppAssistantSource.update({
        where: { id: row.id },
        data: { storage_path: stored },
      });
    }
  }

  const indexed = await indexSource(row, extracted.blocks);

  if (indexed.status === 'READY') await retire(previous);

  return indexed;
}

/** Re-reads one source. A failed row keeps its text, so a retry is cheap. */
async function retry(sourceId) {
  const row = await prisma.whatsAppAssistantSource.findUnique({ where: { id: sourceId } });
  if (!row) throw new AssistantError('That source is no longer here.', 404);

  await prisma.whatsAppAssistantSource.update({
    where: { id: row.id },
    data: { status: 'PROCESSING', error: null },
  });

  let blocks = knowledge.textBlocks(row.body);

  if (row.kind === 'FILE' && row.storage_path) {
    const bytes = await readWhatsAppObject(row.storage_path);
    if (bytes) {
      try {
        blocks = extract.extract({ buffer: bytes, mime: row.mime, filename: row.title }).blocks;
      } catch {
        // The stored copy is unreadable for a different reason than before;
        // the text already on the row is still worth indexing.
      }
    }
  }

  return indexSource(row, blocks);
}

async function remove(sourceId) {
  const row = await prisma.whatsAppAssistantSource.findUnique({ where: { id: sourceId } });
  if (!row) throw new AssistantError('That source is no longer here.', 404);

  await retire(row);
  return state();
}

/** A short-lived link to the original file, never a public address. */
async function downloadUrl(sourceId) {
  const row = await prisma.whatsAppAssistantSource.findUnique({ where: { id: sourceId } });
  if (!row) throw new AssistantError('That source is no longer here.', 404);
  if (!row.storage_path) throw new AssistantError('No original file is kept for this source.', 404);

  const url = await signWhatsAppObject(row.storage_path, 600);
  if (!url) throw new AssistantError('The file could not be opened right now.', 502);

  return { url, expiresIn: 600 };
}

// ── Retrieval ───────────────────────────────────────────────────────────────

/**
 * The best chunks for a question, from every READY source.
 *
 * The corpus is read whole and scored in JavaScript: a restaurant has dozens
 * of sources, not thousands, and a fold that runs in one place is a fold that
 * can be tested without a corpus.
 */
async function search(question) {
  const query = knowledge.normalize(question);
  if (query.terms.length === 0) return [];

  let rows;

  try {
    rows = await prisma.whatsAppAssistantChunk.findMany({
      where: { source: { is: { status: 'READY' } } },
      orderBy: { created_at: 'desc' },
      take: 4000,
      select: {
        id: true,
        text: true,
        page: true,
        sheet: true,
        row_from: true,
        row_to: true,
        heading: true,
        source: { select: { id: true, title: true, mime: true } },
      },
    });
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }

  return knowledge.rankChunks({
    question,
    minSimilarity: knowledge.MIN_SIMILARITY,
    rows: rows.map((row) => ({
      id: row.id,
      text: row.text,
      source_id: row.source.id,
      title: row.source.title,
      mime: row.source.mime,
      page: row.page,
      sheet: row.sheet,
      row_from: row.row_from,
      row_to: row.row_to,
      heading: row.heading,
    })),
  });
}

const citationsOf = (used) =>
  (Array.isArray(used) ? used : []).map((chunk) => ({
    source_id: chunk.sourceId,
    title: chunk.title,
    mime: chunk.mime,
    // Enough of the quoted passage for the Playground to show what was read.
    text: String(chunk.text || '').slice(0, 600),
    page: chunk.page,
    sheet: chunk.sheet,
    row_from: chunk.rowFrom,
    row_to: chunk.rowTo,
    score: Number(chunk.score || 0),
  }));

/** The model, when a key is configured; the extractive answer stands without it. */
const chatterOf = (scope = {}) => (wa.aiConfigured()
  ? (request) => wa.aiChat({
    ...request,
    userKey: scope.userKey || 'staff',
    sessionKey: scope.sessionKey || null,
  })
  : null);

/** Stable, non-reversible scope keys so raw phone numbers never sit in counters. */
const scopeKey = (value) => crypto
  .createHash('sha256')
  .update(String(value || 'unknown'))
  .digest('hex')
  .slice(0, 16);

const whatsappScope = (conversationId, contactPhone) => ({
  userKey: `wa-user:${scopeKey(contactPhone || conversationId || 'unknown')}`,
  sessionKey: conversationId ? `wa-conversation:${scopeKey(conversationId)}` : null,
});

/** Earlier turns, oldest first, as chat roles. */
const chatHistory = (history) => (Array.isArray(history) ? history : [])
  .slice(-8)
  .map((row) => ({
    role: row.direction === 'out' ? 'assistant' : 'user',
    content: String(row.body || '').slice(0, 1000),
  }))
  .filter((row) => row.content.length > 0);

// ── Runs ────────────────────────────────────────────────────────────────────

/** Written best-effort: a trace that fails must not cost an answer. */
async function recordRun(entry) {
  try {
    await prisma.whatsAppAssistantRun.create({ data: entry });
  } catch (err) {
    if (!isMissingTable(err)) console.error('[Assistant] run could not be recorded:', err.message);
  }
}

async function usage() {
  try {
    const [runs, replies, last] = await Promise.all([
      prisma.whatsAppAssistantRun.count(),
      prisma.whatsAppAssistantRun.count({ where: { kind: 'REPLY', status: 'SENT' } }),
      prisma.whatsAppAssistantRun.findFirst({ orderBy: { created_at: 'desc' }, select: { created_at: true } }),
    ]);

    return { runs, replies, last_at: last?.created_at ?? null };
  } catch (err) {
    if (isMissingTable(err)) return { runs: 0, replies: 0, last_at: null };
    throw err;
  }
}

/** One page of the activity table, newest first. */
async function runs({ kind, status, limit, cursor }) {
  const take = Math.min(Math.max(Number(limit) || PAGE, 1), MAX_PAGE);

  const where = {};
  if (kind) where.kind = String(kind).toUpperCase();
  if (status) where.status = String(status).toUpperCase();

  try {
    const rows = await prisma.whatsAppAssistantRun.findMany({
      where,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: String(cursor) }, skip: 1 } : {}),
    });

    const page = rows.slice(0, take);

    return {
      runs: page,
      nextCursor: rows.length > take ? page[page.length - 1].id : null,
      usage: await usage(),
    };
  } catch (err) {
    if (isMissingTable(err)) return { runs: [], nextCursor: null, usage: { runs: 0, replies: 0, last_at: null } };
    throw err;
  }
}

// ── Asking ──────────────────────────────────────────────────────────────────

/**
 * The playground: answer, with citations, and send nothing.
 *
 * It works whether or not the assistant is switched on — trying the material
 * before going live is the point of the tab.
 */
async function ask({ question, actor = null }) {
  const text = String(question || '').trim().slice(0, 2000);
  if (!text) throw new AssistantError('Ask a question first.');

  const started = Date.now();
  const config = await current();
  const chunks = await search(text);

  const outcome = await answer.answerFrom({
    agent: agentOf(config),
    question: text,
    chunks,
    chatter: chatterOf({ userKey: `staff:${actor || 'playground'}` }),
  });

  const latency = Date.now() - started;

  if (!outcome.ok) {
    await recordRun({
      kind: 'PLAYGROUND',
      status: 'SKIPPED',
      reason: 'no-context',
      question: text,
      latency_ms: latency,
    });

    return { answer: '', citations: [], reason: 'no-context', via: null, latency_ms: latency };
  }

  await recordRun({
    kind: 'PLAYGROUND',
    status: 'SENT',
    question: text,
    answer: outcome.body,
    citations: citationsOf(outcome.used),
    via: outcome.via,
    latency_ms: latency,
  });

  return {
    answer: outcome.body,
    citations: citationsOf(outcome.used),
    reason: null,
    via: outcome.via,
    latency_ms: latency,
  };
}

/** The old assistant, from the knowledge block, when this one has nothing to say. */
async function legacy({ question, history, businessName, scope = null }) {
  let settings = null;
  try {
    settings = await prisma.whatsAppSettings.findUnique({ where: { id: 'settings' } });
  } catch {
    // A missing settings table is not this path's problem; the fallback copes.
  }

  const reply = await wa.aiReply({
    question,
    settings: settings || {},
    history,
    businessName,
    userKey: scope?.userKey || 'whatsapp',
    sessionKey: scope?.sessionKey || null,
  });
  return reply?.text ? { text: reply.text, via: 'legacy' } : null;
}

/**
 * The customer's reply: gated, grounded, recorded — or nothing at all.
 *
 * `null` means "the assistant has nothing to say", which is the caller's cue to
 * send the flow's greeting. `{ text }` is a reply to send. The two cases where
 * an inactive assistant still answers are deliberate:
 *
 *   * the migration has not run, and
 *   * no material has been indexed yet, so the old knowledge block is still
 *     the only thing this workspace has ever told a customer.
 *
 * Once material exists, switching the assistant off means it is off.
 */
async function reply({ question, history = [], businessName, conversationId = null, contactPhone = null }) {
  const text = String(question || '').trim();
  if (!text) return null;

  const scope = whatsappScope(conversationId, contactPhone);
  let config;
  let ready = 0;

  try {
    config = await current();
    ready = await prisma.whatsAppAssistantSource.count({ where: { status: 'READY' } });
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    return legacy({ question: text, history, businessName, scope });
  }

  if (!config.is_active) {
    return ready === 0 ? legacy({ question: text, history, businessName, scope }) : null;
  }

  if (!answers(config.reply_mode, config.allowed_numbers, contactPhone)) {
    await recordRun({
      kind: 'REPLY',
      status: 'SKIPPED',
      reason: 'test-mode',
      conversation_id: conversationId,
      question: text.slice(0, 2000),
    });
    return null;
  }

  if (answer.matchesEscalation(text, config.escalate_keywords)) {
    await recordRun({
      kind: 'REPLY',
      status: 'SKIPPED',
      reason: 'handoff',
      conversation_id: conversationId,
      question: text.slice(0, 2000),
    });
    return { text: answer.handoffLine(), via: 'handoff', reason: 'handoff' };
  }

  const started = Date.now();
  const chunks = await search(text);

  const outcome = await answer.answerFrom({
    agent: agentOf(config),
    question: text,
    chunks,
    history: chatHistory(history),
    chatter: chatterOf(scope),
  });

  const latency = Date.now() - started;

  if (!outcome.ok) {
    await recordRun({
      kind: 'REPLY',
      status: 'SKIPPED',
      reason: 'no-context',
      conversation_id: conversationId,
      question: text.slice(0, 2000),
      latency_ms: latency,
    });
    return null;
  }

  await recordRun({
    kind: 'REPLY',
    status: 'SENT',
    conversation_id: conversationId,
    question: text.slice(0, 2000),
    answer: outcome.body,
    citations: citationsOf(outcome.used),
    via: outcome.via,
    latency_ms: latency,
  });

  return { text: outcome.body, via: outcome.via };
}

// ── The screen's one read ──────────────────────────────────────────────────

/**
 * Everything the assistant screen shows, in one answer.
 *
 * `available: false` is the migration-not-run case: the screen then explains
 * itself instead of failing, and the reply path above keeps using the old
 * knowledge block.
 */
async function state() {
  let assistant;
  let sources;

  try {
    [assistant, sources] = await Promise.all([
      ensure(),
      prisma.whatsAppAssistantSource.findMany({ orderBy: { created_at: 'desc' } }),
    ]);
  } catch (err) {
    if (!isMissingTable(err)) throw err;

    return {
      available: false,
      assistant: defaults(),
      sources: [],
      usage: { runs: 0, replies: 0, last_at: null },
    };
  }

  const readySourceCount = sources.filter((source) => source.status === 'READY').length;

  return {
    available: true,
    assistant: { ...assistant, readySourceCount, sourceCount: sources.length },
    sources,
    usage: await usage(),
  };
}

module.exports = {
  ID,
  CAPS,
  PAGE,
  AssistantError,
  isMissingTable,
  words,
  numbers,
  answers,
  state,
  save,
  setActive,
  replyMode,
  addNote,
  addFile,
  replaceFile,
  retry,
  remove,
  downloadUrl,
  search,
  ask,
  reply,
  runs,
  aiUsageReport: aiUsage.usageReport,
};
