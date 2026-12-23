// WhatsApp Automation — the admin-panel half of the standalone whatsappaotms
// product, re-expressed on this platform's routing (Express router + the
// dashboard's `?tab=automation&sub=…` deep links).
//
// The restaurant is a single workspace, so the account, business profile and
// assistant settings are singletons; contacts, conversations, templates,
// campaigns, bots and team rows are ordinary CRUD. The Meta webhook is public
// and mounted with a raw body parser in server.js so the signature can be
// verified over the exact bytes Meta signed.

const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const router = express.Router();

const prisma = require('../config/prisma');
const { protect, authorize } = require('../middleware/auth');
const { withId, withIds } = require('../utils/serialize');
const wa = require('../services/whatsappService');
const campaignRunner = require('../services/whatsappCampaignRunner');
const campaignService = require('../services/whatsappCampaigns');
const leadService = require('../services/whatsappLeads');
const botFlow = require('../services/botFlow');
const botFlowService = require('../services/whatsappBotFlow');
const aiAgent = require('../services/aiAgent');
const orderBooking = require('../services/orderBooking');
const templateLibrary = require('../services/whatsappTemplateLibrary');
const templateMedia = require('../services/whatsappTemplateMedia');
const templateSend = require('../services/whatsappTemplateSend');
const inboxBus = require('../utils/inboxBus');
const { notify } = require('../utils/notify');
const secretBox = require('../utils/secretBox');
// Attachments are copied into a private bucket, never served from Meta's
// expiring address.
const { putWhatsAppObject, signWhatsAppObject, isConfigured: storageConfigured } = require('../config/supabase');

const admin = [protect, authorize('owner', 'manager')];
const isNotFound = (err) => err && err.code === 'P2025';
const isDuplicate = (err) => err && err.code === 'P2002';

// Customer-facing replies always speak as the restaurant. `account.business_name`
// is whatever Meta verified on the connected WABA (it can be another venture's
// legal name), so it must never leak into an assistant reply or fallback line.
const RESTAURANT_NAME = 'Biryani Box';

/** The kinds Meta sends that carry a file this inbox must keep a handle on. */
const ATTACHMENT_KINDS = new Set(['image', 'video', 'audio', 'document', 'sticker']);

// An attachment arrives in memory and leaves again inside the same request, so
// nothing is written to this server's disk. 16 MB is Meta's own cap for images,
// video and audio (documents may be larger, and are refused here instead).
const attachment = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 16 * 1024 * 1024, files: 1 },
});
const singleFile = (req, res, next) => attachment.single('file')(req, res, (err) => {
  if (!err) return next();
  const message = err.code === 'LIMIT_FILE_SIZE'
    ? 'Files are limited to 16 MB'
    : String(err.message || 'That file could not be read');
  return res.status(400).json({ success: false, message });
});

/**
 * Tokens never leave the server — the card only reports whether one exists.
 *
 * The verify token is the one exception: Meta's panel asks the operator to
 * paste it, so it is returned in full. The access token leaves four characters
 * (enough to tell two tokens apart, useless as a credential) and the app secret
 * leaves nothing at all.
 */
const accountView = (row) => {
  if (!row) return null;
  const {
    access_token, verify_token, access_token_cipher, verify_token_cipher, app_secret_cipher, ...rest
  } = row;

  const verifyToken = wa.verifyTokenOf(row);
  const accessToken = wa.openSecretOrNull(access_token_cipher) || access_token || '';
  // Derived, never stored: details → webhook → live, or error. `waiting` is a
  // screen state (the operator pressed Continue), so it stays in the browser.
  const stage = wa.stageOf(row);

  return withId({
    ...rest,
    // An empty row cannot be in error: that column only describes a connection
    // that exists, so the chip follows the stage instead of a stale value.
    status: stage === 'details' ? 'disconnected' : row.status,
    has_access_token: Boolean(accessToken),
    has_verify_token: Boolean(verifyToken),
    has_app_secret: Boolean(app_secret_cipher),
    token_hint: accessToken ? `••••${String(accessToken).slice(-4)}` : '',
    stage,
    webhook: {
      callback_url: publicWebhookUrl(),
      verify_token: verifyToken || null,
      verified_at: row.webhook_verified_at || null,
      last_event_at: row.last_event_at || null,
      event_count: row.event_count || 0,
    },
  });
};

const ensureProfile = async () => {
  const row = await prisma.whatsAppProfile.findUnique({ where: { id: 'profile' } });
  return row || prisma.whatsAppProfile.create({ data: { id: 'profile' } });
};

const ensureSettings = async () => {
  const row = await prisma.whatsAppSettings.findUnique({ where: { id: 'settings' } });
  return row || prisma.whatsAppSettings.create({ data: { id: 'settings' } });
};

const safeEqual = (a, b) => {
  const left = Buffer.from(String(a), 'utf8');
  const right = Buffer.from(String(b), 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

// Meta allows free-form text only inside the 24 hours the customer's last
// message opened. Outside it an approved template is the only way in, so the
// send path refuses rather than spending a Graph round-trip on a certain 400.
const CUSTOMER_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Tells every browser with the inbox open that one conversation moved.
 *
 * Wrapped so a dead stream can never fail the write that announced it — the
 * message is stored whether or not anyone is listening.
 */
const announce = (conversationId) => {
  try { inboxBus.publish(conversationId); } catch { /* nobody listening */ }
};

/**
 * The stream is the one route EventSource can reach: it cannot send an
 * Authorization header, so the token rides in the query string and is checked
 * here with the same secret and the same user lookup `protect` performs.
 */
const resolveStreamUser = async (token) => {
  if (!token) return null;
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await prisma.user.findUnique({
    where: { id: decoded.id },
    select: { id: true, role: true },
  });
  return user || null;
};

// ── Meta webhook (public) ────────────────────────────────────────────────────

/**
 * The URL Meta must reach for the handshake. Only the deployment knows its own
 * public origin, so the server reports it rather than letting the browser infer
 * one from its build-time VITE_API_URL — which is where a stale or localhost
 * value used to end up pasted into Meta's dashboard.
 */
const publicWebhookUrl = () => {
  const configured = String(process.env.WHATSAPP_WEBHOOK_PUBLIC_URL || '').trim();
  return configured ? configured.replace(/\/+$/, '') : null;
};

// GET /api/whatsapp-automation/webhook — Meta's one-time subscription check.
router.get('/webhook', async (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode !== 'subscribe' || !token) {
    return res.status(403).json({ success: false, message: 'Webhook handshake expected mode=subscribe and a token' });
  }

  try {
    const account = await prisma.whatsAppAccount.findFirst();
    // The row's own token wins, because it is the one the screen hands to the
    // operator. Both deployment names are read: the variable shipped first as
    // WHATSAPP_VERIFY_TOKEN, and a .env written from the other project uses the
    // longer WHATSAPP_WEBHOOK_VERIFY_TOKEN. Reading one name only is why a
    // correct token answered 403 here for both right and wrong values.
    const expected = wa.verifyTokenOf(account)
      || process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
      || process.env.WHATSAPP_VERIFY_TOKEN
      || '';

    if (!expected || !safeEqual(expected, token)) {
      console.warn('[WhatsApp] Webhook handshake rejected: verify token does not match');
      return res.status(403).json({ success: false, message: 'Verify token mismatch' });
    }

    if (account) {
      // The handshake is the only proof Meta can actually reach this
      // deployment, so it is what moves the card from "credentials accepted"
      // to "ready for events" — credentials alone never did.
      await prisma.whatsAppAccount.update({
        where: { id: account.id },
        data: { webhook_verified_at: new Date() },
      });
    }

    return res.status(200).send(String(challenge ?? ''));
  } catch (err) {
    console.error('[WhatsApp] Webhook handshake failed:', err.message);
    return res.status(403).json({ success: false, message: 'Handshake failed' });
  }
});

/**
 * Records one inbound message: upserts the contact, reopens (or opens) the
 * conversation, appends the row and bumps the sidebar counter. Returns the
 * pieces the auto-reply step needs.
 */
const recordInbound = async (value, message) => {
  const from = wa.normalizePhone(message.from);
  if (!from) return null;

  // Meta replays a delivery it believes failed, and the same wamid then arrives
  // twice. The stored row is the record of the first one, so a replay stops
  // here instead of duplicating the message, the unread badge and the reply.
  if (message.id) {
    const seen = await prisma.whatsAppMessage.findFirst({
      where: { meta_id: String(message.id) },
      select: { id: true },
    });
    if (seen) return null;
  }

  const profileName = value?.contacts?.[0]?.profile?.name || '';

  const existing = await prisma.whatsAppContact.findUnique({ where: { phone: from } });
  const contact = existing
    ? (profileName && profileName !== existing.name
        ? await prisma.whatsAppContact.update({ where: { id: existing.id }, data: { name: profileName } })
        : existing)
    : await prisma.whatsAppContact.create({ data: { phone: from, name: profileName } });

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id },
    orderBy: { last_message_at: 'desc' },
  });

  if (!conversation) {
    conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });
  }

  // Meta names the shape of the message and, for a file, hands over an id that
  // expires. Both are kept: that id is the only way back to the bytes later,
  // and dropping it is what used to leave a thread showing "[image]" and
  // nothing else.
  const kind = String(message.type || 'text');
  const attachment = message[kind] && typeof message[kind] === 'object' && !Array.isArray(message[kind])
    ? message[kind]
    : null;

  // A reaction is not a message of its own: it changes one already in the
  // thread, so it lands on that row instead of adding a line and waking the
  // bots. An empty emoji is Meta's way of taking the reaction back.
  if (kind === 'reaction') {
    const target = String(message.reaction?.message_id || '');
    const emoji = String(message.reaction?.emoji || '').slice(0, 32);
    if (target) {
      await prisma.whatsAppMessage.updateMany({
        where: { meta_id: target },
        data: { reaction: emoji || null },
      });
    }
    // The reaction still gets a row of its own, hidden from the thread. It is
    // the customer touching the chat, and the 24-hour window is measured from
    // their last touch — folding it away with nothing stored left the composer
    // locked on a customer who had just answered with an emoji.
    await prisma.whatsAppMessage.create({
      data: {
        conversation_id: conversation.id,
        direction: 'in',
        body: emoji || 'Reaction removed',
        message_type: 'reaction',
        kind: 'reaction',
        status: 'received',
        meta_id: message.id || null,
      },
    });
    // Deliberately not counted as unread: the emoji sits on a message the
    // operator has already seen, so there is nothing new to go and read.
    await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { status: 'open', last_message_at: new Date() },
    });
    // This branch returns null, so the caller skips its own announcement.
    announce(conversation.id);
    return null;
  }

  // A pinned location stores its label and its coordinates in one readable
  // line; the thread turns the tail of it into a map link.
  const place = kind === 'location' ? message.location || {} : null;
  const cards = kind === 'contacts' && Array.isArray(message.contacts) ? message.contacts : null;

  // What the person wrote, if they wrote anything. A file sent without a
  // caption has no body at all — the thread reads its kind instead of a
  // placeholder, and the conversation list does the same.
  const body = message.text?.body
    || message.button?.text
    || message.interactive?.button_reply?.title
    || message.interactive?.list_reply?.title
    || attachment?.caption
    || (place
      ? [place.name || place.address, [place.latitude, place.longitude].filter((v) => v !== undefined).join(', ')].filter(Boolean).join(' · ')
      : '')
    || (cards
      ? cards.map((card) => [card.name?.formatted_name, card.phones?.[0]?.phone].filter(Boolean).join(' ')).join(' · ')
      : '')
    || '';

  // An interactive reply names the button or row that was tapped, next to the
  // title the thread shows. The title is enough to read the message; the id is
  // what lets the card router answer the menu the customer actually saw, even
  // after the owner has renamed the button under it.
  const reply = message.interactive?.button_reply || message.interactive?.list_reply || null;
  const payload = reply?.id
    ? { tap: { id: String(reply.id), title: String(reply.title || '') } }
    : null;

  // A reply quotes an earlier message. Meta only returns that message's wamid,
  // so it is resolved back to the row the thread already shows.
  let quotedId = null;
  if (message.context?.id) {
    const quoted = await prisma.whatsAppMessage.findFirst({
      where: { meta_id: String(message.context.id) },
      select: { id: true },
    });
    quotedId = quoted?.id || null;
  }

  const row = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'in',
      body: String(body).slice(0, 4000),
      message_type: ATTACHMENT_KINDS.has(kind) ? 'media' : 'text',
      kind,
      media_id: attachment?.id || null,
      media_mime: attachment?.mime_type || null,
      media_name: attachment?.filename || null,
      quoted_id: quotedId,
      status: 'received',
      meta_id: message.id || null,
      ...(payload ? { payload } : {}),
    },
  });

  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { unread: { increment: 1 }, status: 'open', last_message_at: new Date() },
  });

  return { contact, conversation, row, body: String(body), payload, isNewContact: !existing };
};

