// Campaigns — the AOTMS product's broadcast module, on this platform's models.
//
// The sending itself lives in `whatsappCampaignRunner`: this file owns the
// shape the browser reads, the rules that decide whether a campaign may be
// written or started, and the import that turns a spreadsheet into recipients.
//
// One campaign sends to one audience: a list of numbers typed or imported on
// this screen, or the contacts carrying its tags — never both. The list is part
// of the same act as creating the campaign, so an import that lands nothing
// takes the campaign row with it rather than leaving a draft nobody asked for.
//
// Statuses are stored lowercase, the way the rest of this backend writes them,
// and read back in Meta's own words (DRAFT … FAILED), which is the vocabulary
// the screen was designed around.

const prisma = require('../config/prisma');
const wa = require('./whatsappService');
const templateLibrary = require('./whatsappTemplateLibrary');
const templateSend = require('./whatsappTemplateSend');
const runner = require('./whatsappCampaignRunner');

/** A refusal with an HTTP status attached, mapped onto the response envelope. */
class CampaignError extends Error {
  constructor(message, { status = 400, code = 'CAMPAIGN_ERROR', problems } = {}) {
    super(message);
    this.name = 'CampaignError';
    this.status = status;
    this.code = code;
    if (problems) this.problems = problems;
  }
}

const STORED_STATUS = {
  DRAFT: 'draft',
  SCHEDULED: 'scheduled',
  RUNNING: 'sending',
  PAUSED: 'paused',
  COMPLETED: 'sent',
  CANCELLED: 'cancelled',
  FAILED: 'failed',
};

const VIEW_STATUS = Object.fromEntries(
  Object.entries(STORED_STATUS).map(([view, stored]) => [stored, view]),
);

/** A recipient row's status, in the two words the table draws. */
const RECIPIENT_STATUS = {
  queued: 'PENDING',
  sending: 'PENDING',
  sent: 'SENT',
  delivered: 'SENT',
  read: 'SENT',
  failed: 'FAILED',
  skipped: 'SKIPPED',
};

/** How far a receipt got, for the delivery column. */
const DELIVERY = { sent: 'SENT', delivered: 'DELIVERED', read: 'READ' };

/** A page of recipients, cursor on the row id. */
const RECIPIENT_PAGE = 50;

/** How many examples of a dropped import travel back. */
const REPORT_SAMPLE = 20;

const iso = (value) => (value ? new Date(value).toISOString() : null);

const record = (value) =>
  (typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null);

/**
 * A campaign's bindings: one entry per `{{token}}`, either the same text for
 * everybody or a field of the recipient. Tolerant, because the column is JSON
 * and old rows predate the feature.
 */
const bindingsOf = (input) => {
  const source = record(input);
  if (!source) return {};

  const out = {};

  for (const [token, raw] of Object.entries(source)) {
    const entry = record(raw);
    if (!entry) continue;

    if (entry.kind === 'static' && typeof entry.value === 'string') {
      out[token] = { kind: 'static', value: entry.value };
      continue;
    }

    if (entry.kind === 'contact' && (entry.field === 'name' || entry.field === 'waId')) {
      out[token] = {
        kind: 'contact',
        field: entry.field,
        ...(typeof entry.fallback === 'string' ? { fallback: entry.fallback } : {}),
      };
    }
  }

  return out;
};

/** Everything that would send an empty `{{n}}` to a customer. */
const problemsInBindings = (tokens, bindings) => {
  const problems = [];

  for (const token of tokens) {
    const binding = bindings[token];

    if (!binding) {
      problems.push(`Choose a value for {{${token}}}.`);
      continue;
    }

    if (binding.kind === 'static' && !binding.value.trim()) {
      problems.push(`Fill in {{${token}}}.`);
    }

    // A name is optional on every contact and Meta rejects an empty parameter,
    // so the fallback is the only thing between a nameless contact and a failed
    // send. Asking for it is cheaper than silently inventing one.
    if (binding.kind === 'contact' && binding.field === 'name' && !binding.fallback?.trim()) {
      problems.push(`Give {{${token}}} a fallback for contacts with no saved name.`);
    }
  }

  return problems;
};

