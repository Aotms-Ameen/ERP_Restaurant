// The template catalogue.
//
// Templates are the one place Meta, not this API, decides what exists. Every
// read here is a cache of `GET /{waba}/message_templates`, and every write is a
// call whose answer is recorded. That direction matters: a template made in
// WhatsApp Manager appears here without anyone importing it, and a template
// deleted there stops being offered.
//
// The flat columns on `whatsapp_templates` (header/body/footer/variables/
// buttons/body_examples/header_type) are a mirror of `components`, rewritten
// whenever the component array is: campaigns and the inbox composer read them,
// so they must never be edited on their own.

const prisma = require('../config/prisma');
const wa = require('./whatsappService');
const payload = require('./whatsappTemplatePayload');
const media = require('./whatsappTemplateMedia');
const analytics = require('./whatsappTemplateAnalytics');
const { putWhatsAppObject, readWhatsAppObject, signWhatsAppObject } = require('../config/supabase');

/**
 * How long the cache is trusted. Meta re-reviews templates continuously, so a
 * list read a minute ago is good enough to render; anything older asks again.
 * A create or a status webhook refreshes independently of this window.
 */
const SYNC_TTL_MS = 60_000;

const NO_TOKEN = 'The stored access token cannot be read. Reconnect the number and try again.';

/**
 * The review states Meta accepts an edit on. A template in review has no
 * verdict to alter yet, a disabled one is refused outright, and a deleted one
 * has nothing left to edit.
 */
const EDITABLE = new Set(['APPROVED', 'REJECTED', 'PAUSED']);

/** Meta serves ninety days at most; a month is the window the screen opens on. */
const DEFAULT_DAYS = 30;
const MAX_DAYS = 90;

/** The ceiling on how many template ids one analytics read may name. */
const ANALYTICS_BATCH = wa.TEMPLATE_IDS_PER_READ;

/**
 * A refusal with an HTTP status attached.
 *
 * The routes map these onto the response envelope; `problems` carries the
 * field-by-field list the builder renders under the form.
 */
class TemplateError extends Error {
  constructor(message, { status = 400, code = 'TEMPLATE_ERROR', problems } = {}) {
    super(message);
    this.name = 'TemplateError';
    this.status = status;
    this.code = code;
    if (problems) this.problems = problems;
  }
}

const invalid = (problems) =>
  new TemplateError('The draft was refused', { status: 400, code: 'TEMPLATE_INVALID', problems });

// ── Reads ────────────────────────────────────────────────────────────────────

/**
 * The catalogue, refreshed from Meta when it is older than a minute.
 *
 * `refresh` skips the cache — that is the Refresh button, which must reach Meta
 * even when the last read was seconds ago. Three answers are possible and all
 * three are 200: fresh, cached-but-stale (with the reason attached), and
 * disconnected (Meta cannot be asked; whatever was read before is still shown).
 */
const list = async ({ refresh = false } = {}) => {
  const rows = await cached();
  const syncedAt = latestSync(rows);
  const fresh = syncedAt !== null && Date.now() - syncedAt.getTime() < SYNC_TTL_MS;

  if (!refresh && fresh) {
    return { connected: true, templates: rows.map(facts), syncedAt: syncedAt.toISOString(), stale: false };
  }

  const target = await targetOf();

  // No number means nothing to ask Meta for. Templates made before the number
  // was disconnected stay readable rather than vanishing.
  if (!target) {
    return { connected: false, templates: rows.map(facts), syncedAt: null, stale: rows.length > 0 };
  }

  try {
    const { items, complete } = await wa.listMessageTemplates(target);

    await store(items, complete);

    const synced = await cached();
    return {
      connected: true,
      templates: synced.map(facts),
      syncedAt: new Date().toISOString(),
      stale: false,
    };
  } catch (error) {
    // A failed sync must not look like an empty account. The cache is served
    // with the reason attached, and the screen says the list may be behind.
    console.warn('[WhatsAppTemplate] Sync failed:', explain(error));

    return {
      connected: true,
      templates: rows.map(facts),
      syncedAt: syncedAt ? syncedAt.toISOString() : null,
      stale: true,
      warning: explain(error),
    };
  }
};