/**
 * Bot first (deterministic), assistant second, nothing when both are off.
 *
 * There is no greeting turn: a brand-new number is answered by the entry card
 * (or the assistant), which is the same thing that answers a returning one —
 * so the first message a customer reads always offers them a way forward.
 *
 * Once the workspace has saved a card flow, that flow owns the reply path: a tap
 * is answered by the card it came from, a keyword rule by its card, and anything
 * else by the assistant — or, when there is none, by the flow's entry card.
 * Until the first save the keyword bots this module shipped with keep
 * answering, so nothing about the customer's experience changes behind the
 * owner's back.
 */
const autoReply = async ({ contact, conversation, row, body, payload, isNewContact }) => {
  const settings = await ensureSettings();
  if (!settings.auto_reply && !settings.ai_enabled) return null;

  // A card asked for a person. The bot stays quiet on this thread until the
  // pause lapses; an operator's own reply lifts it sooner.
  if (conversation.bot_paused_until && new Date(conversation.bot_paused_until).getTime() > Date.now()) {
    return null;
  }

  const account = await wa.getAccount();
  // The same gate every other send path uses: a number id and a token that still
  // opens. Replying into a disconnected account only produces failed rows.
  if (!wa.canSend(account)) return null;

  // There is no separate greeting any more. A new contact is answered by the
  // bot's entry card or by the assistant itself, so the first thing a customer
  // reads is the thing that also offers them a way forward — not a line that
  // says hello and then waits for a second message.
  const { flow, stored } = await botFlowService.read();

  if (stored && settings.auto_reply) {
    // What we sent to this thread, newest first. A tap is answered by the menu
    // it was drawn on, even when that menu is no longer the latest message.
    // Notes are skipped: they never reached the phone, so nothing on the
    // customer's screen can be read from them.
    const outbound = await prisma.whatsAppMessage.findMany({
      where: { conversation_id: conversation.id, direction: 'out', message_type: { not: 'note' } },
      orderBy: { created_at: 'desc' },
      take: 20,
      select: { payload: true },
    });

    const turn = botFlow.cardTurn({
      body,
      payload: payload || row?.payload || null,
      outbound: outbound.map((sent) => sent.payload),
      flow,
    });

    if (turn.kind !== 'none') {
      return botFlowService.perform({ account, contact, conversation, flow, turn });
    }

    const matched = botFlow.ruleReply(flow, body);
    if (matched) {
      return botFlowService.perform({
        account,
        contact,
        conversation,
        flow,
        turn: { kind: 'card', flow, card: matched.card },
      });
    }
  }

  // The keyword bots, exactly as they ran before cards existed.
  if (!stored && settings.auto_reply) {
    const bot = isNewContact
      ? await prisma.whatsAppBot.findFirst({ where: { enabled: true, trigger_type: 'new_contact' } })
        || await wa.matchBot(body)
      : await wa.matchBot(body);

    if (bot) {
      await prisma.whatsAppBot.update({ where: { id: bot.id }, data: { hits: { increment: 1 } } });
      return botFlowService.sendLine({ account, contact, conversation, text: bot.reply });
    }
  }

  if (settings.ai_enabled) {
    // Internal notes are excluded: they are the team talking about the
    // customer, and feeding them to the model risks echoing one back.
    const history = await prisma.whatsAppMessage.findMany({
      where: { conversation_id: conversation.id, message_type: { notIn: ['note', 'reaction'] } },
      orderBy: { created_at: 'desc' },
      take: 10,
      select: { direction: true, body: true },
    });

    // The assistant quotes the indexed material and records what it said. A
    // failure here must never swallow the customer's message: the error is
    // logged, and the flow's entry card is what they get instead.
    let reply = null;
    try {
      reply = await aiAgent.reply({
        question: body,
        history: history.reverse(),
        businessName: RESTAURANT_NAME,
        conversationId: conversation.id,
        contactPhone: contact.phone,
      });
    } catch (err) {
      console.error('[Assistant] reply could not be produced:', err.message);
    }

    if (reply?.text) {
      return botFlowService.sendLine({ account, contact, conversation, text: reply.text, type: 'ai' });
    }
  }

  // Nothing matched. A stored flow still has an honest answer: its entry card,
  // which is the returning-customer card for someone who has written before.
  if (stored && settings.auto_reply) {
    const greetingId = isNewContact ? flow.rootCardId : (flow.returnCardId || flow.rootCardId);
    const card = greetingId ? flow.cards.find((rowAt) => rowAt.id === greetingId) : null;

    if (card) {
      return botFlowService.perform({
        account,
        contact,
        conversation,
        flow,
        turn: { kind: 'card', flow, card },
      });
    }
  }

  return null;
};

/** Meta names the account in every delivery: the WABA on the entry, the phone
 *  number id inside each change. Both are collected because a receipt may carry
 *  only one of them. */
const identityFromPayload = (payload) => {
  const phoneIds = new Set();
  const wabaIds = new Set();
  for (const entry of Array.isArray(payload?.entry) ? payload.entry : []) {
    if (entry?.id) wabaIds.add(String(entry.id));
    for (const change of entry?.changes || []) {
      const id = change?.value?.metadata?.phone_number_id;
      if (id) phoneIds.add(String(id));
    }
  }
  return { phoneIds: [...phoneIds], wabaIds: [...wabaIds] };
};

/**
 * The table holds one account per deployment, so a payload naming one is
 * authoritative and a payload with no ids at all still belongs to that row. Two
 * rows and no match is ambiguous, and a guess would decide which secret
 * verifies the delivery — so it is refused instead.
 */
const resolveAccount = async ({ phoneIds, wabaIds }) => {
  const or = [];
  if (phoneIds.length) or.push({ phone_number_id: { in: phoneIds } });
  if (wabaIds.length) or.push({ waba_id: { in: wabaIds } });
  if (or.length) {
    const matched = await prisma.whatsAppAccount.findFirst({ where: { OR: or } });
    if (matched) return matched;
  }
  const rows = await prisma.whatsAppAccount.findMany({ take: 2 });
  return rows.length === 1 ? rows[0] : null;
};

/** Hex digests are compared as bytes; a malformed header is a rejection rather
 *  than an exception, because timingSafeEqual throws on a length mismatch. */
const safeEqualHex = (a, b) => {
  if (!/^[a-f0-9]+$/i.test(String(a)) || !/^[a-f0-9]+$/i.test(String(b))) return false;
  const left = Buffer.from(String(a), 'hex');
  const right = Buffer.from(String(b), 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

/** One line per account, not per delivery: a missing secret would otherwise
 *  repeat this warning for every message Meta sends. */
const warnedSecrets = new Set();
const noteMissingSecret = (account) => {
  const key = account?.id || 'account';
  if (warnedSecrets.has(key)) return;
  warnedSecrets.add(key);
  console.warn('[WhatsApp] Inbound delivery rejected: no Meta App Secret is stored for this account — save it on the WhatsApp screen');
};

// A receipt is the only thing that moves a campaign from "Meta accepted it"
// to "the phone has it", so the row's status only ever moves forward. A late
// `delivered` arriving after `read` must not walk it backwards.
const RECEIPT_RANK = { sent: 1, delivered: 2, read: 3 };

const advanceCampaignRecipient = async (metaId, next, errorTitle) => {
  const row = await prisma.whatsAppCampaignRecipient.findFirst({
    where: { meta_id: metaId },
    select: { id: true, status: true, campaign_id: true, delivered_at: true },
  });
  if (!row) return null;

  const current = RECEIPT_RANK[row.status] || 0;

  if (next === 'failed') {
    // "failed" here is Meta giving up on a message it already accepted; the row
    // stays visible with the reason instead of silently reading as delivered.
    await prisma.whatsAppCampaignRecipient.update({
      where: { id: row.id },
      data: { status: 'failed', error: String(errorTitle || 'Meta reported a delivery failure').slice(0, 400) },
    });
  } else if ((RECEIPT_RANK[next] || 0) > current) {
    const now = new Date();

    await prisma.whatsAppCampaignRecipient.update({
      where: { id: row.id },
      data: {
        status: next,
        // A read receipt implies delivery; the detail table shows both clocks.
        ...(next === 'delivered' ? { delivered_at: now } : {}),
        ...(next === 'read' ? { delivered_at: row.delivered_at || now, read_at: now } : {}),
      },
    });
  } else {
    return row.campaign_id;
  }

  // Recompute on the receipt too, so the progress bar advances without waiting
  // for the runner to finish another batch.
  await campaignRunner.countersOf(row.campaign_id).then((counters) => (
    prisma.whatsAppCampaign.update({ where: { id: row.campaign_id }, data: counters })
  )).catch(() => {});

  return row.campaign_id;
};

// POST /api/whatsapp-automation/webhook — inbound messages and receipts.
//
// The signature is checked against the secret stored for the account the
// payload names, and before anything is written: an unauthenticated delivery
// must not be able to create contacts, conversations or auto-replies.
// Verification is never optional — an account without a usable secret is
// rejected rather than waved through, and no platform-wide META_APP_SECRET is
// consulted.
router.post('/webhook', async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

  let payload;
  try {
    payload = JSON.parse(raw.toString('utf8') || '{}');
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid webhook payload' });
  }

  let account;
  try {
    account = await resolveAccount(identityFromPayload(payload));
  } catch (err) {
    // Nothing has been written yet, so a retry is both safe and what we want.
    console.error('[WhatsApp] Webhook account lookup failed:', err.message);
    return res.status(500).json({ success: false, message: 'Webhook could not be processed' });
  }

  if (!account) {
    return res.status(403).json({ success: false, message: 'Unknown WhatsApp account', code: 'ACCOUNT_UNKNOWN' });
  }

  if (!account.app_secret_cipher) {
    noteMissingSecret(account);
    return res.status(403).json({ success: false, message: 'No Meta App Secret is stored for this account', code: 'APP_SECRET_MISSING' });
  }

  let appSecret;
  try {
    appSecret = secretBox.open(account.app_secret_cipher);
  } catch (err) {
    // Rotating WHATSAPP_ENCRYPTION_KEY lands here: the stored value is intact
    // but no longer readable, and the fix is to save the secret again.
    console.error('[WhatsApp] Stored app secret cannot be opened:', err.message);
    return res.status(403).json({ success: false, message: 'The stored Meta App Secret cannot be decrypted', code: 'APP_SECRET_UNREADABLE' });
  }

  const [scheme, digest] = String(req.get('x-hub-signature-256') || '').split('=');
  const expected = crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
  if (scheme !== 'sha256' || !digest || !safeEqualHex(digest, expected)) {
    console.warn('[WhatsApp] Webhook delivery signature rejected');
    return res.status(403).json({ success: false, message: 'Signature mismatch', code: 'SIGNATURE_INVALID' });
  }

  // Delivery proof, stamped before anything is parsed: a payload shape this
  // deployment does not recognise is still evidence that Meta can reach it.
  await wa.noteEvent(account.id);

  try {
    const entries = Array.isArray(payload.entry) ? payload.entry : [];

    for (const entry of entries) {
      for (const change of entry.changes || []) {
        const value = change.value || {};

        // A template verdict names the WABA on the entry and the template id in
        // the value — never a phone number, which is why it is read on its own
        // before anything that expects `value.metadata`.
        if (change.field === 'message_template_status_update') {
          const metaId = value.message_template_id ? String(value.message_template_id) : '';
          if (metaId) {
            const event = String(value.event || 'PENDING').toUpperCase();
            try {
              await templateLibrary.applyStatus({ metaId, event, reason: value.reason ?? null });
            } catch (err) {
              // A verdict that cannot be written must not make Meta replay
              // deliveries that were already stored.
              console.error('[WhatsApp] Template status could not be applied:', err.message);
            }
          }
          continue;
        }

        // Delivery / read / failed receipts for rows we sent.
        for (const status of value.statuses || []) {
          if (!status.id) continue;
          const next = ['sent', 'delivered', 'read', 'failed'].includes(status.status) ? status.status : 'sent';
          // Read before writing so the tick that just changed has an owner to
          // announce: a receipt is the one update that arrives with no message.
          const touched = await prisma.whatsAppMessage.findFirst({
            where: { meta_id: status.id },
            select: { conversation_id: true },
          });
          await prisma.whatsAppMessage.updateMany({
            where: { meta_id: status.id },
            data: { status: next, ...(status.errors?.[0]?.title ? { error: status.errors[0].title } : {}) },
          });
          if (touched) announce(touched.conversation_id);

          // A campaign send is not a thread message, so its receipt has to move
          // the recipient row — that is where the campaign's progress lives.
          try {
            await advanceCampaignRecipient(status.id, next, status.errors?.[0]?.title);
          } catch (err) {
            // Bookkeeping must never cost the inbox a delivery it already stored.
            console.error('[WhatsApp] Campaign receipt could not be applied:', err.message);
          }
        }

        for (const message of value.messages || []) {
          const recorded = await recordInbound(value, message);
          if (!recorded) continue;

          // Before the bots answer: the operator sees the customer's message now
          // rather than after a reload or the next poll.
          announce(recorded.conversation.id);

          try {
            // The bill's CASH / UPI ID / QR buttons are answered here so the
            // generic bot/assistant never talks over the payment choice.
            const handledBillTap = await orderBooking.handleBillTap({ account, ...recorded });
            if (handledBillTap) continue;
            await autoReply(recorded);
          } catch (err) {
            // A reply failure must not make Meta retry a message already stored.
            console.error('[WhatsApp] Auto-reply failed:', err.message);
          }
        }
      }
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    // The delivery was authentic, so a non-2xx would make Meta replay the whole
    // batch and duplicate rows already written; the log carries the failure.
    console.error('[WhatsApp] Webhook delivery could not be stored:', err.message);
    return res.status(200).json({ success: false, message: 'Ignored' });
  }
});

// ── Overview ────────────────────────────────────────────────────────────────

router.get('/overview', ...admin, async (req, res, next) => {
  try {
    const today = startOfToday();
    const [account, settings, contacts, openConversations, unread, templates, campaigns, bots, team, inboundToday, outboundToday, recent] = await Promise.all([
      wa.getAccount(),
      ensureSettings(),
      prisma.whatsAppContact.count(),
      prisma.whatsAppConversation.count({ where: { status: 'open' } }),
      prisma.whatsAppConversation.aggregate({ _sum: { unread: true } }),
      prisma.whatsAppTemplate.count(),
      prisma.whatsAppCampaign.count(),
      prisma.whatsAppBot.count({ where: { enabled: true } }),
      prisma.whatsAppTeamMember.count(),
      prisma.whatsAppMessage.count({ where: { direction: 'in', created_at: { gte: today } } }),
      prisma.whatsAppMessage.count({ where: { direction: 'out', created_at: { gte: today } } }),
      prisma.whatsAppConversation.findMany({
        orderBy: { last_message_at: 'desc' },
        take: 5,
        include: { contact: true, messages: { orderBy: { created_at: 'desc' }, take: 1 } },
      }),
    ]);

    res.json({
      success: true,
      data: {
        account: accountView(account),
        ai_configured: wa.aiConfigured(),
        // Surfaced so the Overview checklist knows whether the assistant has
        // anything real to answer from, without a second round trip.
        ai_facts: Boolean(String(settings.knowledge || '').trim()),
        ai_enabled: Boolean(settings.ai_enabled),
        // Read from the raw row: the Overview checklist needs this before the
        // account is shaped into accountView.
        app_secret_configured: Boolean(account?.app_secret_cipher),
        webhook_url: publicWebhookUrl(),
        stats: {
          contacts,
          open_conversations: openConversations,
          unread: unread._sum.unread || 0,
          templates,
          campaigns,
          active_bots: bots,
          team_members: team,
          inbound_today: inboundToday,
          outbound_today: outboundToday,
        },
        recent_conversations: withIds(recent.map((row) => {
          const { messages, ...rest } = row;
          return { ...rest, last_message: messages[0] || null };
        })),
      },
    });
  } catch (err) { next(err); }
});

// ── Account (connection) ────────────────────────────────────────────────────

/** The single read the wizard needs: the stored row, its stage and the URL. */
router.get('/connection', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    res.json({
      success: true,
      data: {
        account: accountView(account),
        stage: wa.stageOf(account),
        callback_url: publicWebhookUrl(),
      },
    });
  } catch (err) { next(err); }
});

