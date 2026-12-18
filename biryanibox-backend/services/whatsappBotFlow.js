// The bot flow's storage and its side effects: one authored document per
// workspace, and the sending that a card turn turns into.
//
// The authored shape lives in `botFlow.js` and the message shape in
// `botRender.js`; both are pure. This file is the half that talks to Postgres,
// Supabase Storage and Meta, so the route handler stays a translation between
// HTTP and these calls.
const prisma = require('../config/prisma');
const wa = require('./whatsappService');
const botFlow = require('./botFlow');
const botRender = require('./botRender');
const {
  putBotMediaObject,
  listBotMediaObjects,
  removeBotMediaObject,
  isConfigured: storageConfigured,
} = require('../config/supabase');

/** One flow per workspace; the column is unique, so `scope` is the whole key. */
const SCOPE = 'account';

/** Where card assets sit inside their bucket. */
const MEDIA_FOLDER = 'cards';

/**
 * How long a hand-off keeps the bot quiet.
 *
 * Two minutes: long enough for whoever reads the desk to answer and take the
 * thread over, short enough that a customer who is never answered is not left
 * talking to nothing. An operator's own reply clears it immediately.
 */
const AUTO_RESUME_MS = 2 * 60 * 1000;

/** A refusal the route can turn into a 400 without guessing at the message. */
class BotFlowError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const isMissingTable = (err) => err && err.code === 'P2021';

/**
 * The flow as it is now, plus where it came from.
 *
 * `stored: false` means nobody has saved a flow yet, and the draft is the one
 * derived from the keyword bots this workspace already had. That distinction is
 * what lets the reply path keep behaving exactly as it did until the owner
 * makes the first save — the builder shows them the migration, it does not
 * perform it behind their back.
 */
const read = async () => {
  let row = null;
  try {
    row = await prisma.whatsAppBotFlow.findUnique({ where: { scope: SCOPE } });
  } catch (err) {
    // A deployment that has not run the migration still has a working inbox.
    if (!isMissingTable(err)) throw err;
  }

  const stored = botFlow.flowIn(row?.data);
  if (stored) return { flow: stored, stored: true, updated_at: row.updated_at };

  const bots = await prisma.whatsAppBot.findMany({ orderBy: { created_at: 'asc' } });
  return { flow: botFlow.deriveFlow(bots), stored: false, updated_at: null };
};

/**
 * Replaces the flow, after refusing anything a customer could walk into.
 *
 * The whole document is replaced rather than merged: a card deleted in the
 * builder has to be gone on the next read, and a merge would resurrect it.
 */
const save = async (body) => {
  const flow = botFlow.flowIn(body?.flow ?? body);
  if (!flow) throw new BotFlowError('The bot could not be read as a flow');

  const problem = botFlow.flowProblem(flow);
  if (problem) throw new BotFlowError(problem);

  const data = flow;
  const row = await prisma.whatsAppBotFlow.upsert({
    where: { scope: SCOPE },
    create: { scope: SCOPE, data },
    update: { data },
  });

  return { flow: botFlow.flowIn(row.data), stored: true, updated_at: row.updated_at };
};

// ── The card library ────────────────────────────────────────────────────────

/** What a file is, in Meta's vocabulary. */
const kindOf = (mime) => {
  const value = String(mime || '').toLowerCase();
  if (value.startsWith('image/')) return 'image';
  if (value.startsWith('video/')) return 'video';
  return 'document';
};

/** A name safe to build an object key from, with its extension kept. */
const safeName = (filename) => String(filename || 'file')
  .trim()
  .replace(/[^\w.\-]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(-120) || 'file';

const uploadMedia = async ({ buffer, mime, filename }) => {
  if (!storageConfigured) throw new BotFlowError('File storage is not configured', 503);
  if (!buffer || !buffer.length) throw new BotFlowError('The file is empty');

  const name = safeName(filename);
  const path = `${MEDIA_FOLDER}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${name}`;
  const url = await putBotMediaObject(path, buffer, mime);
  if (!url) throw new BotFlowError('The file could not be stored', 502);

  return { path, url, name, mime: mime || '', size: buffer.length, kind: kindOf(mime) };
};

const listMedia = async () => {
  if (!storageConfigured) return [];
  const rows = await listBotMediaObjects(MEDIA_FOLDER);
  return rows.map((row) => ({ ...row, kind: kindOf(row.mime) }));
};

/** Only this library may be deleted from: the route takes a path from the client. */
const removeMedia = async (path) => {
  const clean = String(path || '').trim();
  if (!clean.startsWith(`${MEDIA_FOLDER}/`) || clean.includes('..')) {
    throw new BotFlowError('That file is not part of the card library');
  }
  await removeBotMediaObject(clean);
  return true;
};

// ── Sending ─────────────────────────────────────────────────────────────────

/** One outgoing row, and the thread moves to it. Both halves always happen. */
const record = async (conversationId, data) => {
  const row = await prisma.whatsAppMessage.create({
    data: { conversation_id: conversationId, direction: 'out', ...data },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conversationId },
    data: { last_message_at: new Date() },
  });
  return row;
};