/** One row — the detail screen's header. */
const find = async (id) => {
  const row = await prisma.whatsAppTemplate.findUnique({ where: { id } });
  if (!row) throw new TemplateError('That template does not exist.', { status: 404, code: 'NOT_FOUND' });
  return facts(row);
};

/**
 * One template's numbers over the last `days` days.
 *
 * Three sources, merged: Meta's per-day read (performance and cost), this
 * database's own message log (unique replies, which Meta does not publish),
 * and the connection row (whether insights were ever switched on). A Meta
 * failure keeps the local half and says which half is missing.
 */
const analyticsOf = async (id, requestedDays) => {
  const row = await prisma.whatsAppTemplate.findUnique({ where: { id } });
  if (!row) throw new TemplateError('That template does not exist.', { status: 404, code: 'NOT_FOUND' });

  const days = clampDays(requestedDays);
  const end = Math.floor(Date.now() / 1000);
  const start = end - days * 86_400;

  const target = await targetOf();

  let points = [];
  let currency = null;
  const unavailable = [];
  let warning;

  if (!target || !row.meta_id) {
    unavailable.push('Message performance', 'Cost');
    warning = target
      ? 'This template has no Meta id yet, so Meta has nothing to report for it.'
      : 'No WhatsApp number is connected, so Meta cannot be asked about this template.';
  } else {
    try {
      const read = await wa.getTemplateAnalytics({
        version: target.version,
        businessAccountId: target.businessAccountId,
        token: target.token,
        templateIds: [row.meta_id],
        start,
        end,
      });

      points = read.points;
      currency = read.currency;
    } catch (error) {
      // The commonest refusal here is Meta's "insights not enabled", which the
      // screen answers with the switch rather than an error page.
      warning = explain(error);
      unavailable.push('Message performance', 'Cost');
    }
  }

  const series = unavailable.length > 0 ? [] : analytics.buildSeries(points, start, end);
  const totals = analytics.totalsOf(series);
  // Without Meta's answer the counts are unknown, not zero — reporting zero
  // would say the template was never sent, which is a different claim.
  const counted = unavailable.length === 0;

  const uniqueReplies = await repliesTo(row, new Date(start * 1000));

  return {
    templateId: row.id,
    templateName: row.name,
    insightsEnabled: Boolean(target?.insightsEnabledAt),
    window: { days, start: new Date(start * 1000).toISOString(), end: new Date(end * 1000).toISOString() },
    currency,
    cost: analytics.costFacts(totals),
    performance: {
      sent: counted ? totals.sent : null,
      delivered: counted ? totals.delivered : null,
      read: counted ? totals.read : null,
      clicked: counted ? totals.clicked : null,
      uniqueReplies,
    },
    series,
    unavailable,
    ...(warning ? { warning } : {}),
  };
};

/**
 * Delivered count and spend for the whole catalogue, in one read per ten
 * templates.
 *
 * Kept apart from `list` on purpose: the list is a cached local read that must
 * answer even when Meta has never been asked for insights, while these figures
 * are a third-party measurement. A refusal here costs the two columns and a
 * sentence, never the page.
 */