router.get('/account', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: accountView(await wa.getAccount()), webhook_url: publicWebhookUrl() });
  } catch (err) { next(err); }
});

/**
 * The connection step: prove every field against Meta, then store. Nothing is
 * written unless all eight checks pass, so the screen can never show a number
 * as connected while Meta is still refusing the token — which is how the old
 * "save credentials, then verify" pair ended up persisting values that never
 * delivered a message.
 */
router.post('/account/connect', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    const verdict = await wa.connectAccount(account, req.body || {});

    if (!verdict.ok) {
      // A failed verdict is information, not an exception: the screen lists the
      // checks so the operator can see which field Meta refused.
      return res.status(400).json({
        success: false,
        code: 'CHECKS_FAILED',
        message: verdict.summary,
        checks: verdict.checks,
      });
    }

    res.json({
      success: true,
      message: verdict.summary,
      data: {
        ok: true,
        summary: verdict.summary,
        checks: verdict.checks,
        account: accountView(verdict.account),
      },
    });
  } catch (err) {
    if (err instanceof wa.WhatsappError) {
      return res.status(err.code === 'INVALID_INPUT' ? 400 : 502).json({
        success: false,
        code: err.code,
        message: err.message,
        errors: err.errors,
        checks: err.checks,
      });
    }
    next(err);
  }
});

/**
 * Everything except the credentials. The access token and the verify token are
 * issued by Meta and only meaningful once Graph has accepted them, so they move
 * through POST /account/connect alone.
 */
router.put('/account', ...admin, async (req, res, next) => {
  try {
    const { phone_number_id, waba_id, business_name, meta_app_id, app_secret, graph_version } = req.body;

    const refused = ['access_token', 'verify_token'].filter((field) => String(req.body[field] ?? '').trim());
    if (refused.length) {
      return res.status(400).json({
        success: false,
        code: 'USE_CONNECT',
        message: 'Access and verify tokens are proven against Meta by Connect, so they cannot be saved here.',
        fields: refused,
      });
    }

    const account = await wa.getAccount();
    const data = {};
    if (phone_number_id !== undefined) data.phone_number_id = String(phone_number_id).trim() || null;
    if (waba_id !== undefined) data.waba_id = String(waba_id).trim() || null;
    if (business_name !== undefined) data.business_name = String(business_name).trim();

    if (meta_app_id !== undefined) {
      const value = String(meta_app_id).trim();
      if (value && !/^\d{6,25}$/.test(value)) {
        return res.status(400).json({ success: false, message: 'The Meta App ID is the numeric id shown above the App Secret' });
      }
      data.meta_app_id = value || null;
    }

    if (graph_version !== undefined) {
      const value = String(graph_version).trim();
      if (value && !/^v\d{1,2}\.\d$/.test(value)) {
        return res.status(400).json({ success: false, message: 'The Graph version looks like v23.0' });
      }
      if (value) data.graph_version = value;
    }

    // A blank secret means "keep the stored one" — the UI never renders it.
    // The format check is wider than Meta's current 32 hex characters on
    // purpose: a differently shaped secret must be tried before it is refused.
    if (app_secret !== undefined && String(app_secret).trim()) {
      const plain = String(app_secret).trim();
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(plain)) {
        return res.status(400).json({ success: false, message: 'A Meta App Secret is 16–128 letters, digits, dashes or underscores' });
      }
      try {
        data.app_secret_cipher = wa.sealSecret(plain);
      } catch (err) {
        return res.status(503).json({
          success: false,
          message: 'WHATSAPP_ENCRYPTION_KEY is not set on this server, so the app secret cannot be stored',
          code: 'ENCRYPTION_KEY_MISSING',
        });
      }
    }

    // Facts read from Meta belong to the number they were read from, so a new
    // number id retires them rather than letting the card show the old one.
    if (data.phone_number_id !== undefined && data.phone_number_id !== account.phone_number_id) {
      Object.assign(data, {
        display_phone_number: null,
        verified_name: null,
        quality_rating: null,
        verified_at: null,
        last_check_at: null,
        failure_reason: null,
      });
    }

    // This route never invents or clears a connection: status only moves through
    // Connect, Disconnect and the live re-check, and the wizard's stage is
    // derived from the row. Emptying the number is the one retirement here.
    const nextPhone = data.phone_number_id !== undefined ? data.phone_number_id : account.phone_number_id;
    if (!nextPhone) data.status = 'disconnected';

    const updated = await prisma.whatsAppAccount.update({ where: { id: account.id }, data });
    res.json({ success: true, data: accountView(updated) });
  } catch (err) { next(err); }
});

/**
 * Re-asks Graph about the stored credentials. Delegates to the service so the
 * verdict, the TTL and the error sentence all land in one place.
 */
router.post('/account/verify', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    const verdict = await wa.status(account, { force: true });
    const fresh = await wa.getAccount();

    if (verdict.state === 'error') {
      return res.status(502).json({
        success: false,
        code: 'META_REJECTED',
        message: verdict.reason || 'Meta no longer accepts these credentials',
        data: { ...verdict, stage: wa.stageOf(fresh), account: accountView(fresh) },
      });
    }

    res.json({ success: true, data: { ...verdict, stage: wa.stageOf(fresh), account: accountView(fresh) } });
  } catch (err) { next(err); }
});

router.post('/account/disconnect', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    const { account: updated, unsubscribed, unsubscribeNote } = await wa.resetAccount(account);

    res.json({
      success: true,
      message: unsubscribed
        ? 'Disconnected. The app was unsubscribed at Meta and every credential was erased.'
        : 'Disconnected and every credential was erased. Meta did not confirm the unsubscribe, so remove the app in Meta if the old number still delivers.',
      data: { account: accountView(updated), unsubscribed, unsubscribe_note: unsubscribeNote },
    });
  } catch (err) { next(err); }
});

/**
 * Issues a new verify token. The old one stops matching immediately, so the
 * handshake proof is cleared too — the screen goes back to "paste this into
 * Meta" rather than claiming a connection it cannot prove.
 */
router.post('/verify-token/rotate', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    const { verifyToken, row } = await wa.rotateVerifyToken(account);
    res.json({
      success: true,
      data: { rotated: true, verify_token: verifyToken, account: accountView(row) },
    });
  } catch (err) { next(err); }
});

/** Re-runs `subscribed_apps` without touching the credentials. */
router.post('/account/subscribe', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    await wa.subscribeAccount(account);
    res.json({
      success: true,
      message: 'This app is subscribed to the WhatsApp account, so deliveries will arrive',
    });
  } catch (err) {
    if (err instanceof wa.WhatsappError) {
      return res.status(502).json({ success: false, message: err.message, code: err.code });
    }
    next(err);
  }
});

/** Cached liveness — what the sidebar chip and the live card read. */
router.get('/status', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    const verdict = await wa.status(account);
    res.json({ success: true, data: { ...verdict, stage: wa.stageOf(account) } });
  } catch (err) { next(err); }
});

/** The same re-check, forced past the cache. */
router.post('/check', ...admin, async (req, res, next) => {
  try {
    const account = await wa.getAccount();
    const verdict = await wa.status(account, { force: true });
    const fresh = await wa.getAccount();
    res.json({ success: true, data: { ...verdict, stage: wa.stageOf(fresh), account: accountView(fresh) } });
  } catch (err) { next(err); }
});

/**
 * Repeats Meta's own handshake against the public callback URL.
 *
 * Meta answers a failed validation with one opaque sentence, which cannot say
 * whether the URL is unreachable, the token drifted, or the path is wrong. This
 * asks the same question from inside the server and reports the status code and
 * whether the challenge came back — the three failures become distinguishable.
 */