/** The campaign's answers for URL buttons that carry a variable. */
const buttonUrlsOf = (input) => {
  const source = record(input);
  if (!source) return {};

  const out = {};

  for (const [key, raw] of Object.entries(source)) {
    if (typeof raw !== 'string') continue;

    const value = raw.trim();
    if (value) out[String(key)] = value.slice(0, 2000);
  }

  return out;
};

// ── The audience rule ───────────────────────────────────────────────────────

const audienceWhere = (tags) => ({
  phone: { not: '' },
  ...(tags.length > 0 ? { tags: { hasSome: tags } } : {}),
});

// ── Reads ───────────────────────────────────────────────────────────────────

/**
 * What the create panel needs: approved templates with the fields a send
 * fills, the tags contacts carry, and whether the number can send at all.
 */
const options = async () => {
  const [catalogue, tagRows, account] = await Promise.all([
    // The cached read: the Templates screen already owns the Meta round trip,
    // and a minute-old catalogue is what the form is choosing from.
    templateLibrary.list({ refresh: false }).catch(() => ({ templates: [] })),
    prisma
      .$queryRaw`SELECT DISTINCT unnest(tags) AS tag FROM whatsapp_contacts ORDER BY tag`
      .catch(() => []),
    wa.getAccount().catch(() => null),
  ]);

  return {
    templates: (catalogue.templates || [])
      .filter((row) => row.status === 'APPROVED')
      .map((row) => ({
        id: row.id,
        name: row.name,
        language: row.language,
        category: row.category,
        shape: templateSend.shapeOf(row.components),
      })),
    tags: tagRows.map((row) => row.tag).filter(Boolean),
    channel: {
      connected: wa.canSend(account),
      display: account?.display_phone_number || account?.verified_name || null,
      phoneNumberId: account?.phone_number_id || null,
    },
  };
};

/**
 * The audience, measured now. Never cached and never the client's number: the
 * count on screen has to be the list that will actually be sent to.
 */
const audience = async (tags) => {
  const where = audienceWhere(tags);

  const [total, sample] = await Promise.all([
    prisma.whatsAppContact.count({ where }),
    prisma.whatsAppContact.findMany({
      where,
      take: 5,
      orderBy: { created_at: 'asc' },
      select: { name: true, phone: true },
    }),
  ]);

  return {
    total,
    sample: sample.map((row) => ({
      profileName: row.name || null,
      waId: row.phone,
      phoneDisplay: row.phone,
    })),
  };
};

/** A campaign as the browser sees it. */
const campaignView = (row) => ({
  id: row.id,
  name: row.name,
  status: VIEW_STATUS[row.status] || 'DRAFT',
  template: {
    id: row.template?.id || row.template_id,
    name: row.template?.name || row.template_name || '',
    language: row.template?.language || row.template_language || '',
    category: row.template?.category || row.template_category || '',
  },
  audienceSource: row.audience_source === 'list' ? 'LIST' : 'SEGMENT',
  audienceTags: Array.isArray(row.audience_tags) ? row.audience_tags : [],
  variables: bindingsOf(row.variables),
  buttonUrls: buttonUrlsOf(row.button_urls),
  optInConfirmed: Boolean(row.opt_in_confirmed),
  scheduledAt: iso(row.scheduled_at),
  startedAt: iso(row.started_at),
  completedAt: iso(row.finished_at),
  counts: {
    total: row.recipients || 0,
    sent: row.sent || 0,
    failed: row.failed || 0,
    skipped: row.skipped || 0,
  },
  // All five keys, zero-filled: a missing key is an `undefined` on screen and a
  // zero is not.
  insights: {
    QUEUED: row.queued || 0,
    SENT: row.sent || 0,
    DELIVERED: row.delivered || 0,
    READ: row.read_count || 0,
    FAILED: row.failed || 0,
  },
  createdAt: iso(row.created_at),
});