const performance = async (requestedDays) => {
  const days = clampDays(requestedDays);
  const end = Math.floor(Date.now() / 1000);
  const start = end - days * 86_400;
  const window = { days, start: new Date(start * 1000).toISOString(), end: new Date(end * 1000).toISOString() };

  const target = await targetOf();
  const insightsEnabled = Boolean(target?.insightsEnabledAt);

  // Only rows Meta issued an id for can be asked about; a local draft has no
  // history to measure.
  const catalogue = await prisma.whatsAppTemplate.findMany({
    where: { meta_id: { not: null }, status: { not: 'DELETED' } },
    select: { id: true, meta_id: true },
  });

  if (!target) {
    return {
      window,
      currency: null,
      insightsEnabled,
      rows: blankRows(catalogue),
      totals: { delivered: null, spent: null },
      unavailable: ['Delivered', 'Cost'],
      warning: 'No WhatsApp number is connected, so Meta cannot be asked for these figures.',
    };
  }

  const metaIds = catalogue.flatMap((row) => (row.meta_id ? [row.meta_id] : []));

  if (metaIds.length === 0) {
    return {
      window,
      currency: null,
      insightsEnabled,
      rows: [],
      totals: { delivered: null, spent: null },
      unavailable: [],
    };
  }

  const points = [];
  let currency = null;

  try {
    // Meta caps one read at ten ids; a larger catalogue takes several reads.
    for (let at = 0; at < metaIds.length; at += ANALYTICS_BATCH) {
      const read = await wa.getTemplateAnalytics({
        version: target.version,
        businessAccountId: target.businessAccountId,
        token: target.token,
        templateIds: metaIds.slice(at, at + ANALYTICS_BATCH),
        start,
        end,
      });

      points.push(...read.points);
      currency = currency ?? read.currency;
    }
  } catch (error) {
    return {
      window,
      currency: null,
      insightsEnabled,
      rows: blankRows(catalogue),
      totals: { delivered: null, spent: null },
      unavailable: ['Delivered', 'Cost'],
      warning: explain(error),
    };
  }

  const totals = analytics.totalsByTemplate(points);
  const rows = catalogue.map((row) => {
    const total = row.meta_id ? totals.get(row.meta_id) : undefined;

    return {
      templateId: row.id,
      // A template Meta has no traffic for is a measured zero, not unknown:
      // the read covered the whole window and simply found nothing.
      delivered: total ? total.delivered : 0,
      spent: total ? total.spent : null,
    };
  });

  return {
    window,
    currency,
    insightsEnabled,
    rows,
    totals: {
      delivered: rows.reduce((sum, row) => sum + (row.delivered ?? 0), 0),
      spent: rows.some((row) => row.spent !== null)
        ? rows.reduce((sum, row) => sum + (row.spent ?? 0), 0)
        : null,
    },
    unavailable: [],
  };
};

// ── Writes ───────────────────────────────────────────────────────────────────

/**
 * Submits a template to Meta and records the verdict. Validation happens
 * before the Graph call: every reason Meta would give for a malformed template
 * is one this API can state about the field that caused it.
 */
const create = async (input) => {
  const target = await targetOf();

  if (!target) {
    throw new TemplateError('Connect a WhatsApp number before creating templates.');
  }

  const draft = {
    name: input.name,
    category: input.category,
    language: input.language,
    parameterFormat: input.parameterFormat,
    headerFormat: input.headerFormat ?? 'TEXT',
    header: input.header ?? null,
    mediaPath: input.mediaPath ?? null,
    body: input.body,
    footer: input.footer ?? null,
    buttons: input.buttons ?? [],
    examples: input.examples ?? {},
  };

  const problems = payload.problemsIn(draft);
  if (problems.length > 0) throw invalid(problems);

  // An image travels in two steps: the draft names our stored copy, and the
  // Resumable Upload API mints the handle here, immediately before the
  // creation call. Nothing is held between requests, so no handle can be
  // stale by the time Meta reads it.
  const sample = draft.headerFormat === 'IMAGE' ? await sendImage(draft.mediaPath ?? '', target) : null;
  if (sample) draft.headerHandle = sample.handle;

  const components = payload.buildComponents(draft);

  let created;

  try {
    created = await wa.createMessageTemplate(target, {
      name: draft.name,
      // Meta's creation payload wants the lowercase category; the column is
      // uppercase.
      category: String(draft.category).toLowerCase(),
      language: draft.language,
      parameter_format: String(draft.parameterFormat).toLowerCase(),
      components,
    });
  } catch (error) {
    throw new TemplateError(explain(error), { status: 502, code: 'META_REFUSED' });
  }

  const status = String(created?.status || '').trim() || 'PENDING';

  // A resubmission as a text template must not keep the old image, or the card
  // would show a picture the message no longer sends.
  const sampleColumns = sample
    ? {
        header_media_path: sample.path,
        media_mime: sample.mime,
        media_size: sample.size,
        media_handle: sample.handle,
        media_uploaded_at: new Date(),
      }
    : {
        header_media_path: null,
        media_mime: null,
        media_size: null,
        media_handle: null,
        media_uploaded_at: null,
      };

  const data = {
    meta_id: String(created?.id || '') || null,
    category: draft.category,
    parameter_format: draft.parameterFormat,
    status,
    meta_status: status,
    rejected_reason: null,
    components,
    last_synced_at: new Date(),
    synced_at: new Date(),
    ...columnsFrom(components),
    ...sampleColumns,
  };

  // Upsert on name+language: a previous attempt that Meta rejected may have
  // left a row behind, and Meta treats name+language as the identity.
  const row = await prisma.whatsAppTemplate.upsert({
    where: { name_language: { name: draft.name, language: draft.language } },
    create: { name: draft.name, language: draft.language, ...data },
    update: data,
  });

  return facts(row);
};