router.post('/check/webhook', ...admin, async (req, res, next) => {
  try {
    const url = publicWebhookUrl();
    if (!url) {
      return res.status(409).json({
        success: false,
        code: 'URL_NOT_SET',
        message: 'WHATSAPP_WEBHOOK_PUBLIC_URL is not set on this server, so Meta has no address to call.',
      });
    }

    const account = await wa.getAccount();
    // Exactly the order the GET handler uses, so the probe cannot pass while
    // Meta's real handshake would fail.
    const token = wa.verifyTokenOf(account)
      || process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
      || process.env.WHATSAPP_VERIFY_TOKEN
      || '';

    if (!token) {
      return res.status(409).json({
        success: false,
        code: 'NO_TOKEN',
        message: 'No verify token exists yet — issue one, then paste it into Meta.',
      });
    }

    const challenge = `probe-${crypto.randomBytes(6).toString('hex')}`;
    const target = `${url}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(token)}&hub.challenge=${challenge}`;

    let answer;
    try {
      answer = await fetch(target, { method: 'GET', signal: AbortSignal.timeout(12000) });
    } catch (err) {
      return res.status(502).json({
        success: false,
        code: 'UNREACHABLE',
        message: `The callback URL could not be reached from this server (${err.message}). Meta will fail the same way — check the domain and that the deployment is up.`,
        data: { url },
      });
    }

    const echoed = (await answer.text().catch(() => '')).trim() === challenge;
    const ok = answer.status === 200 && echoed;

    res.json({
      success: true,
      data: {
        ok,
        status: answer.status,
        echoed,
        url,
        message: ok
          ? 'The callback URL echoes the challenge with this verify token, so Meta will validate this pair.'
          : answer.status === 403
            ? 'The URL answered 403: the token Meta was given is not the one this server accepts. Copy the verify token from this screen into Meta.'
            : `The URL answered ${answer.status} without echoing the challenge, so Meta cannot validate it.`,
      },
    });
  } catch (err) { next(err); }
});

// ── Business profile ────────────────────────────────────────────────────────

router.get('/profile', ...admin, async (req, res, next) => {
  try { res.json({ success: true, data: withId(await ensureProfile()) }); } catch (err) { next(err); }
});

router.put('/profile', ...admin, async (req, res, next) => {
  try {
    await ensureProfile();
    const { display_name, about, address, hours, website } = req.body;
    const data = {};
    if (display_name !== undefined) data.display_name = String(display_name).slice(0, 120);
    if (about !== undefined) data.about = String(about).slice(0, 500);
    if (address !== undefined) data.address = String(address).slice(0, 300);
    if (hours !== undefined) data.hours = String(hours).slice(0, 300);
    if (website !== undefined) data.website = String(website).slice(0, 300);

    const saved = await prisma.whatsAppProfile.update({ where: { id: 'profile' }, data });

    // Pushing to Meta is best-effort: the row is the source of truth here and a
    // missing connection must not lose what the operator just typed.
    let synced = false;
    let syncError = null;
    const account = await wa.getAccount();
    if (wa.canSend(account)) {
      try {
        await wa.pushProfile(account, saved);
        synced = true;
      } catch (err) {
        syncError = err.message;
      }
    }

    res.json({ success: true, data: { ...withId(saved), synced, sync_error: syncError } });
  } catch (err) { next(err); }
});

// ── Assistant settings ──────────────────────────────────────────────────────

router.get('/settings', ...admin, async (req, res, next) => {
  try {
    const settings = await ensureSettings();
    res.json({ success: true, data: { ...withId(settings), ai_configured: wa.aiConfigured(), provider: wa.aiVendor()?.name || null } });
  } catch (err) { next(err); }
});

router.put('/settings', ...admin, async (req, res, next) => {
  try {
    await ensureSettings();
    const { ai_enabled, auto_reply, business_hours_only, ai_tone, knowledge } = req.body;
    const data = {};
    if (ai_enabled !== undefined) data.ai_enabled = Boolean(ai_enabled);
    if (auto_reply !== undefined) data.auto_reply = Boolean(auto_reply);
    if (business_hours_only !== undefined) data.business_hours_only = Boolean(business_hours_only);
    if (ai_tone !== undefined) data.ai_tone = String(ai_tone).slice(0, 40);
    // No greeting: the column survives for rows written before it was retired,
    // but nothing reads it and nothing can write it any more.
    if (knowledge !== undefined) data.knowledge = String(knowledge).slice(0, 8000);

    const saved = await prisma.whatsAppSettings.update({ where: { id: 'settings' }, data });
    res.json({ success: true, data: { ...withId(saved), ai_configured: wa.aiConfigured() } });
  } catch (err) { next(err); }
});

/** The AI screen needs its own read: switches plus what the model will be told. */
router.get('/ai', ...admin, async (req, res, next) => {
  try {
    const [settings, account, aiMessages, assistant] = await Promise.all([
      ensureSettings(),
      wa.getAccount(),
      prisma.whatsAppMessage.count({ where: { message_type: 'ai', direction: 'out' } }),
      aiAgent.state(),
    ]);
    res.json({
      success: true,
      data: {
        // The legacy block still answers when the assistant has no material,
        // so it keeps being reported until the owner retires it by hand.
        settings: withId(settings),
        configured: wa.aiConfigured(),
        provider: wa.aiVendor()?.name || null,
        business_name: account.business_name || '',
        business_number: account.display_phone_number || '',
        ai_messages_sent: aiMessages,
        knowledge_chars: (settings.knowledge || '').length,
        available: assistant.available,
        assistant: withId(assistant.assistant),
        sources: withIds(assistant.sources),
        usage: assistant.usage,
      },
    });
  } catch (err) { next(err); }
});

/** Asks the assistant without sending — this is the screen's "try it" button. */
router.post('/ai/test', ...admin, async (req, res, next) => {
  try {
    const question = String(req.body?.question || '').trim();
    if (!question) return res.status(400).json({ success: false, message: 'Ask a question first' });

    const settings = await ensureSettings();
    const answer = await wa.aiReply({
      question,
      settings,
      businessName: RESTAURANT_NAME,
      userKey: `staff:${req.user?._id || req.user?.id || 'dashboard'}`,
      sessionKey: 'ai-test',
    });
    res.json({
      success: true,
      data: {
        reply: answer.text,
        provider: answer.provider,
        configured: answer.configured,
        degraded: !answer.ok,
        detail: answer.detail || null,
      },
    });
  } catch (err) { next(err); }
});

// ── The assistant's material, reply mode and activity ───────────────────────
//
// `GET /ai` above is the screen's one read; these are its edits. Every write
// answers with the state the screen should now show, so a save never leaves a
// stale panel behind. Ordering is safe: no `/ai/:id` route exists.

// The assistant's own upload limit. It is separate from the inbox's 16 MB
// because its copy promises 25 MB, and a limit a screen states must be true.
const assistantUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

const sourceSingle = (req, res, next) => assistantUpload.single('file')(req, res, (err) => {
  if (!err) return next();
  const message = err.code === 'LIMIT_FILE_SIZE'
    ? 'Files are limited to 25 MB'
    : String(err.message || 'That file could not be read');
  return res.status(400).json({ success: false, message });
});

/** A refusal from the assistant carries its own status and code. */
const assistantFailure = (res, err) => {
  if (!(err instanceof aiAgent.AssistantError)) return false;
  res.status(err.status).json({
    success: false,
    message: err.message,
    ...(err.code ? { code: err.code } : {}),
  });
  return true;
};

const sendAssistantState = async (res, message) => {
  const next = await aiAgent.state();
  res.json({ success: true, data: withId(next), message });
};