/**
 * A send that is allowed to fail.
 *
 * A failed message is a fact about the thread, so it is written down with its
 * error rather than thrown away — the operator sees that the bot tried and
 * Meta refused, which is the only clue when a number has been blocked.
 */
const attempt = async (send) => {
  try {
    return { metaId: await send(), status: 'sent', error: null };
  } catch (err) {
    return { metaId: null, status: 'failed', error: String(err?.message || 'Could not send') };
  }
};

const sendLine = async ({ account, contact, conversation, text, type = 'text', payload = null }) => {
  const outcome = await attempt(() => wa.sendText(account, contact.phone, text));
  await record(conversation.id, {
    body: text,
    message_type: type,
    kind: 'text',
    status: outcome.status,
    error: outcome.error,
    meta_id: outcome.metaId,
    ...(payload ? { payload } : {}),
  });
  return outcome;
};

/**
 * An interactive message (buttons, a URL button) written down like any other
 * outgoing message. `body` is the text the inbox thread shows.
 */
const sendInteractiveMessage = async ({ account, contact, conversation, interactive, body = '', payload = null }) => {
  const outcome = await attempt(() => wa.sendInteractive(account, contact.phone, interactive));
  await record(conversation.id, {
    body,
    message_type: 'text',
    kind: 'interactive',
    status: outcome.status,
    error: outcome.error,
    meta_id: outcome.metaId,
    ...(payload ? { payload } : {}),
  });
  return outcome;
};

const sendLinkedFile = async ({ account, contact, conversation, type, link, name, caption = '', payload = null }) => {
  const outcome = await attempt(() => wa.sendLinkMedia(account, contact.phone, {
    type,
    link,
    filename: name,
    caption,
  }));
  await record(conversation.id, {
    body: caption || name || '',
    message_type: 'media',
    kind: type,
    status: outcome.status,
    error: outcome.error,
    meta_id: outcome.metaId,
    ...(payload ? { payload } : {}),
  });
  return outcome;
};

/**
 * One card, as however many messages it takes.
 *
 * Files first, then pictures, then the card itself — the order the customer
 * should read them in. The card carries a snapshot of the whole flow, which is
 * what lets a tap months later be answered by the menu it was drawn on.
 */
const sendCard = async ({ account, contact, conversation, flow, card }) => {
  const delivery = botRender.deliverCard(card);

  for (const file of delivery.files) {
    await sendLinkedFile({
      account,
      contact,
      conversation,
      type: file.kind === 'video' ? 'video' : 'document',
      link: file.url,
      name: file.name,
    });
  }

  for (const photo of delivery.photos) {
    await sendLinkedFile({ account, contact, conversation, type: 'image', link: photo, name: '' });
  }

  const payload = botFlow.snapshotOf(flow, card.id);
  const { message } = delivery;

  if (message.kind === 'text') {
    await sendLine({ account, contact, conversation, text: message.body, payload });
    return;
  }

  const outcome = await attempt(() => wa.sendInteractive(account, contact.phone, message.interactive));
  await record(conversation.id, {
    // The body is what the thread and the conversation list show; the buttons
    // live in the payload as `kind`, so the inbox can tell the two apart.
    body: message.body,
    message_type: 'text',
    kind: 'interactive',
    status: outcome.status,
    error: outcome.error,
    meta_id: outcome.metaId,
    payload,
  });
};

/**
 * What a card turn asks for, done.
 *
 * `handoff` is the one action with a state change: the owner's line goes out and
 * the bot steps back from the thread for a couple of minutes, so a person can
 * answer without the menu talking over them.
 */
const perform = async ({ account, contact, conversation, flow, turn }) => {
  switch (turn.kind) {
    case 'say':
      return sendLine({ account, contact, conversation, text: turn.body });

    case 'handoff': {
      const line = String(flow?.handoffMessage || '').trim() || botFlow.HANDOFF_DEFAULT;
      const outcome = await sendLine({ account, contact, conversation, text: line });
      await prisma.whatsAppConversation.update({
        where: { id: conversation.id },
        data: { bot_paused_until: new Date(Date.now() + AUTO_RESUME_MS) },
      });
      return { ...outcome, status: 'handoff' };
    }

    case 'card':
      await sendCard({ account, contact, conversation, flow: turn.flow || flow, card: turn.card });
      return { status: 'sent' };

    case 'cards':
      for (const card of turn.cards) {
        await sendCard({ account, contact, conversation, flow: turn.flow || flow, card });
      }
      return { status: 'sent' };

    default:
      return null;
  }
};

module.exports = {
  SCOPE,
  MEDIA_FOLDER,
  AUTO_RESUME_MS,
  BotFlowError,
  isMissingTable,
  read,
  save,
  uploadMedia,
  listMedia,
  removeMedia,
  perform,
  sendLine,
  sendInteractiveMessage,
  sendLinkedFile,
  sendCard,
};