/**
 * Edits a template at Meta and writes the new content over the cache.
 *
 * Meta replaces `components` wholesale, so the client sends the whole message
 * again and the row is rewritten from the same array that was submitted — not
 * rebuilt from the form afterwards, which is how a stored template drifts from
 * the one Meta holds. The review verdict is left to Meta: an edit answers
 * `{ success: true }` without one.
 */
const update = async (id, input) => {
  const row = await prisma.whatsAppTemplate.findUnique({ where: { id } });
  if (!row) throw new TemplateError('That template does not exist.', { status: 404, code: 'NOT_FOUND' });

  if (!EDITABLE.has(row.status)) throw new TemplateError(editBlocker(row.status));

  if (!row.meta_id) {
    throw new TemplateError('This template never reached Meta, so there is nothing there to edit.');
  }

  const target = await targetOf();
  if (!target) throw new TemplateError('Connect a WhatsApp number before editing templates.');

  const category = input.category ?? row.category;
  const parameterFormat = input.parameterFormat ?? row.parameter_format;

  // Both of these are Meta's rules rather than ours, and both come back as a
  // generic Graph refusal if the call is attempted: say them in terms of the
  // form instead.
  if (row.status === 'APPROVED' && category !== row.category) {
    throw new TemplateError(
      'Meta does not let an approved template change category. Create a copy under the new category instead.',
    );
  }

  if (parameterFormat !== row.parameter_format) {
    throw new TemplateError('A template cannot switch between named and positional parameters after it is created.');
  }

  const draft = {
    name: row.name,
    category,
    language: row.language,
    parameterFormat,
    headerFormat: input.headerFormat ?? 'TEXT',
    header: input.header ?? null,
    // No new upload means the stored sample is re-minted, which is what lets an
    // image header survive an edit that only rewrote the body.
    mediaPath: input.mediaPath ?? row.header_media_path,
    body: input.body,
    footer: input.footer ?? null,
    buttons: input.buttons ?? [],
    examples: input.examples ?? {},
  };

  if (draft.headerFormat === 'IMAGE' && !draft.mediaPath) {
    throw invalid(['Choose a sample image for the image header.']);
  }

  const problems = payload.problemsIn(draft);
  if (problems.length > 0) throw invalid(problems);

  const sample = draft.headerFormat === 'IMAGE' ? await sendImage(draft.mediaPath ?? '', target) : null;
  if (sample) draft.headerHandle = sample.handle;

  const components = payload.buildComponents(draft);

  try {
    await wa.updateMessageTemplate(target, row.meta_id, {
      // Only a real change travels: naming an unchanged category on an
      // approved template looks like a change and is refused as one.
      ...(category !== row.category ? { category: String(draft.category).toLowerCase() } : {}),
      components,
    });
  } catch (error) {
    throw new TemplateError(explain(error), { status: 502, code: 'META_REFUSED' });
  }

  const sampleColumns = sample
    ? {
        header_media_path: sample.path,
        media_mime: sample.mime,
        media_size: sample.size,
        media_handle: sample.handle,
        media_uploaded_at: new Date(),
      }
    : {
        header_media_path: null,
        media_mime: null,
        media_size: null,
        media_handle: null,
        media_uploaded_at: null,
      };

  const updated = await prisma.whatsAppTemplate.update({
    where: { id: row.id },
    data: {
      category: draft.category,
      components,
      // An edit to a rejected template resubmits it, so it is in review from
      // this moment. An approved template keeps serving while Meta re-reads it,
      // so its status waits for Meta instead of being guessed.
      status: row.status === 'REJECTED' ? 'PENDING' : row.status,
      meta_status: row.status === 'REJECTED' ? 'PENDING' : row.status,
      rejected_reason: null,
      ...columnsFrom(components),
      ...sampleColumns,
    },
  });

  return facts(updated);
};