/** One recipient as the detail table draws it. */
const recipientView = (row) => ({
  id: row.id,
  waId: row.phone,
  contactName: row.name || null,
  email: row.email || null,
  externalId: row.external_id || null,
  status: RECIPIENT_STATUS[row.status] || 'PENDING',
  errorReason: row.error || null,
  delivery: DELIVERY[row.status] || null,
  sentAt: iso(row.sent_at),
  deliveredAt: iso(row.delivered_at),
  readAt: iso(row.read_at),
});

const list = async ({ status } = {}) => {
  const stored = status ? STORED_STATUS[String(status).toUpperCase()] : null;

  const rows = await prisma.whatsAppCampaign.findMany({
    where: { ...(stored ? { status: stored } : {}) },
    orderBy: { created_at: 'desc' },
    take: 100,
    include: { template: true },
  });

  return { campaigns: rows.map(campaignView) };
};

const dispatch = async (id) => {
  const campaign = await prisma.whatsAppCampaign.findUnique({
    where: { id },
    include: { template: true },
  });

  if (!campaign) throw new CampaignError('That campaign does not exist.', { status: 404, code: 'NOT_FOUND' });

  return campaign;
};

const detail = async (id, cursor) => {
  const campaign = await dispatch(id);

  const [counters, page] = await Promise.all([
    runner.countersOf(id),
    prisma.whatsAppCampaignRecipient.findMany({
      where: { campaign_id: id },
      // Newest first. A number added to a campaign is appended at the end of
      // the chronological list, so an ascending first page hid it behind
      // "Load more" — the count rose while the table looked unchanged.
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: RECIPIENT_PAGE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
  ]);

  const items = page.slice(0, RECIPIENT_PAGE).map(recipientView);

  return {
    campaign: campaignView({ ...campaign, ...counters, template: campaign.template }),
    recipients: {
      items,
      nextCursor: page.length > RECIPIENT_PAGE ? items[items.length - 1]?.id ?? null : null,
    },
  };
};

// ── Writes ──────────────────────────────────────────────────────────────────

/** Refuses anything Meta would refuse, before a row is written. */
const checkAddresses = (shape, bindings, buttonUrls) => {
  const problems = [
    ...problemsInBindings(shape.tokens, bindings),
    // The token loop passes because every token has a placeholder; what is
    // left is exactly the URL buttons that still need an address.
    ...templateSend.problemsIn({
      shape,
      values: Object.fromEntries(shape.tokens.map((token) => [token, 'x'])),
      buttonUrls,
    }),
  ];

  if (problems.length > 0) {
    throw new CampaignError(problems.join(' '), {
      status: 400,
      code: 'TEMPLATE_VARIABLES_INVALID',
      problems,
    });
  }
};

const create = async (body = {}) => {
  const template = await prisma.whatsAppTemplate.findUnique({
    where: { id: String(body.templateId || body.template_id || '') },
    select: {
      id: true,
      name: true,
      language: true,
      category: true,
      status: true,
      components: true,
    },
  });

  if (!template) throw new CampaignError('That template does not exist.', { status: 404, code: 'NOT_FOUND' });

  if (template.status !== 'APPROVED') {
    throw new CampaignError(`“${template.name}” is not approved by Meta yet, so it cannot be sent.`, {
      status: 409,
      code: 'TEMPLATE_NOT_APPROVED',
    });
  }

  const name = String(body.name || '').trim();
  if (!name) throw new CampaignError('Give this campaign a name.', { status: 400, code: 'NAME_REQUIRED' });

  const shape = templateSend.shapeOf(template.components);
  const bindings = bindingsOf(body.variables);
  const buttonUrls = buttonUrlsOf(body.buttonUrls);

  checkAddresses(shape, bindings, buttonUrls);

  if (template.category === 'MARKETING' && body.optInConfirmed !== true) {
    throw new CampaignError(
      'Confirm that these contacts agreed to receive marketing messages.',
      { status: 400, code: 'OPT_IN_REQUIRED' },
    );
  }

  const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;

  if (scheduledAt && scheduledAt.getTime() <= Date.now()) {
    throw new CampaignError('A schedule has to be in the future.', {
      status: 400,
      code: 'SCHEDULE_IN_PAST',
    });
  }

  const rows = Array.isArray(body.recipients) ? body.recipients : [];

  // A list is what the form sends, so its presence picks the source; an older
  // client that sends neither keeps the tag behaviour it was written for.
  const audienceSource = String(body.audienceSource || '').toUpperCase() === 'LIST' || rows.length > 0
    ? 'list'
    : 'segment';

  if (audienceSource === 'segment' && rows.length > 0) {
    throw new CampaignError(
      'A campaign sends to one audience: a list of numbers or the contacts carrying its tags, never both.',
      { status: 400, code: 'RECIPIENTS_NOT_FOR_SEGMENT' },
    );
  }

  if (audienceSource === 'list' && rows.length === 0) {
    throw new CampaignError("Add at least one phone number to this campaign's list.", {
      status: 400,
      code: 'NO_RECIPIENTS',
    });
  }

  const tags = audienceSource === 'segment'
    ? (Array.isArray(body.audienceTags) ? body.audienceTags : []).map((tag) => String(tag).trim()).filter(Boolean)
    : [];

  const row = await prisma.whatsAppCampaign.create({
    data: {
      name,
      template_id: template.id,
      template_name: template.name,
      template_language: template.language,
      template_category: template.category,
      audience_source: audienceSource.toUpperCase(),
      audience_tags: tags,
      // The old single-tag column keeps the first tag, so a campaign written
      // here is still readable by anything that predates the list.
      audience_tag: tags[0] || '',
      variables: bindings,
      button_urls: buttonUrls,
      opt_in_confirmed: body.optInConfirmed === true,
      ...(scheduledAt ? { scheduled_at: scheduledAt, status: 'scheduled' } : {}),
    },
    include: { template: true },
  });

  if (audienceSource !== 'list') return { campaign: campaignView(row) };

  try {
    const recipients = await ingest(row.id, rows);

    if (recipients.added === 0) {
      throw new CampaignError(describeEmptyImport(recipients), {
        status: 400,
        code: 'NO_VALID_RECIPIENTS',
      });
    }

    const saved = await dispatch(row.id);

    return { campaign: campaignView(saved), recipients };
  } catch (error) {
    await prisma.whatsAppCampaign.delete({ where: { id: row.id } }).catch(() => undefined);
    throw error;
  }
};

const update = async (id, body = {}) => {
  const current = await mustEditable(id);
  const shape = templateSend.shapeOf(current.template?.components);
  const data = {};

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) throw new CampaignError('Give this campaign a name.', { status: 400, code: 'NAME_REQUIRED' });
    data.name = name;
  }

  if (body.audienceSource !== undefined) {
    const next = String(body.audienceSource).toUpperCase() === 'LIST' ? 'list' : 'segment';

    if (next !== current.audience_source) {
      if (next === 'segment') {
        const rows = await prisma.whatsAppCampaignRecipient.count({ where: { campaign_id: id } });

        if (rows > 0) {
          throw new CampaignError(
            'This campaign already has a list of numbers. Remove them before switching it to contact tags.',
            { status: 409, code: 'AUDIENCE_HAS_RECIPIENTS' },
          );
        }

        data.audience_tags = tagsOf(body.audienceTags ?? current.audience_tags);
        data.audience_tag = data.audience_tags[0] || '';
      } else {
        // A tag list means nothing once the audience is an explicit list.
        data.audience_tags = [];
        data.audience_tag = '';
      }

      data.audience_source = next.toUpperCase();
    }
  } else if (body.audienceTags !== undefined && current.audience_source === 'segment') {
    data.audience_tags = tagsOf(body.audienceTags);
    data.audience_tag = data.audience_tags[0] || '';
  }

  if (body.variables !== undefined) {
    const bindings = bindingsOf(body.variables);
    const problems = problemsInBindings(shape.tokens, bindings);

    if (problems.length > 0) {
      throw new CampaignError(problems.join(' '), {
        status: 400,
        code: 'TEMPLATE_VARIABLES_INVALID',
        problems,
      });
    }

    data.variables = bindings;
  }

  if (body.buttonUrls !== undefined) {
    const buttonUrls = buttonUrlsOf(body.buttonUrls);
    const problems = templateSend.problemsIn({
      shape,
      values: Object.fromEntries(shape.tokens.map((token) => [token, 'x'])),
      buttonUrls,
    });

    if (problems.length > 0) {
      throw new CampaignError(problems.join(' '), {
        status: 400,
        code: 'TEMPLATE_VARIABLES_INVALID',
        problems,
      });
    }

    data.button_urls = buttonUrls;
  }

  if (body.optInConfirmed !== undefined) data.opt_in_confirmed = body.optInConfirmed === true;

  if (body.scheduledAt !== undefined) {
    if (body.scheduledAt === null) {
      data.scheduled_at = null;
      data.status = 'draft';
    } else {
      const scheduledAt = new Date(body.scheduledAt);

      if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
        throw new CampaignError('A schedule has to be in the future.', {
          status: 400,
          code: 'SCHEDULE_IN_PAST',
        });
      }

      data.scheduled_at = scheduledAt;
      data.status = 'scheduled';
    }
  }

  const row = await prisma.whatsAppCampaign.update({ where: { id }, data, include: { template: true } });

  return { campaign: campaignView(row) };
};