router.put('/ai/assistant', ...admin, async (req, res, next) => {
  try {
    await aiAgent.save(req.body || {});
    await sendAssistantState(res, 'Assistant saved');
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

router.post('/ai/assistant/activate', ...admin, async (req, res, next) => {
  try {
    await aiAgent.setActive(true);
    // The reply path reads one workspace switch (`ai_enabled`) before it asks the
    // assistant anything. That switch had no screen of its own, so a trained and
    // activated assistant could still be silenced by a flag nobody could see or
    // set; Activate now writes both, which leaves exactly one control that means
    // "the assistant answers".
    await ensureSettings();
    await prisma.whatsAppSettings.update({ where: { id: 'settings' }, data: { ai_enabled: true } });
    await sendAssistantState(res, 'Assistant is answering');
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

router.post('/ai/assistant/deactivate', ...admin, async (req, res, next) => {
  try {
    await aiAgent.setActive(false);
    // Paused means paused: the same flag the reply path reads is cleared, so no
    // customer is answered by material the owner has switched off.
    await ensureSettings();
    await prisma.whatsAppSettings.update({ where: { id: 'settings' }, data: { ai_enabled: false } });
    await sendAssistantState(res, 'Assistant paused');
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

/** Who gets an automatic reply. The server stores digits, and answers with them. */
router.put('/ai/reply-mode', ...admin, async (req, res, next) => {
  try {
    await aiAgent.replyMode({ mode: req.body?.mode, numbers: req.body?.numbers });
    await sendAssistantState(res, 'Reply mode saved');
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

/** A note the owner typed. `text` is the material; `title` is its label. */
router.post('/ai/sources/text', ...admin, async (req, res, next) => {
  try {
    const source = await aiAgent.addNote({ title: req.body?.title, text: req.body?.text });
    res.status(201).json({ success: true, data: withId(source), message: 'Note added and indexed' });
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

router.post('/ai/sources/file', ...admin, sourceSingle, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Choose a file to upload' });

    const source = await aiAgent.addFile({
      buffer: req.file.buffer,
      mime: req.file.mimetype,
      filename: req.file.originalname,
    });

    res.status(201).json({ success: true, data: withId(source), message: 'File uploaded and indexed' });
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

/** A new version of one file; the older copy answers until this one is READY. */
router.put('/ai/sources/:id/file', ...admin, sourceSingle, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Choose a file to upload' });

    const source = await aiAgent.replaceFile(req.params.id, {
      buffer: req.file.buffer,
      mime: req.file.mimetype,
      filename: req.file.originalname,
    });

    res.json({ success: true, data: withId(source), message: 'New version uploaded' });
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

router.delete('/ai/sources/:id', ...admin, async (req, res, next) => {
  try {
    await aiAgent.remove(req.params.id);
    await sendAssistantState(res, 'Source removed');
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

router.post('/ai/sources/:id/retry', ...admin, async (req, res, next) => {
  try {
    const source = await aiAgent.retry(req.params.id);
    res.json({ success: true, data: withId(source), message: 'Queued again' });
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

/** A short-lived link to the original file; the bytes are never made public. */
router.get('/ai/sources/:id/download', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await aiAgent.downloadUrl(req.params.id) });
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

/** The playground: an answer with citations, sent nowhere. */
router.post('/ai/ask', ...admin, async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: await aiAgent.ask({
        question: req.body?.question,
        actor: req.user?._id || req.user?.id || 'dashboard',
      }),
    });
  } catch (err) {
    if (assistantFailure(res, err)) return;
    next(err);
  }
});

/** Usage and estimated cost for the assistant's model calls (no prompts or PII). */
router.get('/ai/usage', ...admin, async (req, res) => {
  res.json({ success: true, data: aiAgent.aiUsageReport() });
});

/** The activity table: newest first, a page at a time. */
router.get('/ai/runs', ...admin, async (req, res, next) => {
  try {
    const page = await aiAgent.runs({
      kind: req.query.kind,
      status: req.query.status,
      limit: req.query.limit,
      cursor: req.query.cursor,
    });
    res.json({ success: true, data: page });
  } catch (err) { next(err); }
});

// ── Templates ───────────────────────────────────────────────────────────────
//
// Meta is the source of truth. Every read starts from the local cache and
// refreshes it at most once a minute; every write goes to Meta first and only
// then over the cache, so this table can never drift ahead of what can send.

/**
 * A refusal from the library carries the status the failure implies, the code
 * the screen switches on, and — for a refused draft — every field to fix.
 */
const templateFailure = (res, err) => {
  if (!(err instanceof templateLibrary.TemplateError)) return false;

  const body = { success: false, code: err.code, message: err.message };
  if (Array.isArray(err.problems) && err.problems.length) body.errors = err.problems;

  res.status(err.status).json(body);
  return true;
};

/** `?days=` is a number or absent; anything else is treated as absent. */
const daysOf = (query) => {
  if (query.days === undefined) return undefined;
  const parsed = Number(query.days);
  return Number.isFinite(parsed) ? parsed : undefined;
};

// A template sample travels through multipart like an inbox attachment, but
// Meta's 5 MB ceiling is enforced here as well as in the inspector.
const templateUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: templateMedia.MAX_IMAGE_BYTES, files: 1 },
});
const templateImage = (req, res, next) => templateUpload.single('file')(req, res, (err) => {
  if (!err) return next();
  const message = err.code === 'LIMIT_FILE_SIZE'
    ? `Images are limited to ${templateMedia.MAX_IMAGE_BYTES / (1024 * 1024)} MB.`
    : String(err.message || 'That image could not be read');
  return res.status(400).json({ success: false, code: 'TEMPLATE_MEDIA_INVALID', message });
});

/**
 * The catalogue. Meta is asked when the cache is older than a minute, or
 * always when `?refresh=1` (the Refresh button). A Meta failure still answers
 * 200: the rows are real, and `stale` with `warning` says the list may be
 * behind.
 */
router.get('/templates', ...admin, async (req, res, next) => {
  try {
    const refresh = ['1', 'true'].includes(String(req.query.refresh || ''));
    res.json({ success: true, data: await templateLibrary.list({ refresh }) });
  } catch (err) { next(err); }
});

/**
 * A sample image for an IMAGE header. Stored in the private bucket; the answer
 * names the path the create call will use plus a signed URL the builder paints
 * immediately.
 */
router.post('/templates/media', ...admin, templateImage, async (req, res, next) => {
  try {
    if (!req.file) {
      // Without this the service would inspect an empty buffer and blame the
      // file type, which is not what went wrong.
      return res.status(400).json({ success: false, message: 'Choose an image to upload.' });
    }

    res.status(201).json({ success: true, data: await templateLibrary.uploadMedia(req.file, req.body?.name) });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/**
 * Submits a draft to Meta and stores the verdict. 400 lists every field to
 * fix; a refusal from Meta carries Meta's own sentence.
 */
router.post('/templates', ...admin, async (req, res, next) => {
  try {
    res.status(201).json({ success: true, data: await templateLibrary.create(req.body || {}) });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/**
 * Delivered count and spend for every template, for the catalogue list.
 * Declared before `/:id` so the path is not read as a template id. A Meta
 * refusal answers 200 with null figures and the reason; the list itself does
 * not depend on it.
 */
router.get('/templates/performance', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await templateLibrary.performance(daysOf(req.query)) });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/**
 * Switches Meta's per-template insights on for the WABA. One-way, which is why
 * the screen asks before calling it; re-asking answers the stored stamp.
 */
router.post('/templates/insights', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await templateLibrary.enableInsights() });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/** A short-lived signed URL for the stored sample. */
router.get('/templates/:id/media', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await templateLibrary.mediaUrl(req.params.id) });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/**
 * Spend, performance and the daily series for one template. A Meta failure
 * answers 200 with the local half intact and `unavailable` naming what is
 * missing.
 */
router.get('/templates/:id/analytics', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await templateLibrary.analytics(req.params.id, daysOf(req.query)) });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/** One row — the detail screen's header. */
router.get('/templates/:id', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await templateLibrary.find(req.params.id) });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/**
 * Edits a template at Meta and writes the new content over the cache. A review
 * state or one of Meta's fixed fields blocks the change with the reason; a
 * refused content answers with Meta's own sentence.
 */
router.patch('/templates/:id', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await templateLibrary.update(req.params.id, req.body || {}) });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

/**
 * Deletes this language at Meta and hides the row here. A disabled template is
 * refused with the reason; already deleted is the end state the caller asked
 * for, so it answers the same as a fresh delete.
 */
router.delete('/templates/:id', ...admin, async (req, res, next) => {
  try {
    const removed = await templateLibrary.remove(req.params.id);
    res.json({ success: true, data: removed, message: 'Template deleted' });
  } catch (err) {
    if (templateFailure(res, err)) return;
    next(err);
  }
});

// ── Campaigns ───────────────────────────────────────────────────────────────
//
// The AOTMS campaign module: one approved template, one audience — a list of
// numbers typed or imported here, or the contacts carrying tags — the values
// each token takes, and a runner that survives a restart.
//
// `services/whatsappCampaigns` owns the rules; these handlers only move the
// refusal it raises onto the response envelope, so a 409 that reads well on
// screen is the same sentence whatever route produced it.

const campaignFailure = (res, err) => {
  if (!(err instanceof campaignService.CampaignError)) return false;

  res.status(err.status).json({
    success: false,
    code: err.code,
    message: err.message,
    ...(err.problems ? { problems: err.problems } : {}),
  });

  return true;
};

/** Approved templates, contact tags, and whether the number can send. */
router.get('/campaigns/options', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.options() });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/** The live matched count behind a set of tags, so the form can say ``N``. */
router.get('/campaigns/audience', ...admin, async (req, res, next) => {
  try {
    const tags = String(req.query.tags || '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    res.json({ success: true, data: await campaignService.audience(tags) });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

router.get('/campaigns', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.list({ status: req.query.status }) });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

router.post('/campaigns', ...admin, async (req, res, next) => {
  try {
    const created = await campaignService.create(req.body);
    res.status(201).json({ success: true, data: created, message: 'Campaign created' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

router.get('/campaigns/:id', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.detail(req.params.id, req.query.cursor) });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

router.patch('/campaigns/:id', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.update(req.params.id, req.body), message: 'Campaign saved' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

router.delete('/campaigns/:id', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.remove(req.params.id), message: 'Campaign deleted' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/**
 * Starts the campaign: the audience becomes rows, the runner drains them after
 * the response, and the screen watches the counters move. A scheduled campaign
 * started by hand sends now — the minute tick is only for the ones left alone.
 */
router.post('/campaigns/:id/start', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.start(req.params.id), message: 'Campaign started' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/** Holds a run without losing it: the queue stays, and resume picks it up. */
router.post('/campaigns/:id/pause', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.pause(req.params.id), message: 'Campaign paused' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

router.post('/campaigns/:id/resume', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.resume(req.params.id), message: 'Campaign resumed' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/** Stops a campaign for good: unsent rows become skipped, which is not failed. */
router.post('/campaigns/:id/cancel', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await campaignService.cancel(req.params.id), message: 'Campaign cancelled' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/** One real send to one number; it is not a recipient and is not counted. */
router.post('/campaigns/:id/test', ...admin, async (req, res, next) => {
  try {
    const sent = await campaignService.test(req.params.id, req.body?.to);
    res.json({ success: true, data: sent, message: 'Test message sent' });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/** Who received what, in the shape a spreadsheet opens. */
router.get('/campaigns/:id/recipients.csv', ...admin, async (req, res, next) => {
  try {
    const csv = await campaignService.recipientsCsv(req.params.id);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="recipients-${req.params.id}.csv"`);
    res.send(csv);
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/** Add numbers to a draft's list, by hand or from a spreadsheet. */
router.post('/campaigns/:id/recipients', ...admin, async (req, res, next) => {
  try {
    const rows = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
    const added = await campaignService.addRecipients(req.params.id, rows);

    res.json({
      success: true,
      data: added,
      message: `${added.recipients.added} number${added.recipients.added === 1 ? '' : 's'} added`,
    });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

/** A number added by mistake is removed as easily, until the send starts. */
router.delete('/campaigns/:id/recipients/:recipientId', ...admin, async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: await campaignService.removeRecipient(req.params.id, req.params.recipientId),
      message: 'Recipient removed',
    });
  } catch (err) {
    if (campaignFailure(res, err)) return;
    next(err);
  }
});

// ── Chat bots ───────────────────────────────────────────────────────────────
//
// `/bots/flow` is declared before `/bots/:id` on purpose: Express matches in
// declaration order, so the id route would otherwise receive "flow" as an id.

/** Turns a refused save into its own status instead of a generic 500. */
const flowFailure = (res, err) => {
  if (!(err instanceof botFlowService.BotFlowError)) return false;
  res.status(err.status).json({ success: false, message: err.message });
  return true;
};

router.get('/bots/flow', ...admin, async (req, res, next) => {
  try {
    // Deliberately not passed through `withId`: the flow is one JSON document,
    // and an `_id` added to every card, button and rule would be written back
    // into it on the next save.
    res.json({ success: true, data: await botFlowService.read() });
  } catch (err) { next(err); }
});

router.put('/bots/flow', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await botFlowService.save(req.body), message: 'Bot saved' });
  } catch (err) {
    if (flowFailure(res, err)) return;
    next(err);
  }
});

/** What a card may attach: the shapes Meta delivers and Storage may hold. */
const BOT_MEDIA_MIME = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/avif',
  'application/pdf', 'video/mp4', 'video/3gpp',
]);

router.post('/bots/flow/media', ...admin, singleFile, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Choose a file to upload' });
    if (!BOT_MEDIA_MIME.has(String(req.file.mimetype || '').toLowerCase())) {
      return res.status(400).json({ success: false, message: 'Pictures, PDFs and videos only' });
    }

    res.status(201).json({
      success: true,
      data: await botFlowService.uploadMedia({
        buffer: req.file.buffer,
        mime: req.file.mimetype,
        filename: req.file.originalname,
      }),
    });
  } catch (err) {
    if (flowFailure(res, err)) return;
    next(err);
  }
});

router.get('/bots/flow/media', ...admin, async (req, res, next) => {
  try {
    res.json({ success: true, data: await botFlowService.listMedia() });
  } catch (err) { next(err); }
});

/** The path is a query parameter because a key contains slashes. */
router.delete('/bots/flow/media', ...admin, async (req, res, next) => {
  try {
    await botFlowService.removeMedia(req.query.path);
    res.json({ success: true, message: 'File deleted' });
  } catch (err) {
    if (flowFailure(res, err)) return;
    next(err);
  }
});

// The keyword bots the module shipped with. Nothing new is authored here — the
// builder turns these rows into the first draft of a card flow — but the rows
// keep answering until that draft is saved, so the screens and the old API stay.

router.get('/bots', ...admin, async (req, res, next) => {
  try {
    const rows = await prisma.whatsAppBot.findMany({ orderBy: { created_at: 'desc' } });
    res.json({ success: true, data: withIds(rows) });
  } catch (err) { next(err); }
});

const botData = (body) => {
  const data = {};
  if (body.name !== undefined) data.name = String(body.name).trim();
  if (body.keyword !== undefined) data.keyword = String(body.keyword).trim();
  if (body.trigger_type !== undefined) data.trigger_type = String(body.trigger_type);
  if (body.reply !== undefined) data.reply = String(body.reply);
  if (body.enabled !== undefined) data.enabled = Boolean(body.enabled);
  return data;
};

router.post('/bots', ...admin, async (req, res, next) => {
  try {
    const data = botData(req.body);
    if (!data.name) return res.status(400).json({ success: false, message: 'Bot name is required' });
    if (!data.reply) return res.status(400).json({ success: false, message: 'Bot reply is required' });
    const created = await prisma.whatsAppBot.create({ data });
    res.status(201).json({ success: true, data: withId(created) });
  } catch (err) { next(err); }
});

router.put('/bots/:id', ...admin, async (req, res, next) => {
  try {
    let updated;
    try {
      updated = await prisma.whatsAppBot.update({ where: { id: req.params.id }, data: botData(req.body) });
    } catch (err) {
      if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Bot not found' });
      throw err;
    }
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

router.delete('/bots/:id', ...admin, async (req, res, next) => {
  try {
    await prisma.whatsAppBot.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Bot deleted' });
  } catch (err) { next(err); }
});

// ── Contacts ────────────────────────────────────────────────────────────────

/**
 * One lead as the screen reads it: the contact, its chat count, and the order
 * an order-booking left in its session — null when nobody has ordered yet.
 *
 * The order travels with the list rather than behind a second request per row:
 * the Leads table has 300 of these and an operator reading it wants the total
 * next to the number, not one click per lead.
 */
const shapeLead = ({ conversations, ...contact }) => {
  const note = conversations?.[0]?.messages?.[0] ?? null;
  const payload = note?.payload && typeof note.payload === 'object' && !Array.isArray(note.payload)
    ? note.payload
    : null;

  return {
    ...contact,
    order: note ? {
      items: Array.isArray(payload?.items) ? payload.items : [],
      total: typeof payload?.total === 'number' ? payload.total : null,
      order_type: payload?.order_type ?? null,
      table_number: payload?.table_number ?? null,
      note: note.body,
      placed_at: note.created_at,
      // What the booking did about the customer's own copy: sent, or skipped
      // with a reason. Absent on orders recorded before this was stamped.
      delivery: payload?.delivery && typeof payload.delivery === 'object' && !Array.isArray(payload.delivery)
        ? payload.delivery
        : null,
    } : null,
  };
};

router.get('/contacts', ...admin, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const rows = await prisma.whatsAppContact.findMany({
      where: search
        ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { phone: { contains: search } }] }
        : {},
      orderBy: { created_at: 'desc' },
      take: 300,
      include: {
        _count: { select: { conversations: true } },
        // The newest note the booking route wrote. Filtered by its payload
        // stamp, because a note an operator typed is not an order.
        conversations: {
          orderBy: { last_message_at: 'desc' },
          take: 1,
          select: {
            messages: {
              where: {
                message_type: 'note',
                payload: { path: ['source'], equals: 'order-booking' },
              },
              orderBy: { created_at: 'desc' },
              take: 1,
              select: { body: true, payload: true, created_at: true },
            },
          },
        },
      },
    });
    res.json({ success: true, data: withIds(rows.map(shapeLead)) });
  } catch (err) { next(err); }
});

/**
 * The spreadsheet upload: numbers in, the report out. A new number becomes a
 * lead; a number already here only has its blank columns filled, because the
 * name on the contact came from the customer's own profile and outranks a
 * column in a sheet.
 */
router.post('/contacts/import', ...admin, async (req, res, next) => {
  try {
    const rows = Array.isArray(req.body?.contacts) ? req.body.contacts : [];

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'The sheet had no rows to import' });
    }

    const report = await leadService.importContacts(rows);

    res.json({
      success: true,
      data: report,
      message: `${report.added} lead${report.added === 1 ? '' : 's'} added`,
    });
  } catch (err) { next(err); }
});

router.post('/contacts', ...admin, async (req, res, next) => {
  try {
    const phone = wa.normalizePhone(req.body?.phone);
    if (!phone) return res.status(400).json({ success: false, message: 'A phone number is required' });
    try {
      const created = await prisma.whatsAppContact.create({
        data: {
          phone,
          name: String(req.body?.name || '').trim(),
          email: req.body?.email ? String(req.body.email).trim() : null,
          tags: Array.isArray(req.body?.tags) ? req.body.tags.map(String) : [],
          notes: String(req.body?.notes || ''),
        },
      });
      res.status(201).json({ success: true, data: withId(created) });
    } catch (err) {
      if (isDuplicate(err)) return res.status(409).json({ success: false, message: 'That phone number is already saved' });
      throw err;
    }
  } catch (err) { next(err); }
});

router.put('/contacts/:id', ...admin, async (req, res, next) => {
  try {
    const data = {};
    if (req.body?.phone !== undefined) data.phone = wa.normalizePhone(req.body.phone);
    if (req.body?.name !== undefined) data.name = String(req.body.name).trim();
    if (req.body?.email !== undefined) data.email = req.body.email ? String(req.body.email).trim() : null;
    if (req.body?.tags !== undefined) data.tags = Array.isArray(req.body.tags) ? req.body.tags.map(String) : [];
    if (req.body?.notes !== undefined) data.notes = String(req.body.notes);

    let updated;
    try {
      updated = await prisma.whatsAppContact.update({ where: { id: req.params.id }, data });
    } catch (err) {
      if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Contact not found' });
      if (isDuplicate(err)) return res.status(409).json({ success: false, message: 'That phone number is already saved' });
      throw err;
    }
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

router.delete('/contacts/:id', ...admin, async (req, res, next) => {
  try {
    await prisma.whatsAppContact.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Contact deleted' });
  } catch (err) { next(err); }
});

// ── Inbox ───────────────────────────────────────────────────────────────────

/**
 * Live change feed for the inbox.
 *
 * Server-sent events rather than a socket: the traffic is one-way and small, and
 * a stream that reconnects on its own is the whole requirement. What it carries
 * is a notification, never the message itself — the browser re-reads the page it
 * already knows how to draw, so the stream and the poll can never disagree
 * about what a thread contains.
 *
 * Declared before `/inbox/:id` so the literal path wins the match.
 */
router.get('/inbox/stream', async (req, res) => {
  let user = null;
  try {
    user = await resolveStreamUser(String(req.query.token || ''));
  } catch {
    user = null; // Expired or forged: the browser is told 401 and gives up.
  }
  if (!user) return res.status(401).json({ success: false, message: 'Not authorized' });
  if (!['owner', 'manager'].includes(user.role)) {
    return res.status(403).json({ success: false, message: `Role '${user.role}' is not authorized` });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    // Anything in front of this must not hold frames back waiting for a body to
    // finish: this body never finishes.
    'X-Accel-Buffering': 'no',
  });
  // How soon a dropped stream should come back.
  res.write('retry: 3000\n\n');

  const unsubscribe = inboxBus.subscribe(res);
  // Proxies close an idle stream at around a minute; a comment every 20 seconds
  // keeps it open without pretending anything happened.
  const beat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* the close handler cleans up */ }
  }, 20000);

  req.on('close', () => {
    clearInterval(beat);
    unsubscribe();
  });
});

router.get('/inbox', ...admin, async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim();
    const before = req.query.before ? new Date(String(req.query.before)) : null;
    const cursor = before && !Number.isNaN(before.getTime()) ? before : null;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 500);

    const rows = await prisma.whatsAppConversation.findMany({
      where: {
        ...(status ? { status } : {}),
        // The list is ordered by last_message_at, so that is what a cursor has
        // to be: everything older than the last row already on screen.
        ...(cursor ? { last_message_at: { lt: cursor } } : {}),
      },
      orderBy: { last_message_at: 'desc' },
      // One extra row is the cheapest way to know whether another page exists.
      take: limit + 1,
      // A note is ours and a reaction is an emoji on a message: neither may
      // stand in for what the thread last heard from the customer.
      include: {
        contact: true,
        messages: {
          where: { message_type: { notIn: ['note', 'reaction'] } },
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    res.json({
      success: true,
      data: withIds(page.map(({ messages, ...rest }) => ({ ...rest, last_message: messages[0] || null }))),
      has_more: hasMore,
      next_cursor: hasMore ? page[page.length - 1].last_message_at : null,
    });
  } catch (err) { next(err); }
});

/**
 * One attachment, opened in the thread.
 *
 * The bytes are fetched from Meta once and copied into this workspace's own
 * private bucket, because Meta's handle for them expires; every later read is
 * a signed URL that lives for minutes and works only for a signed-in operator.
 */
router.get('/inbox/messages/:id/media', ...admin, async (req, res, next) => {
  try {
    const message = await prisma.whatsAppMessage.findUnique({
      where: { id: req.params.id },
      select: {
        id: true, kind: true, media_id: true, media_path: true,
        media_mime: true, media_name: true, media_size: true,
      },
    });
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });
    if (!message.media_id && !message.media_path) {
      return res.status(404).json({ success: false, message: 'That message carries no attachment' });
    }
    if (!storageConfigured) {
      return res.status(503).json({
        success: false,
        message: 'Attachment storage is not configured on this server',
        code: 'STORAGE_MISSING',
      });
    }

    const describe = (url, extra = {}) => ({
      success: true,
      data: {
        url,
        kind: message.kind,
        mime: extra.mime || message.media_mime,
        name: extra.name || message.media_name,
        size: extra.size || message.media_size,
      },
    });

    // The copy made earlier, when there is one. This is the common path: only
    // the first look at a message ever talks to Meta.
    if (message.media_path) {
      const url = await signWhatsAppObject(message.media_path);
      if (url) return res.json(describe(url));
    }

    if (!message.media_id) {
      return res.status(410).json({ success: false, message: 'Meta no longer holds that file', code: 'MEDIA_GONE' });
    }

    const account = await wa.getAccount();
    if (!wa.canSend(account)) {
      return res.status(400).json({
        success: false,
        message: 'Connect the WhatsApp number to open attachments',
        code: 'NOT_CONNECTED',
      });
    }

    const file = await wa.fetchMedia(account, message.media_id);
    // Keyed by the message, so two customer files both called "invoice.pdf"
    // never overwrite each other.
    const path = await putWhatsAppObject(
      `${message.id}/${message.media_name || 'attachment'}`,
      file.buffer,
      file.mime,
    );
    if (!path) {
      return res.status(503).json({ success: false, message: 'The file could not be stored', code: 'STORAGE_MISSING' });
    }

    await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: { media_path: path, media_mime: file.mime || message.media_mime, media_size: file.size },
    });

    const url = await signWhatsAppObject(path);
    if (!url) {
      return res.status(503).json({ success: false, message: 'The file could not be opened', code: 'STORAGE_MISSING' });
    }
    return res.json(describe(url, { mime: file.mime, name: message.media_name, size: file.size }));
  } catch (err) { next(err); }
});

/**
 * One thread, newest page first, in reading order.
 *
 * `?before=<created_at>` walks back through history a page at a time, so a
 * conversation is never silently truncated. The same answer carries the
 * customer-service window, because the composer has to know whether text can
 * still leave before the operator writes any.
 */
router.get('/inbox/:id', ...admin, async (req, res, next) => {
  try {
    const before = req.query.before ? new Date(String(req.query.before)) : null;
    const cursor = before && !Number.isNaN(before.getTime()) ? before : null;
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 20), 200);

    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      include: {
        contact: true,
        messages: {
          // A reaction keeps a row so the window can see the customer's latest
          // touch, but the emoji belongs on the bubble it was left on rather
          // than on a line of its own.
          where: {
            message_type: { not: 'reaction' },
            ...(cursor ? { created_at: { lt: cursor } } : {}),
          },
          // Newest first for the cap, reading order put back below.
          orderBy: { created_at: 'desc' },
          take: limit + 1,
        },
      },
    });
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    const { messages, ...rest } = conversation;
    const hasMore = messages.length > limit;
    const page = messages.slice(0, limit).reverse();

    // The quotes a page refers to may sit outside it, so they are looked up in
    // one query and attached as a snippet; the window comes along the same way.
    const [quoted, lastInbound] = await Promise.all([
      prisma.whatsAppMessage.findMany({
        where: { id: { in: [...new Set(page.map((row) => row.quoted_id).filter(Boolean))] } },
        select: { id: true, body: true, direction: true, kind: true, message_type: true },
      }),
      prisma.whatsAppMessage.findFirst({
        where: { conversation_id: conversation.id, direction: 'in' },
        orderBy: { created_at: 'desc' },
        select: { created_at: true },
      }),
    ]);

    const quotedById = new Map(quoted.map((row) => [row.id, row]));
    const lastInboundAt = lastInbound?.created_at || null;
    const expiresAt = lastInboundAt ? new Date(new Date(lastInboundAt).getTime() + CUSTOMER_WINDOW_MS) : null;

    res.json({
      success: true,
      data: {
        ...withId(rest),
        messages: withId(page.map((row) => ({
          ...row,
          quoted: row.quoted_id ? quotedById.get(row.quoted_id) || null : null,
        }))),
        has_more: hasMore,
        window: {
          open: Boolean(expiresAt) && expiresAt.getTime() > Date.now(),
          last_inbound_at: lastInboundAt,
          expires_at: expiresAt,
        },
      },
    });
  } catch (err) { next(err); }
});

/**
 * Opening a thread is reading it. The badge is ours; the blue ticks the
 * customer sees are Meta's, and they only move when this route posts the
 * receipt — so both happen here, and a refusal never blocks the badge.
 */
router.post('/inbox/:id/read', ...admin, async (req, res, next) => {
  try {
    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      include: { messages: { where: { direction: 'in' }, orderBy: { created_at: 'desc' }, take: 1 } },
    });
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    await prisma.whatsAppConversation.updateMany({ where: { id: conversation.id }, data: { unread: 0 } });

    let receipt = false;
    const newest = conversation.messages[0];
    if (newest?.meta_id) {
      try {
        const account = await wa.getAccount();
        if (wa.canSend(account)) receipt = await wa.markReadOnMeta(account, newest.meta_id);
      } catch (err) {
        console.error('[WhatsApp] Read receipt failed:', err.message);
      }
    }

    res.json({ success: true, data: { receipt } });
  } catch (err) { next(err); }
});

/**
 * The bubble the customer sees while an operator writes. Meta needs a read
 * receipt first and drops the bubble after about 25 seconds, so the client
 * re-announces on its own while the draft is still being written.
 */
router.post('/inbox/:id/typing', ...admin, async (req, res, next) => {
  try {
    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      include: { contact: true },
    });
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    const account = await wa.getAccount();
    if (!wa.canSend(account)) {
      return res.status(400).json({ success: false, message: 'Connect the WhatsApp number first', code: 'NOT_CONNECTED' });
    }

    // A closed window cannot carry a bubble either; Meta would answer 470.
    const last = conversation.last_message_at ? new Date(conversation.last_message_at).getTime() : 0;
    if (!last || Date.now() - last > 24 * 60 * 60 * 1000) {
      return res.json({ success: true, data: { typing: false, reason: 'WINDOW_CLOSED' } });
    }

    await wa.sendTyping(account, conversation.contact.phone);
    res.json({ success: true, data: { typing: true } });
  } catch (err) { next(err); }
});

router.patch('/inbox/:id', ...admin, async (req, res, next) => {
  try {
    const data = {};
    if (req.body?.status !== undefined) data.status = ['open', 'closed'].includes(req.body.status) ? req.body.status : 'open';
    if (req.body?.unread !== undefined) data.unread = Math.max(0, Number(req.body.unread) || 0);

    // Handing a thread to someone is a write of its own; an empty value puts it
    // back in the shared queue, which is a real choice and not a mistake.
    if (req.body?.assigned_to !== undefined) {
      const next = req.body.assigned_to ? String(req.body.assigned_to) : null;
      if (next) {
        const person = await prisma.user.findUnique({ where: { id: next }, select: { id: true } });
        if (!person) return res.status(400).json({ success: false, message: 'That staff member no longer exists' });
      }
      data.assigned_to = next;
    }

    // The previous owner is read first: it decides whether this is a real
    // handover, and whether the person receiving it is the one typing.
    const previous = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      select: { assigned_to: true, contact: { select: { name: true, phone: true } } },
    });

    const updated = await prisma.whatsAppConversation.update({ where: { id: req.params.id }, data });
    // Assigned, closed or reopened: a second operator watching this list has to
    // see it without reloading.
    announce(updated.id);

    // A handover nobody is told about is a thread that sits unanswered, so the
    // new owner gets one notification — never for taking it themselves.
    if (updated.assigned_to && updated.assigned_to !== previous?.assigned_to && updated.assigned_to !== req.user?.id) {
      const who = previous?.contact?.name || previous?.contact?.phone || 'A customer';
      await notify({
        user_id: updated.assigned_to,
        type: 'whatsapp',
        title: 'WhatsApp conversation assigned to you',
        message: `${who} was handed to you in the Inbox.`,
      });
    }

    res.json({ success: true, data: withId(updated) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Conversation not found' });
    next(err);
  }
});

/** One send path for both the manual reply and the assistant draft. */
const sendReply = async ({ conversationId, text, type, quotedId = null }) => {
  const conversation = await prisma.whatsAppConversation.findUnique({
    where: { id: conversationId },
    include: { contact: true },
  });
  if (!conversation) {
    const err = new Error('Conversation not found');
    err.status = 404;
    throw err;
  }

  const account = await wa.getAccount();
  let metaId = null;
  let status = 'sent';
  let error = null;

  // Quoting needs Meta's own id for the message being quoted, not ours. A row
  // we never sent to Meta (a note, or history older than the metadata we kept)
  // simply travels unquoted.
  let contextId = null;
  if (quotedId) {
    const quoted = await prisma.whatsAppMessage.findUnique({
      where: { id: String(quotedId) },
      select: { meta_id: true },
    });
    contextId = quoted?.meta_id || null;
  }

  // Free-form text is only allowed inside the window the customer's last message
  // opened. Outside it the refusal is recorded on the row rather than thrown, so
  // the thread shows the reason and what to do instead.
  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { conversation_id: conversation.id, direction: 'in' },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  const windowOpen = Boolean(lastInbound)
    && Date.now() - new Date(lastInbound.created_at).getTime() < CUSTOMER_WINDOW_MS;

  if (!windowOpen) {
    status = 'failed';
    error = 'Outside the 24-hour window — send an approved template instead.';
  } else {
    try {
      metaId = await wa.sendText(account, conversation.contact.phone, text, contextId);
    } catch (err) {
      status = 'failed';
      error = err.message;
    }
  }

  const row = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'out',
      body: text,
      message_type: type,
      quoted_id: quotedId ? String(quotedId) : null,
      status,
      error,
      meta_id: metaId,
    },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    // An operator answering ends any hand-off. The bot does not resume talking
    // over a person who is already in the thread.
    data: { last_message_at: new Date(), bot_paused_until: null },
  });
  // Every send path lands here, including the assistant, so one announcement
  // covers a reply typed in this tab and one typed in another.
  announce(conversation.id);

  return { message: row, delivered: status === 'sent', error };
};

router.post('/inbox/:id/reply', ...admin, async (req, res, next) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'A reply needs text' });

    try {
      const result = await sendReply({
        conversationId: req.params.id,
        text,
        type: 'text',
        quotedId: req.body?.quoted_id || null,
      });
      res.status(201).json({ success: true, data: { ...withId(result.message), delivered: result.delivered, error: result.error } });
    } catch (err) {
      if (err.status === 404) return res.status(404).json({ success: false, message: err.message });
      throw err;
    }
  } catch (err) { next(err); }
});

/**
 * A note for the team, not for the customer.
 *
 * It is stored in the same thread so the context travels with the conversation,
 * but it never reaches Meta and never moves `last_message_at` — the list has to
 * keep showing what the customer last said, not what we told each other.
 */
router.post('/inbox/:id/notes', ...admin, async (req, res, next) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'A note needs text' });

    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    const row = await prisma.whatsAppMessage.create({
      data: {
        conversation_id: conversation.id,
        direction: 'out',
        body: text.slice(0, 4000),
        message_type: 'note',
        kind: 'note',
        // Which operator said this; the thread credits it rather than leaving a
        // wall of notes attributed to nobody.
        author_id: req.user?.id || null,
        quoted_id: req.body?.quoted_id ? String(req.body.quoted_id) : null,
      },
    });

    announce(conversation.id);
    res.status(201).json({ success: true, data: withId(row) });
  } catch (err) { next(err); }
});

/**
 * A note found by conversation as well as id, so an id from another thread
 * cannot be edited or withdrawn through this one.
 */
const findNote = async (req) => {
  const note = await prisma.whatsAppMessage.findUnique({ where: { id: String(req.params.noteId || '') } });
  if (!note || note.conversation_id !== req.params.id || note.message_type !== 'note') return null;
  return note;
};

// Only the author's own note — or anyone already cleared to read every thread,
// which is the same pair of roles this whole router admits.
const mayEditNote = (req, note) => ['owner', 'manager'].includes(req.user?.role)
  || (Boolean(note.author_id) && note.author_id === req.user?.id);

router.patch('/inbox/:id/notes/:noteId', ...admin, async (req, res, next) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'A note needs text' });

    const note = await findNote(req);
    if (!note) return res.status(404).json({ success: false, message: 'That note is not in this conversation' });
    if (!mayEditNote(req, note)) {
      return res.status(403).json({ success: false, message: 'Only the author can change this note' });
    }

    const row = await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { body: text.slice(0, 4000), edited_at: new Date() },
    });
    announce(note.conversation_id);
    res.json({ success: true, data: withId(row) });
  } catch (err) { next(err); }
});

router.delete('/inbox/:id/notes/:noteId', ...admin, async (req, res, next) => {
  try {
    const note = await findNote(req);
    if (!note) return res.status(404).json({ success: false, message: 'That note is not in this conversation' });
    if (!mayEditNote(req, note)) {
      return res.status(403).json({ success: false, message: 'Only the author can remove this note' });
    }

    // The note never left this database, so removing it leaves no trace at
    // Meta and nothing to retract with the customer.
    await prisma.whatsAppMessage.delete({ where: { id: note.id } });
    announce(note.conversation_id);
    res.json({ success: true, data: { id: note.id } });
  } catch (err) { next(err); }
});

/**
 * An operator's reaction on the customer's message.
 *
 * Meta addresses a reaction by the wamid of the message being reacted to, so a
 * row it never issued — a note, or a stored failure — has nothing to point at.
 * An empty emoji takes the reaction back, exactly as the customer's own removal
 * does in the webhook.
 */
router.post('/inbox/:id/react', ...admin, async (req, res, next) => {
  try {
    const emoji = String(req.body?.emoji ?? '').slice(0, 16);

    const message = await prisma.whatsAppMessage.findUnique({
      where: { id: String(req.body?.message_id || '') },
      select: { id: true, meta_id: true, conversation_id: true },
    });
    if (!message || message.conversation_id !== req.params.id) {
      return res.status(404).json({ success: false, message: 'That message is not in this conversation' });
    }
    if (!message.meta_id) {
      return res.status(400).json({
        success: false,
        message: 'This message never reached Meta, so it cannot be reacted to',
        code: 'NOTHING_TO_REACT_TO',
      });
    }

    const account = await wa.getAccount();
    if (!wa.canSend(account)) {
      return res.status(400).json({ success: false, message: 'Connect the WhatsApp number first', code: 'NOT_CONNECTED' });
    }

    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: message.conversation_id },
      include: { contact: true },
    });

    await wa.sendReaction(account, conversation.contact.phone, message.meta_id, emoji);

    const row = await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: { reaction: emoji || null },
    });
    announce(conversation.id);
    res.json({ success: true, data: withId(row) });
  } catch (err) { next(err); }
});

/**
 * Fills a stored template body with what was typed.
 *
 * The values travel in the order the row's own `variables` column lists them —
 * body tokens first — so one pass by position fills a positional `{{1}}` and a
 * named `{{first_name}}` the same way. Keying off the digits alone would leave
 * a named template reading `{{first_name}}` in the transcript.
 */
const fillTemplate = (body, variables) => {
  const typed = Array.isArray(variables) ? variables : [];
  let position = 0;

  return String(body || '').replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (match) => {
    const value = typed[position];
    position += 1;
    return value === undefined || value === null || value === '' ? match : String(value);
  });
};

/**
 * Sends an approved template into the thread — the only thing that can reach a
 * customer after the 24-hour window has closed, and therefore the way a quiet
 * conversation gets reopened.
 */
router.post('/inbox/:id/templates', ...admin, async (req, res, next) => {
  try {
    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      include: { contact: true },
    });
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    const template = await prisma.whatsAppTemplate.findUnique({ where: { id: String(req.body?.template_id || '') } });
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' });
    if (template.status !== 'APPROVED') {
      return res.status(400).json({
        success: false,
        message: 'Only an approved template can be sent outside the 24-hour window',
        code: 'TEMPLATE_NOT_APPROVED',
      });
    }

    const variables = Array.isArray(req.body?.variables) ? req.body.variables.map((value) => String(value ?? '')) : [];
    const needed = Array.isArray(template.variables) ? template.variables.length : 0;
    // Meta rejects a mismatch, and a half-filled template reads badly to the
    // customer, so the count is checked before anything leaves.
    if (variables.length !== needed) {
      return res.status(400).json({
        success: false,
        message: `This template takes ${needed} value${needed === 1 ? '' : 's'}, and ${variables.length} were sent`,
        code: 'TEMPLATE_VARIABLES',
      });
    }

    // A link button whose address ends in a variable opens whatever the
    // operator types here, so the links travel with the send.
    const buttonUrls = req.body?.button_urls && typeof req.body.button_urls === 'object'
      ? req.body.button_urls
      : {};

    // The row's own `variables` column names the values in the order the
    // composer asked for them, which is the order this object is built in.
    const shape = templateSend.shapeOf(template.components);
    const values = {};
    (Array.isArray(template.variables) ? template.variables : []).forEach((token, index) => {
      values[token] = variables[index];
    });

    const problems = templateSend.problemsIn({ shape, values, buttonUrls });
    if (problems.length) {
      return res.status(400).json({ success: false, code: 'TEMPLATE_VARIABLES', message: problems.join(' ') });
    }

    // An image header is owed the stored sample, minted now because a signed
    // link outlives the request only briefly.
    let headerImage = null;
    if (shape.headerFormat === 'IMAGE') {
      try {
        headerImage = (await templateLibrary.mediaUrl(template.id)).url;
      } catch { headerImage = null; }
    }

    const mediaProblem = templateSend.headerMediaProblem(shape, headerImage);
    if (mediaProblem) {
      return res.status(409).json({ success: false, code: 'TEMPLATE_MEDIA_MISSING', message: mediaProblem });
    }

    const body = fillTemplate(template.body, variables).slice(0, 4000);
    const account = await wa.getAccount();
    let metaId = null;
    let status = 'sent';
    let error = null;

    if (!wa.canSend(account)) {
      status = 'failed';
      error = 'WhatsApp is not connected';
    } else {
      try {
        metaId = await wa.sendTemplate(account, conversation.contact.phone, template, variables, { buttonUrls, headerImage });
      } catch (err) {
        status = 'failed';
        error = String(err.message || 'Meta refused the template').slice(0, 300);
      }
    }

    const row = await prisma.whatsAppMessage.create({
      data: {
        conversation_id: conversation.id,
        direction: 'out',
        body,
        message_type: 'template',
        kind: 'template',
        status,
        error,
        meta_id: metaId,
        // Named so the template's "replied" figure can count this send. A
        // language-less match is allowed on the read side; the exact one is
        // recorded so two languages of the same name stay apart.
        template_name: template.name,
        template_language: template.language,
      },
    });
    await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { last_message_at: new Date(), status: 'open' },
    });

    announce(conversation.id);
    res.status(201).json({ success: true, data: { message: withId(row), delivered: status === 'sent', error } });
  } catch (err) { next(err); }
});

/**
 * One attachment, uploaded to Meta and then sent as a message.
 *
 * The typed text becomes the caption, which is what the customer's phone shows
 * under the picture or the file. A refusal — the window, the connection, Meta
 * itself — is written on the row rather than thrown, exactly as a text reply
 * does, so the thread shows what happened instead of swallowing the attempt.
 */
router.post('/inbox/:id/media', ...admin, singleFile, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Attach a file to send' });

    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      include: { contact: true },
    });
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    const caption = String(req.body?.caption || '').trim().slice(0, 1024);
    const kind = wa.mediaTypeOf(req.file.mimetype);
    // What the thread shows: the caption when the operator wrote one, the
    // filename otherwise, so a column of attachments still reads as what was
    // sent rather than a row of identical placeholders.
    const label = caption || req.file.originalname;

    // Quoting works exactly as it does for text: Meta wants its own id for the
    // message being quoted, and an unquotable row travels unquoted.
    const quotedId = req.body?.quoted_id ? String(req.body.quoted_id) : null;
    const quoted = quotedId
      ? await prisma.whatsAppMessage.findUnique({ where: { id: quotedId }, select: { meta_id: true } })
      : null;

    const record = async (status, { metaId = null, error = null, path = null } = {}) => {
      const row = await prisma.whatsAppMessage.create({
        data: {
          conversation_id: conversation.id,
          direction: 'out',
          body: label,
          message_type: 'media',
          kind,
          media_mime: req.file.mimetype || null,
          media_name: req.file.originalname || null,
          media_size: req.file.size || null,
          media_path: path,
          quoted_id: quotedId,
          status,
          error,
          meta_id: metaId,
        },
      });
      await prisma.whatsAppConversation.update({
        where: { id: conversation.id },
        data: { last_message_at: new Date() },
      });
      announce(conversation.id);
      return row;
    };

    const account = await wa.getAccount();
    if (!wa.canSend(account)) {
      const row = await record('failed', { error: 'WhatsApp is not connected' });
      return res.status(201).json({
        success: true,
        data: { message: withId(row), delivered: false, error: 'WhatsApp is not connected' },
      });
    }

    // Media is a free-form message like any other, so it obeys the same window.
    const lastInbound = await prisma.whatsAppMessage.findFirst({
      where: { conversation_id: conversation.id, direction: 'in' },
      orderBy: { created_at: 'desc' },
      select: { created_at: true },
    });
    const windowOpen = Boolean(lastInbound)
      && Date.now() - new Date(lastInbound.created_at).getTime() < CUSTOMER_WINDOW_MS;

    if (!windowOpen) {
      const error = 'Outside the 24-hour window — send an approved template instead.';
      const row = await record('failed', { error });
      return res.status(201).json({ success: true, data: { message: withId(row), delivered: false, error } });
    }

    try {
      const mediaId = await wa.uploadMedia(account, {
        buffer: req.file.buffer,
        mime: req.file.mimetype,
        filename: req.file.originalname,
      });
      const metaId = await wa.sendMedia(account, conversation.contact.phone, {
        mediaId,
        type: kind,
        caption,
        filename: req.file.originalname,
        contextId: quoted?.meta_id || null,
      });
      // Keep our own copy as well, so the thread can show this file again long
      // after Meta's handle for it has expired. A storage failure never
      // downgrades a message the customer already received.
      const path = await putWhatsAppObject(
        `${conversation.id}/${Date.now()}-${req.file.originalname}`,
        req.file.buffer,
        req.file.mimetype,
      );
      const row = await record('sent', { metaId, path });
      return res.status(201).json({ success: true, data: { message: withId(row), delivered: true } });
    } catch (err) {
      console.error('[WhatsApp] Attachment send failed:', err.message);
      const error = String(err.message || 'The file could not be sent').slice(0, 300);
      const row = await record('failed', { error });
      return res.status(201).json({ success: true, data: { message: withId(row), delivered: false, error } });
    }
  } catch (err) { next(err); }
});

router.post('/inbox/:id/ai-reply', ...admin, async (req, res, next) => {
  try {
    const conversation = await prisma.whatsAppConversation.findUnique({
      where: { id: req.params.id },
      include: { contact: true },
    });
    if (!conversation) return res.status(404).json({ success: false, message: 'Conversation not found' });

    const [settings, account, history] = await Promise.all([
      ensureSettings(),
      wa.getAccount(),
      // Same rule as the bot: what the team wrote about the customer stays
      // out of what the model is told the customer said.
      prisma.whatsAppMessage.findMany({
        where: { conversation_id: conversation.id, message_type: { notIn: ['note', 'reaction'] } },
        orderBy: { created_at: 'desc' },
        take: 10,
        select: { direction: true, body: true },
      }),
    ]);

    const lastInbound = history.find((row) => row.direction === 'in');
    const answer = await wa.aiReply({
      question: req.body?.question || lastInbound?.body || '',
      settings,
      history: history.reverse(),
      businessName: RESTAURANT_NAME,
      userKey: `staff:${req.user?._id || req.user?.id || 'dashboard'}`,
      sessionKey: `wa-conversation:${conversation.id}`,
    });

    const result = await sendReply({ conversationId: conversation.id, text: answer.text, type: 'ai' });
    res.status(201).json({
      success: true,
      data: {
        ...withId(result.message),
        delivered: result.delivered,
        error: result.error,
        provider: answer.provider,
        configured: answer.configured,
        degraded: !answer.ok,
      },
    });
  } catch (err) { next(err); }
});

// ── Analytics ───────────────────────────────────────────────────────────────

router.get('/analytics', ...admin, async (req, res, next) => {
  try {
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
    const since = new Date(Date.now() - (days - 1) * 86400000);
    since.setHours(0, 0, 0, 0);

    const [messages, campaigns, bots, conversations, templates, contacts] = await Promise.all([
      // Trailing counters: notes and reaction rows are bookkeeping, not traffic.
      prisma.whatsAppMessage.findMany({
        where: { created_at: { gte: since }, message_type: { notIn: ['note', 'reaction'] } },
        select: { direction: true, status: true, message_type: true, created_at: true },
      }),
      prisma.whatsAppCampaign.findMany({ select: { status: true, recipients: true, delivered: true, failed: true } }),
      prisma.whatsAppBot.findMany({ select: { name: true, hits: true }, orderBy: { hits: 'desc' }, take: 5 }),
      prisma.whatsAppConversation.findMany({ select: { status: true, unread: true } }),
      prisma.whatsAppTemplate.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.whatsAppContact.count(),
    ]);

    const dayKey = (date) => date.toISOString().slice(0, 10);
    const series = [];
    for (let index = days - 1; index >= 0; index -= 1) {
      const date = new Date(Date.now() - index * 86400000);
      series.push({ day: dayKey(date), inbound: 0, outbound: 0 });
    }
    const byDay = new Map(series.map((point) => [point.day, point]));

    const statusCounts = {};
    const typeCounts = {};
    let inbound = 0;
    let outbound = 0;

    for (const row of messages) {
      const bucket = byDay.get(dayKey(row.created_at));
      if (row.direction === 'in') {
        inbound += 1;
        if (bucket) bucket.inbound += 1;
      } else {
        outbound += 1;
        if (bucket) bucket.outbound += 1;
        statusCounts[row.status] = (statusCounts[row.status] || 0) + 1;
      }
      typeCounts[row.message_type] = (typeCounts[row.message_type] || 0) + 1;
    }

    const delivered = (statusCounts.delivered || 0) + (statusCounts.read || 0);
    const campaignTotals = campaigns.reduce((acc, row) => ({
      recipients: acc.recipients + row.recipients,
      delivered: acc.delivered + row.delivered,
      failed: acc.failed + row.failed,
    }), { recipients: 0, delivered: 0, failed: 0 });

    res.json({
      success: true,
      data: {
        window_days: days,
        totals: {
          inbound,
          outbound,
          contacts,
          open_conversations: conversations.filter((row) => row.status === 'open').length,
          unread: conversations.reduce((total, row) => total + row.unread, 0),
          delivered,
          delivery_rate: outbound ? Math.round((delivered / outbound) * 100) : 0,
        },
        series,
        status_breakdown: statusCounts,
        type_breakdown: typeCounts,
        campaigns: {
          total: campaigns.length,
          draft: campaigns.filter((row) => row.status === 'draft').length,
          sent: campaigns.filter((row) => row.status === 'sent').length,
          ...campaignTotals,
        },
        templates_by_status: templates.map((row) => ({ status: row.status, count: row._count._all })),
        top_bots: bots.filter((row) => row.hits > 0),
        ai_configured: wa.aiConfigured(),
      },
    });
  } catch (err) { next(err); }
});

// ── Team & permissions ──────────────────────────────────────────────────────

router.get('/team', ...admin, async (req, res, next) => {
  try {
    const members = await prisma.whatsAppTeamMember.findMany({ orderBy: { created_at: 'asc' } });
    if (members.length === 0) return res.json({ success: true, data: [] });

    const users = await prisma.user.findMany({
      where: { id: { in: members.map((row) => row.user_id) } },
      select: { id: true, name: true, email: true, role: true, is_active: true },
    });
    const byId = new Map(users.map((user) => [user.id, user]));

    res.json({
      success: true,
      data: withIds(members.map((member) => {
        const user = byId.get(member.user_id);
        return {
          ...member,
          name: user?.name || 'Removed staff',
          email: user?.email || '',
          erp_role: user?.role || null,
          is_active: user?.is_active ?? false,
        };
      })),
    });
  } catch (err) { next(err); }
});

/** Staff selectable for the team list — everyone active who is not added yet. */
router.get('/team/candidates', ...admin, async (req, res, next) => {
  try {
    const added = await prisma.whatsAppTeamMember.findMany({ select: { user_id: true } });
    const users = await prisma.user.findMany({
      where: {
        is_active: true,
        role: { in: ['owner', 'manager', 'waiter', 'chef', 'delivery'] },
        id: { notIn: added.map((row) => row.user_id) },
      },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: withIds(users) });
  } catch (err) { next(err); }
});

router.post('/team', ...admin, async (req, res, next) => {
  try {
    const userId = String(req.body?.user_id || '').trim();
    const role = ['admin', 'agent', 'viewer'].includes(req.body?.role) ? req.body.role : 'agent';
    if (!userId) return res.status(400).json({ success: false, message: 'Pick a staff member' });

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, role: true } });
    if (!user) return res.status(404).json({ success: false, message: 'Staff member not found' });

    try {
      const created = await prisma.whatsAppTeamMember.create({ data: { user_id: userId, role } });
      res.status(201).json({ success: true, data: withId({ ...created, name: user.name, email: user.email, erp_role: user.role }) });
    } catch (err) {
      if (isDuplicate(err)) return res.status(409).json({ success: false, message: 'That staff member is already on the WhatsApp team' });
      throw err;
    }
  } catch (err) { next(err); }
});

router.put('/team/:id', ...admin, async (req, res, next) => {
  try {
    if (!['admin', 'agent', 'viewer'].includes(req.body?.role)) {
      return res.status(400).json({ success: false, message: 'Role must be admin, agent or viewer' });
    }
    let updated;
    try {
      updated = await prisma.whatsAppTeamMember.update({ where: { id: req.params.id }, data: { role: req.body.role } });
    } catch (err) {
      if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Team member not found' });
      throw err;
    }
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

router.delete('/team/:id', ...admin, async (req, res, next) => {
  try {
    await prisma.whatsAppTeamMember.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Removed from the WhatsApp team' });
  } catch (err) { next(err); }
});

module.exports = router;