/**
 * Deletes one language of a template at Meta, then hides the row here.
 *
 * The row itself is kept. Campaigns and daily stats point at it, and a
 * template deleted in WhatsApp Manager already leaves the same tombstone —
 * `store()` marks it deleted and the catalogue hides it. Removing the row
 * would break those references and lose the history of what was sent.
 */
const remove = async (id) => {
  const row = await prisma.whatsAppTemplate.findUnique({ where: { id } });
  if (!row) throw new TemplateError('That template does not exist.', { status: 404, code: 'NOT_FOUND' });

  // Already gone, here or at Meta. The caller asked for an end state, and this
  // is that state.
  if (row.status === 'DELETED') return { removed: true };

  if (row.status === 'DISABLED') {
    throw new TemplateError(
      'Meta does not allow a disabled template to be deleted. Appeal it in WhatsApp Manager first.',
    );
  }

  if (row.meta_id) {
    const target = await targetOf();
    if (!target) throw new TemplateError('Connect a WhatsApp number before deleting templates.');

    try {
      await wa.deleteMessageTemplate(target, { name: row.name, id: row.meta_id });
    } catch (error) {
      throw new TemplateError(explain(error), { status: 502, code: 'META_REFUSED' });
    }
  }

  await prisma.whatsAppTemplate.update({
    where: { id: row.id },
    data: { status: 'DELETED', meta_status: 'DELETED', last_synced_at: new Date() },
  });

  return { removed: true };
};

/**
 * Stores the sample for an IMAGE header and answers a URL the builder can
 * paint straight away.
 *
 * The bytes reach Supabase before Meta ever sees them, because our copy is the
 * durable one: an upload handle expires in 30 days, while the card has to keep
 * showing the image.
 */
const uploadMedia = async (file, name) => {
  const image = media.inspectImage(file?.buffer);

  if (!image.ok) {
    throw new TemplateError(image.reason, { status: 400, code: 'TEMPLATE_MEDIA_INVALID', problems: [image.reason] });
  }

  const account = await wa.getAccount();

  const folder = account.verified_name || account.business_name || account.phone_number_id || 'workspace';

  const path = media.mediaPathFor({
    workspaceId: account.id,
    folder,
    name: String(name || '').trim() || 'template',
    extension: media.extensionFor(image.mime),
  });

  const stored = await putWhatsAppObject(path, file.buffer, image.mime);
  if (!stored) {
    throw new TemplateError('The image could not be stored', { status: 503, code: 'STORAGE_MISSING' });
  }

  return {
    path,
    previewUrl: await signWhatsAppObject(path),
    mime: image.mime,
    size: file.buffer.length,
    width: image.width,
    height: image.height,
  };
};

/**
 * A fresh signed URL for a stored sample.
 *
 * Signed per request because the link dies in minutes: the browser gets one
 * when it needs to paint, never a stored one that is found broken tomorrow.
 */
const mediaUrl = async (id) => {
  const row = await prisma.whatsAppTemplate.findUnique({
    where: { id },
    select: { header_media_path: true, media_mime: true },
  });

  if (!row?.header_media_path) {
    throw new TemplateError('That template has no sample image.', { status: 404, code: 'NOT_FOUND' });
  }

  const url = await signWhatsAppObject(row.header_media_path);
  if (!url) throw new TemplateError('The image could not be opened', { status: 503, code: 'STORAGE_MISSING' });

  return { url, mime: row.media_mime };
};

/**
 * Turns Meta's per-template insights on for the workspace's WABA.
 *
 * Irreversible on Meta's side, so the screen confirms first and this records
 * the stamp. Re-asking is harmless and answers the stored timestamp rather than
 * sending a second switch Meta would only accept once anyway.
 */