const remove = async (id) => {
  await mustEditable(id);
  await prisma.whatsAppCampaign.delete({ where: { id } });
  return { deleted: true };
};

// ── The recipient list ──────────────────────────────────────────────────────

/**
 * Add numbers, by hand or from a spreadsheet.
 *
 * Duplicates are removed here rather than at send time: a number that already
 * has a row would be sent twice, and a message a customer receives twice is a
 * message they report. What was dropped comes back in the report so the screen
 * can say so out loud.
 */
const addRecipients = async (id, rows) => {
  const current = await mustRecipientList(id);

  const recipients = await ingest(id, Array.isArray(rows) ? rows : []);
  const saved = await dispatch(current.id);

  return { campaign: campaignView(saved), recipients };
};

/** A number added by mistake is removed as easily, until the send starts. */
const removeRecipient = async (id, recipientId) => {
  await mustRecipientList(id);

  const removed = await prisma.whatsAppCampaignRecipient.deleteMany({
    where: { id: recipientId, campaign_id: id, status: { in: ['queued', 'sending'] } },
  });

  if (removed.count === 0) {
    throw new CampaignError('That recipient is not waiting to be sent, so it cannot be removed.', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }

  const total = await syncTotal(id);
  const saved = await dispatch(id);

  return { campaign: campaignView(saved), recipients: { total } };
};

/**
 * Normalise the rows, upsert their contacts, and write one recipient per
 * number. Returns what landed and what did not.
 */
const ingest = async (campaignId, rows) => {
  const { entries, duplicates, invalid } = normaliseRecipients(rows);

  const existing = await prisma.whatsAppCampaignRecipient.findMany({
    where: { campaign_id: campaignId },
    select: { phone: true },
  });

  const present = new Set(existing.map((row) => row.phone));
  const already = entries.filter((entry) => present.has(entry.waId));
  const fresh = entries.filter((entry) => !present.has(entry.waId));

  const duplicateReport = {
    count: duplicates.count + already.length,
    phones: [...duplicates.phones, ...already.map((entry) => entry.waId)].slice(0, REPORT_SAMPLE),
  };

  if (fresh.length === 0) {
    return { added: 0, total: existing.length, duplicates: duplicateReport, invalid };
  }

  // One statement whether the number has written to us before or not; the
  // unique key decides, so nothing is read just to be written back.
  await prisma.whatsAppContact.createMany({
    data: fresh.map((entry) => ({
      phone: entry.waId,
      name: entry.name || '',
      email: entry.email,
      external_id: entry.externalId,
    })),
    skipDuplicates: true,
  });

  const contacts = await prisma.whatsAppContact.findMany({
    where: { phone: { in: fresh.map((entry) => entry.waId) } },
    select: { id: true, phone: true, name: true, email: true, external_id: true },
  });

  const byPhone = new Map(contacts.map((contact) => [contact.phone, contact]));

  // A known contact keeps what it has: the name came from the customer's own
  // profile, which outranks a spreadsheet column. Only blanks are filled.
  const fills = fresh.flatMap((entry) => {
    const contact = byPhone.get(entry.waId);
    if (!contact) return [];

    const data = {};
    if (!contact.name && entry.name) data.name = entry.name;
    if (!contact.email && entry.email) data.email = entry.email;
    if (!contact.external_id && entry.externalId) data.external_id = entry.externalId;

    return Object.keys(data).length > 0
      ? [prisma.whatsAppContact.update({ where: { id: contact.id }, data })]
      : [];
  });

  if (fills.length > 0) await prisma.$transaction(fills);

  const created = await prisma.whatsAppCampaignRecipient.createMany({
    data: fresh.flatMap((entry) => {
      const contact = byPhone.get(entry.waId);
      if (!contact) return [];

      return [{
        campaign_id: campaignId,
        contact_id: contact.id,
        phone: entry.waId,
        // The contact wins a name it already had; the sheet supplies the rest.
        name: contact.name || entry.name || '',
        email: contact.email || entry.email || '',
        external_id: contact.external_id || entry.externalId || '',
      }];
    }),
    skipDuplicates: true,
  });

  const total = await syncTotal(campaignId);

  return { added: created.count, total, duplicates: duplicateReport, invalid };
};

// ── Lifecycle ───────────────────────────────────────────────────────────────

const start = async (id) => {
  const campaign = await dispatch(id);

  // The runner's begin() is the lock: only a campaign that is not already
  // running can be claimed, and the same call queues a tag audience.
  if (campaign.status === 'sending' || campaign.status === 'paused') {
    throw new CampaignError('This campaign has already started.', {
      status: 409,
      code: 'CAMPAIGN_LOCKED',
    });
  }

  if (campaign.status === 'cancelled') {
    throw new CampaignError('This campaign was cancelled; duplicate it to send again.', {
      status: 409,
      code: 'CAMPAIGN_LOCKED',
    });
  }

  if (campaign.audience_source === 'list') {
    const recipients = await prisma.whatsAppCampaignRecipient.count({ where: { campaign_id: id } });

    if (recipients === 0) {
      throw new CampaignError('Add at least one phone number to this campaign before starting it.', {
        status: 400,
        code: 'NO_RECIPIENTS',
      });
    }
  }

  await runner.retry(id).catch(() => undefined);
  await runner.begin(id);

  return detail(id);
};

const pause = async (id) => {
  await dispatch(id);

  const paused = await runner.pause(id);

  if (!paused.paused) {
    throw new CampaignError('Only a running campaign can be paused.', {
      status: 409,
      code: 'CAMPAIGN_LOCKED',
    });
  }

  return detail(id);
};

const resume = async (id) => {
  await dispatch(id);

  const resumed = await runner.resume(id);

  if (!resumed.resumed) {
    throw new CampaignError('Only a paused campaign can be resumed.', {
      status: 409,
      code: 'CAMPAIGN_LOCKED',
    });
  }

  return detail(id);
};

/**
 * Stops a campaign for good. A draft is simply marked cancelled; a run has its
 * waiting rows skipped — a different outcome from failed, because the operator
 * chose it.
 */
const cancel = async (id) => {
  const campaign = await dispatch(id);

  if (!['draft', 'scheduled', 'sending', 'paused'].includes(campaign.status)) {
    throw new CampaignError('This campaign has already finished.', {
      status: 409,
      code: 'CAMPAIGN_LOCKED',
    });
  }

  if (campaign.status === 'sending' || campaign.status === 'paused') {
    await runner.cancel(id);
  } else {
    // A draft's list has nothing in flight, but its rows still stop being
    // "waiting": skipped is how a cancelled number reads.
    await prisma.whatsAppCampaignRecipient.updateMany({
      where: { campaign_id: id, status: { in: ['queued', 'sending'] } },
      data: { status: 'skipped', error: 'The campaign was cancelled.' },
    });

    await prisma.whatsAppCampaign.update({
      where: { id },
      data: { status: 'cancelled', finished_at: new Date() },
    });

    await runner.countersOf(id).then((counters) => (
      prisma.whatsAppCampaign.update({ where: { id }, data: counters })
    )).catch(() => undefined);
  }

  return detail(id);
};

/**
 * One real send to one number. Deliberately writes no recipient: a test is not
 * part of the audience, and counting it would overstate the campaign.
 */
const test = async (id, to) => {
  const campaign = await dispatch(id);

  if (!campaign.template) {
    throw new CampaignError('Attach a template before sending a test.', {
      status: 400,
      code: 'TEMPLATE_REQUIRED',
    });
  }

  const account = await wa.getAccount();
  if (!wa.canSend(account)) {
    throw new CampaignError('Connect a WhatsApp number before sending a test.', {
      status: 409,
      code: 'WHATSAPP_NOT_CONNECTED',
    });
  }

  const phone = normaliseWaId(String(to || ''));
  if (!phone) {
    throw new CampaignError('Write the number in digits with its country code, for example 919876543210.', {
      status: 400,
      code: 'INVALID_PHONE',
    });
  }

  const shape = templateSend.shapeOf(campaign.template.components);

  const headerImage = campaign.template.header_media_path
    ? await templateLibrary.mediaUrl(campaign.template.id).then((answer) => answer.url).catch(() => null)
    : null;

  const values = Array.isArray(campaign.template.variables) && campaign.template.variables.length
    ? campaign.template.variables
    : shape.tokens;

  const bindings = bindingsOf(campaign.variables);
  const params = values.map((token) => {
    const binding = bindings[token];

    if (!binding) return 'there';
    if (binding.kind === 'static') return String(binding.value ?? '').trim();
    return binding.field === 'waId' ? phone : String(binding.fallback ?? '').trim() || 'there';
  });

  const metaId = await wa.sendTemplate(
    account,
    phone,
    campaign.template,
    params,
    { headerImage, buttonUrls: buttonUrlsOf(campaign.button_urls) },
  );

  return { messageId: metaId || null };
};

/** The report the PRD asks for, in the shape a spreadsheet opens. */
const recipientsCsv = async (id) => {
  await dispatch(id);

  const rows = await prisma.whatsAppCampaignRecipient.findMany({
    where: { campaign_id: id },
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
  });

  const lines = [
    'wa_id,name,status,error,sent_at,delivered_at,read_at',
    ...rows.map((row) => [
      row.phone,
      row.name || '',
      RECIPIENT_STATUS[row.status] || 'PENDING',
      row.error || '',
      iso(row.sent_at) || '',
      iso(row.delivered_at) || '',
      iso(row.read_at) || '',
    ].map(csvCell).join(',')),
  ];

  return `${lines.join('\r\n')}\r\n`;
};

// ── Guards ──────────────────────────────────────────────────────────────────

const mustEditable = async (id) => {
  const campaign = await dispatch(id);

  if (campaign.status !== 'draft' && campaign.status !== 'scheduled') {
    throw new CampaignError('A campaign that has started cannot be edited. Pause or cancel it instead.', {
      status: 409,
      code: 'CAMPAIGN_LOCKED',
    });
  }

  return campaign;
};

/** Only a list campaign carries numbers, and only until it starts. */
const mustRecipientList = async (id) => {
  const campaign = await mustEditable(id);

  if (campaign.audience_source !== 'list') {
    throw new CampaignError(
      'This campaign sends to the contacts carrying its tags. Edit it and switch the audience to a list to add numbers.',
      { status: 409, code: 'AUDIENCE_IS_SEGMENT' },
    );
  }

  return campaign;
};

/** The audience size, written onto the row the list and the report read. */
const syncTotal = async (campaignId) => {
  const total = await prisma.whatsAppCampaignRecipient.count({ where: { campaign_id: campaignId } });

  await prisma.whatsAppCampaign.update({ where: { id: campaignId }, data: { recipients: total } });

  return total;
};

// ── Turning rows into numbers ───────────────────────────────────────────────

/**
 * `+91 98765 43210` → `919876543210`.
 *
 * A leading `00` is the international prefix in most of the world and a single
 * leading `0` is a national trunk prefix, so both are dropped: keeping them
 * would address a number that does not exist. Nothing else is guessed — a
 * number without its country code is the workspace's to correct, because
 * inventing a country would send a real message to a stranger.
 */
function normaliseWaId(raw) {
  const compact = String(raw || '').trim().replace(/[\s()\-.\u00a0]/g, '');

  if (!/^\+?\d[\d\s()\-.]*$/.test(compact)) return null;

  let digits = compact.replace(/\D/g, '');

  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.replace(/^0+/, '');

  if (digits.length < 6 || digits.length > 15) return null;

  return digits;
}

function text(value) {
  const trimmed = String(value ?? '').trim();

  return trimmed.length > 0 ? trimmed : null;
}

/** Tag chips arrive as an array of strings; anything else is dropped. */
function tagsOf(input) {
  return (Array.isArray(input) ? input : []).map((tag) => String(tag).trim()).filter(Boolean);
}

/**
 * Normalise, reject what cannot send, and fold repeated numbers into one row.
 * `entries` is ordered as the sheet was, because the send follows the list.
 */
function normaliseRecipients(rows) {
  const entries = [];
  const byWaId = new Map();
  const duplicates = [];
  const invalid = [];

  for (const row of Array.isArray(rows) ? rows : []) {
    const phone = String(row?.phone ?? '').trim();

    if (phone.length === 0) {
      invalid.push({ phone, reason: 'The row has no phone number.' });
      continue;
    }

    const waId = normaliseWaId(phone);

    if (!waId) {
      invalid.push({
        phone,
        reason: 'Not a usable number. Write it in digits with the country code, for example 919876543210.',
      });
      continue;
    }

    const seen = byWaId.get(waId);

    if (seen) {
      // The number is dropped; the columns it brought are not.
      seen.name ??= text(row.name);
      seen.email ??= text(row.email);
      seen.externalId ??= text(row.identity);
      duplicates.push(waId);
      continue;
    }

    const entry = {
      waId,
      name: text(row.name),
      email: text(row.email),
      externalId: text(row.identity),
      phoneDisplay: phone,
    };

    byWaId.set(waId, entry);
    entries.push(entry);
  }

  return {
    entries,
    duplicates: { count: duplicates.length, phones: duplicates.slice(0, REPORT_SAMPLE) },
    invalid: { count: invalid.length, rows: invalid.slice(0, REPORT_SAMPLE) },
  };
}

/** Why an import landed nothing, in the order that helps most. */
function describeEmptyImport(report) {
  const reasons = [];

  if (report.duplicates.count > 0) reasons.push(`${report.duplicates.count} already in this campaign`);
  if (report.invalid.count > 0) reasons.push(`${report.invalid.count} without a usable number`);

  return `No new recipient to add${reasons.length > 0 ? ` — ${reasons.join(', ')}` : ''}.`;
}

/** A quote would break the row; a leading = would be read as a formula. */
function csvCell(value) {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;

  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

module.exports = {
  CampaignError,
  options,
  audience,
  list,
  detail,
  create,
  update,
  remove,
  addRecipients,
  removeRecipient,
  start,
  pause,
  resume,
  cancel,
  test,
  recipientsCsv,
};