const enableInsights = async () => {
  const target = await targetOf();
  if (!target) throw new TemplateError('Connect a WhatsApp number before turning on insights.');

  if (target.insightsEnabledAt) {
    return { enabled: true, enabledAt: target.insightsEnabledAt.toISOString() };
  }

  try {
    await wa.enableTemplateInsights(target);
  } catch (error) {
    throw new TemplateError(explain(error), { status: 502, code: 'META_REFUSED' });
  }

  const at = new Date();

  await prisma.whatsAppAccount.update({ where: { id: target.id }, data: { insights_enabled_at: at } });

  return { enabled: true, enabledAt: at.toISOString() };
};

// ── Internals ────────────────────────────────────────────────────────────────

/**
 * Writes Meta's answer over the cache. Matching is by name+language rather
 * than by id alone, so a row created here before Meta assigned an id is
 * adopted instead of duplicated.
 */
const store = async (items, complete) => {
  const now = new Date();

  for (const item of items) {
    const name = String(item?.name || '').trim();
    const language = String(item?.language || '').trim() || 'en_US';

    if (!name) continue;

    const components = Array.isArray(item.components) ? item.components : [];
    const status = String(item.status || '').trim() || 'PENDING';

    const data = {
      meta_id: String(item.id || '') || null,
      category: categoryOf(item.category),
      parameter_format: formatOf(item),
      status,
      meta_status: status,
      quality_score: qualityOf(item.quality_score),
      rejected_reason: String(item.rejected_reason || '').trim() || null,
      components,
      last_synced_at: now,
      synced_at: now,
      ...columnsFrom(components),
    };

    const existing = await prisma.whatsAppTemplate.findUnique({
      where: { name_language: { name, language } },
      select: { id: true },
    });

    if (existing) {
      await prisma.whatsAppTemplate.update({ where: { id: existing.id }, data });
    } else {
      await prisma.whatsAppTemplate.create({ data: { name, language, ...data } });
    }
  }

  // Only a complete walk can say "these are all of them". A truncated list
  // would otherwise mark every template past the page cap as deleted.
  if (!complete) return;

  const present = items.map((item) => String(item.id || '')).filter(Boolean);

  await prisma.whatsAppTemplate.updateMany({
    where: { meta_id: { not: null, notIn: present } },
    data: { status: 'DELETED', meta_status: 'DELETED', last_synced_at: now },
  });
};

/**
 * Meta's verdict on a template, written over the cache as it arrives.
 *
 * A status delivery names the template id only, so `meta_id` is the match —
 * the one column that came from Meta itself. `event` is Meta's own word
 * (APPROVED, REJECTED, PAUSED, DISABLED, …) and lands on both status columns:
 * `status` is what this feature reads, `meta_status` is what everything
 * written before it reads.
 */
const applyStatus = async ({ metaId, event, reason }) => {
  if (!metaId) return;

  await prisma.whatsAppTemplate.updateMany({
    where: { meta_id: metaId },
    data: {
      status: event,
      meta_status: event,
      // Only a rejection carries a reason; a later approval has to clear the
      // sentence, or the screen would keep explaining a verdict Meta withdrew.
      rejected_reason: event === 'REJECTED' ? reason || null : null,
      last_synced_at: new Date(),
    },
  });
};

/**
 * Distinct conversations that replied after this template was sent.
 *
 * The reply has to come *after* the send. Counting every inbound message in the
 * window also counted answers to an earlier conversation, which is how this
 * figure can grow larger than the number of people who actually answered.
 *
 * A send is recorded in two places, so both are read: an inbox send leaves a
 * message row carrying the template's name, and a campaign leaves a recipient
 * row with the phone and the moment Meta accepted it.
 */
const repliesTo = async (template, since) => {
  const firstSend = new Map();

  const remember = (conversationId, at) => {
    if (!conversationId || at === null || Number.isNaN(at)) return;
    const current = firstSend.get(conversationId);
    if (current === undefined || at < current) firstSend.set(conversationId, at);
  };

  const inbox = await prisma.whatsAppMessage.findMany({
    where: {
      direction: 'out',
      message_type: 'template',
      template_name: template.name,
      OR: [{ template_language: template.language }, { template_language: null }],
      created_at: { gte: since },
    },
    select: { conversation_id: true, created_at: true },
  });

  for (const row of inbox) remember(row.conversation_id, row.created_at?.getTime());

  // Campaign sends are known by phone, so the thread for that phone is looked
  // up once and the earliest send wins.
  const campaigns = await prisma.whatsAppCampaign.findMany({
    where: { template_id: template.id },
    select: { id: true },
  });

  if (campaigns.length > 0) {
    const recipients = await prisma.whatsAppCampaignRecipient.findMany({
      where: {
        campaign_id: { in: campaigns.map((campaign) => campaign.id) },
        sent_at: { gte: since, not: null },
      },
      select: { phone: true, sent_at: true },
    });

    const earliestByPhone = new Map();
    for (const row of recipients) {
      const at = row.sent_at?.getTime();
      if (at === undefined) continue;
      const current = earliestByPhone.get(row.phone);
      if (current === undefined || at < current) earliestByPhone.set(row.phone, at);
    }

    if (earliestByPhone.size > 0) {
      const threads = await prisma.whatsAppConversation.findMany({
        where: { contact: { phone: { in: [...earliestByPhone.keys()] } } },
        select: { id: true, contact: { select: { phone: true } } },
      });

      for (const thread of threads) remember(thread.id, earliestByPhone.get(thread.contact?.phone));
    }
  }

  if (firstSend.size === 0) return 0;

  let earliest = Number.POSITIVE_INFINITY;
  for (const at of firstSend.values()) if (at < earliest) earliest = at;

  // Nothing written before the earliest send can be a reply to it, so the read
  // starts there and the per-conversation comparison finishes the job.
  const answers = await prisma.whatsAppMessage.findMany({
    where: {
      direction: 'in',
      conversation_id: { in: [...firstSend.keys()] },
      created_at: { gte: new Date(earliest) },
    },
    select: { conversation_id: true, created_at: true },
  });

  const answered = new Set();

  for (const row of answers) {
    const sentAt = firstSend.get(row.conversation_id);
    if (sentAt !== undefined && row.created_at.getTime() >= sentAt) answered.add(row.conversation_id);
  }

  return answered.size;
};

/**
 * Turns our stored sample into the handle Meta's creation call wants, using the
 * app the connection's token belongs to.
 */
const sendImage = async (path, target) => {
  if (!media.pathBelongsTo(path, target.id)) {
    throw new TemplateError('That image belongs to another workspace.');
  }

  // Meta's Resumable Upload API is addressed by app id and refuses a token
  // minted by another app, so the connection's own id wins. META_APP_ID is only
  // the fallback for connections stored before the field existed.
  const appId = String(target.appId || process.env.META_APP_ID || '').trim();

  if (!appId) {
    throw new TemplateError(
      'Add the Meta App ID on the WhatsApp connection page — image headers are uploaded under it.',
      { status: 503, code: 'APP_ID_MISSING' },
    );
  }

  const bytes = await readWhatsAppObject(path);

  if (!bytes) {
    throw new TemplateError('The stored sample image could not be read. Upload it again.', {
      status: 400,
      code: 'TEMPLATE_MEDIA_INVALID',
      problems: ['The stored sample image could not be read. Upload it again.'],
    });
  }

  // Validate the bytes being sent, not the ones the upload checked: the stored
  // object, not a claim about it, is what Meta receives.
  const image = media.inspectImage(bytes);

  if (!image.ok) {
    throw new TemplateError(image.reason, {
      status: 400,
      code: 'TEMPLATE_MEDIA_INVALID',
      problems: [image.reason],
    });
  }

  let handle;

  try {
    handle = await wa.uploadTemplateMedia({
      version: target.version,
      appId,
      token: target.token,
      bytes,
      mime: image.mime,
      fileName: path.split('/').pop() || 'template',
    });
  } catch (error) {
    throw new TemplateError(explain(error), { status: 502, code: 'META_REFUSED' });
  }

  return { path, mime: image.mime, size: bytes.length, handle };
};

/**
 * The account's Graph coordinates. Null when nothing is connected; throws when
 * the stored token cannot be decrypted, because that is a broken connection
 * rather than an empty account.
 */
const targetOf = async () => {
  const account = await wa.getAccount();

  if (!account?.waba_id || !wa.hasAccessToken(account)) return null;

  let token;
  try {
    token = wa.accessTokenOf(account);
  } catch {
    token = null;
  }

  if (!token) throw new TemplateError(NO_TOKEN);

  return {
    id: account.id,
    version: wa.graphVersionOf(account),
    businessAccountId: account.waba_id,
    token,
    appId: account.meta_app_id || null,
    insightsEnabledAt: account.insights_enabled_at || null,
  };
};

/** Every row, newest first — the cache every read starts from. */
const cached = () =>
  prisma.whatsAppTemplate.findMany({ orderBy: { created_at: 'desc' } });

// ── Shapes and small rules ───────────────────────────────────────────────────

/** The mirror columns, in the row's own naming. */
const columnsFrom = (components) => {
  const parts = payload.partsOf(components);

  return {
    header: parts.header,
    body: parts.body,
    footer: parts.footer,
    variables: parts.variables,
    buttons: parts.buttons,
    body_examples: parts.bodyExamples,
    header_type: parts.headerFormat,
  };
};

const facts = (row) => ({
  id: row.id,
  metaId: row.meta_id,
  name: row.name,
  language: row.language,
  category: row.category,
  parameterFormat: row.parameter_format,
  status: row.status,
  qualityScore: row.quality_score,
  rejectedReason: row.rejected_reason,
  components: row.components || [],
  hasMedia: Boolean(row.header_media_path),
  mediaPath: row.header_media_path,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString(),
});

const latestSync = (rows) =>
  rows.reduce((latest, row) => {
    if (!row.last_synced_at) return latest;
    return latest === null || row.last_synced_at > latest ? row.last_synced_at : latest;
  }, null);

const categoryOf = (raw) => {
  const value = String(raw || '').trim().toUpperCase();

  if (value === 'AUTHENTICATION' || value === 'MARKETING') return value;

  // Utility is the safe assumption: it is the category Meta most often assigns
  // to an operational message, and the value is overwritten on the next sync.
  return 'UTILITY';
};

/**
 * Meta sends `parameter_format` on newer versions only. When it is missing the
 * components say it themselves: a named template's examples are `*_named_params`.
 */
const formatOf = (item) => {
  const declared = String(item.parameter_format || '').trim().toLowerCase();

  if (declared === 'named') return 'NAMED';
  if (declared === 'positional') return 'POSITIONAL';

  return JSON.stringify(item.components || []).includes('named_params') ? 'NAMED' : 'POSITIONAL';
};

/** `quality_score` arrives as `{ score: "GREEN" }` on some versions, a string on others. */
const qualityOf = (raw) => {
  if (!raw) return null;
  if (typeof raw === 'string') return raw.trim() || null;
  return String(raw.score || '').trim() || null;
};

/** The same rows, with both figures unknown rather than absent from the list. */
const blankRows = (catalogue) =>
  catalogue.map((row) => ({ templateId: row.id, delivered: null, spent: null }));

/** Meta serves ninety days at most; anything larger is clamped, not rejected. */
const clampDays = (requested) => {
  if (requested === undefined || requested === null || !Number.isFinite(Number(requested))) return DEFAULT_DAYS;
  return Math.min(MAX_DAYS, Math.max(1, Math.floor(Number(requested))));
};

/** Meta's own sentence when it gave one, then the transport reason. */
const explain = (error) =>
  String(error?.detail || error?.message || 'Unexpected failure.');

/** Why Meta will not take an edit in this state, said about the state itself. */
const editBlocker = (status) => {
  if (status === 'PENDING') return 'Meta is still reviewing this template. Wait for the verdict before editing it.';
  if (status === 'DELETED') return 'This template was deleted at Meta, so there is nothing left to edit.';
  if (status === 'PENDING_DELETION') return 'Meta is already deleting this template, so it can no longer be edited.';
  if (status === 'DISABLED') {
    return 'Meta disabled this template. An appeal in WhatsApp Manager has to clear before it can be edited.';
  }

  return `Meta does not accept edits on a template that is ${String(status).toLowerCase().replace(/_/g, ' ')}.`;
};

module.exports = {
  TemplateError,
  list,
  find,
  analytics: analyticsOf,
  performance,
  create,
  update,
  remove,
  uploadMedia,
  mediaUrl,
  enableInsights,
  applyStatus,
  editBlocker,
  clampDays,
};
