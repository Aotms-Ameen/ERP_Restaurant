// The campaign runner.
//
// The route that used to live here pushed up to 500 Graph calls inside one HTTP
// request and wrote its counters once, at the end. A deploy, a timeout or a
// closed laptop lost the rest of the run, the screen could not say who had
// failed, and there was no way to stop it.
//
// So the work moved here: `begin()` writes one row per contact and returns,
// then this module drains those rows in batches, paces itself, retries a
// failure three times, and recomputes the summary from the rows it actually
// wrote. Nothing in this file trusts a counter it did not just derive.
//
// The claim is still safe with several API instances: every claim is an
// `updateMany` that only matches rows still `queued`, the `inflight` Set stops
// the same process from draining a campaign twice, and a shared-state lease
// (`job:wa-campaign:<id>`) stops two instances from draining the same campaign
// at once. The periodic scheduler ticks and boot recovery run under their own
// lease, so only one instance fires them per interval.

const prisma = require('../config/prisma');
const sharedState = require('../utils/sharedState');
const jobLease = require('../utils/jobLease');
const wa = require('./whatsappService');
const templateLibrary = require('./whatsappTemplateLibrary');
const templateSend = require('./whatsappTemplateSend');

/** A recipient is tried this many times before it is called failed. */
const MAX_ATTEMPTS = 3;
/** Meta's own cap complaint for a number sending too fast. */
const RATE_LIMIT_CODES = new Set([4, 130429, 131048, 131056]);
/** Nobody should be punished for a contact list of 100 000 rows. */
const MAX_AUDIENCE = 5000;
/** A `sending` row this old is assumed dead: its request never answered. */
const STALE_CLAIM_MS = 15 * 60 * 1000;

const inflight = new Set();

/** A campaign drain holds this lease; renewed each batch, expires on crash. */
const CAMPAIGN_LEASE_MS = 90 * 1000;
const campaignLease = (campaignId) => `job:wa-campaign:${campaignId}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One recipient's values, in the order `template.variables` lists them.
 *
 * A campaign stores a binding per token — the same text for everyone, or a
 * field read from the recipient. A campaign written before bindings existed
 * stores none, and keeps the behaviour it was written for: {{phone}} is the
 * number, every other placeholder is the recipient's name.
 */
const paramsFor = (campaign, template, recipient) => {
  const shape = templateSend.shapeOf(template?.components);
  const tokens = Array.isArray(template?.variables) && template.variables.length
    ? template.variables
    : shape.tokens;
  const bindings = campaign?.variables && typeof campaign.variables === 'object' && !Array.isArray(campaign.variables)
    ? campaign.variables
    : {};
  const name = String(recipient.name || '').trim();

  return tokens.map((token) => {
    const binding = bindings[token];

    if (!binding || typeof binding !== 'object') {
      const key = String(token || '').toLowerCase();
      return key === 'phone' || key === 'mobile' ? recipient.phone || '' : name || 'there';
    }

    if (binding.kind === 'static') return String(binding.value ?? '').trim();
    if (binding.field === 'waId') return recipient.phone || '';

    return name || String(binding.fallback ?? '').trim();
  });
};

const isRateLimited = (err) => Number(err?.httpStatus) === 429 || RATE_LIMIT_CODES.has(Number(err?.metaCode));

const isRetryable = (err) => Boolean(err?.transport)
  || err?.code === 'META_UNREACHABLE'
  || isRateLimited(err)
  || Number(err?.httpStatus) >= 500;

/** Everything the list screen draws, derived from the rows themselves. */
const countersOf = async (campaignId) => {
  const groups = await prisma.whatsAppCampaignRecipient.groupBy({
    by: ['status'],
    where: { campaign_id: campaignId },
    _count: { _all: true },
  });

  const of = (names) => groups
    .filter((group) => names.includes(group.status))
    .reduce((total, group) => total + group._count._all, 0);

  return {
    recipients: groups.reduce((total, group) => total + group._count._all, 0),
    queued: of(['queued', 'sending']),
    // Accepted by Meta, whether or not a receipt has come back yet.
    sent: of(['sent', 'delivered', 'read']),
    // Confirmed by a receipt. Zero right after a send is normal.
    delivered: of(['delivered', 'read']),
    read_count: of(['read']),
    failed: of(['failed']),
    skipped: of(['skipped']),
  };
};

/** Writes the derived counters back so the list screen needs no aggregate. */
const syncCounters = async (campaignId, extra = {}) => {
  const counters = await countersOf(campaignId);
  await prisma.whatsAppCampaign.update({ where: { id: campaignId }, data: { ...counters, ...extra } });
  return counters;
};

/**
 * Takes up to `size` queued rows for this campaign.
 *
 * The update re-states `status: 'queued'` so a row claimed by another worker
 * (or cancelled mid-claim) is not taken twice; only the rows that actually
 * moved are returned.
 */
const claim = async (campaignId, size) => {
  const picked = await prisma.whatsAppCampaignRecipient.findMany({
    where: { campaign_id: campaignId, status: 'queued' },
    orderBy: { created_at: 'asc' },
    take: Math.max(1, size),
    select: { id: true },
  });
  if (!picked.length) return [];

  const ids = picked.map((row) => row.id);
  await prisma.whatsAppCampaignRecipient.updateMany({
    where: { id: { in: ids }, status: 'queued' },
    data: { status: 'sending', attempts: { increment: 1 } },
  });

  return prisma.whatsAppCampaignRecipient.findMany({ where: { id: { in: ids }, status: 'sending' } });
};

/**
 * The contacts a tag campaign reaches. A campaign saved before tags were a
 * list still carries its single `audience_tag`, so both shapes answer here.
 */
const audienceWhere = (campaign) => {
  const tags = Array.isArray(campaign?.audience_tags) && campaign.audience_tags.length > 0
    ? campaign.audience_tags
    : (campaign?.audience_tag ? [campaign.audience_tag] : {});

  return {
    phone: { not: '' },
    ...(Array.isArray(tags) ? { tags: { hasSome: tags } } : {}),
  };
};

/**
 * Turns the campaign's audience into rows. Idempotent: the (campaign, contact)
 * unique index plus skipDuplicates means calling this twice queues nobody
 * twice, which is what makes "send again" mean "retry what failed".
 *
 * A list campaign already holds its rows — they were written when the numbers
 * were imported — so nothing is added here and the list is never widened by a
 * contact that happens to carry a tag.
 */
const enqueue = async (campaign) => {
  if (campaign.audience_source === 'list') {
    const audience = await prisma.whatsAppCampaignRecipient.count({
      where: { campaign_id: campaign.id },
    });

    return { added: 0, audience, truncated: false };
  }

  const contacts = await prisma.whatsAppContact.findMany({
    where: audienceWhere(campaign),
    orderBy: { created_at: 'asc' },
    take: MAX_AUDIENCE,
    select: { id: true, phone: true, name: true },
  });

  if (!contacts.length) return { added: 0, audience: 0, truncated: false };

  const created = await prisma.whatsAppCampaignRecipient.createMany({
    data: contacts.map((contact) => ({
      campaign_id: campaign.id,
      contact_id: contact.id,
      phone: contact.phone,
      name: contact.name || '',
    })),
    skipDuplicates: true,
  });

  return { added: created.count, audience: contacts.length, truncated: contacts.length >= MAX_AUDIENCE };
};

/** What the screen shows before anything is written. */
const preview = async (campaign) => {
  const [audience, alreadyQueued, account] = await Promise.all([
    campaign.audience_source === 'list'
      ? prisma.whatsAppCampaignRecipient.count({ where: { campaign_id: campaign.id } })
      : prisma.whatsAppContact.count({ where: audienceWhere(campaign) }),
    prisma.whatsAppCampaignRecipient.count({ where: { campaign_id: campaign.id } }),
    wa.getAccount(),
  ]);

  return {
    audience: Math.min(audience, MAX_AUDIENCE),
    truncated: audience > MAX_AUDIENCE,
    already_queued: alreadyQueued,
    connected: wa.canSend(account),
    template_status: campaign.template?.status || null,
    // Meta refuses a rejected template outright; a template still in review is
    // only refused until the verdict lands, so it is a warning rather than a
    // block.
    warning: campaign.template && campaign.template.status === 'REJECTED'
      ? 'Meta rejected this template, so every send will fail until it is fixed'
      : campaign.template && campaign.template.status !== 'APPROVED'
        ? 'This template is not approved yet — Meta may refuse every send'
        : null,
  };
};

/**
 * Drains one campaign until it has no queued rows left.
 *
 * Resolves to a small report so a route (or a log line) can say what happened,
 * but the caller never waits on it: `begin` starts it and returns.
 */
const run = async (campaignId) => {
  if (inflight.has(campaignId)) return { alreadyRunning: true };
  inflight.add(campaignId);

  // Another instance may already be draining this campaign. Its lease expires
  // within CAMPAIGN_LEASE_MS if it crashes, after which a tick takes over.
  let leaseToken = null;
  try {
    leaseToken = await sharedState.acquireLease(campaignLease(campaignId), CAMPAIGN_LEASE_MS);
  } catch (err) {
    console.error('[WhatsAppCampaign] Could not acquire campaign lease:', err.message);
  }
  if (!leaseToken) {
    inflight.delete(campaignId);
    return { alreadyRunning: true };
  }

  const renewLease = async () => {
    try {
      await sharedState.renewLease(campaignLease(campaignId), leaseToken, CAMPAIGN_LEASE_MS);
    } catch (err) {
      console.error('[WhatsAppCampaign] Campaign lease renew failed:', err.message);
    }
  };

  let lastError = null;

  try {
    const campaign = await prisma.whatsAppCampaign.findUnique({
      where: { id: campaignId },
      include: { template: true },
    });

    if (!campaign) return { missing: true };
    if (!campaign.template) {
      await prisma.whatsAppCampaign.update({
        where: { id: campaignId },
        data: { status: 'failed', last_error: 'No template is attached to this campaign', finished_at: new Date() },
      });
      return { missingTemplate: true };
    }

    const account = await wa.getAccount();
    if (!wa.canSend(account)) {
      await prisma.whatsAppCampaign.update({
        where: { id: campaignId },
        data: {
          status: 'failed',
          last_error: 'WhatsApp is not connected, so nothing was sent',
          finished_at: new Date(),
        },
      });
      await syncCounters(campaignId);
      return { notConnected: true };
    }

    let pace = Math.max(1, Number(campaign.rating_per_s) || 10);
    const batchSize = Math.max(1, Number(campaign.batch_size) || 25);

    // An image header is owed the stored sample on every send, and a signed
    // link outlives the loop only briefly, so it is minted once here.
    const headerImage = campaign.template.header_media_path
      ? await templateLibrary.mediaUrl(campaign.template.id).then((answer) => answer.url).catch(() => null)
      : null;

    // The campaign's own answers for URL buttons that carry a variable; a
    // button whose address is fixed in the template ignores this.
    const buttonUrls = campaign.button_urls && typeof campaign.button_urls === 'object' && !Array.isArray(campaign.button_urls)
      ? campaign.button_urls
      : {};

    for (;;) {
      // Keep the lease alive across pauses; a slow batch must not let another
      // instance decide this drain was abandoned.
      await renewLease();

      // A pause or a stop lands between batches: the batch in flight finishes,
      // and nothing new is claimed after it.
      const current = await prisma.whatsAppCampaign.findUnique({
        where: { id: campaignId },
        select: { status: true },
      });
      if (current?.status === 'paused' || current?.status === 'cancelled') break;

      const batch = await claim(campaignId, batchSize);
      if (!batch.length) break;

      for (const recipient of batch) {
        try {
          const metaId = await wa.sendTemplate(
            account,
            recipient.phone,
            campaign.template,
            paramsFor(campaign, campaign.template, recipient),
            { headerImage, buttonUrls },
          );
          await prisma.whatsAppCampaignRecipient.update({
            where: { id: recipient.id },
            data: {
              status: 'sent',
              meta_id: metaId || null,
              sent_at: new Date(),
              error: '',
            },
          });
        } catch (err) {
          const message = String(err.message || 'Send failed').slice(0, 400);
          lastError = lastError || message;

          // Meta throttled this number: halve the pace and put the row back so
          // the retry happens slower rather than not at all.
          if (isRateLimited(err)) {
            pace = Math.max(1, Math.floor(pace / 2));
            await prisma.whatsAppCampaignRecipient.update({
              where: { id: recipient.id },
              data: { status: 'queued', error: message },
            });
            continue;
          }

          const retry = isRetryable(err) && recipient.attempts < MAX_ATTEMPTS;
          await prisma.whatsAppCampaignRecipient.update({
            where: { id: recipient.id },
            data: retry ? { status: 'queued', error: message } : { status: 'failed', error: message },
          });
        }
      }

      await syncCounters(campaignId);
      // Never faster than the configured rate, and never slower than a batch
      // per 30 s, so a slow send still finishes.
      const pause = Math.min(30000, Math.round((batch.length / pace) * 1000));
      if (pause > 0) await sleep(pause);
    }

    // Re-read: a cancel that landed mid-run owns the final status.
    const fresh = await prisma.whatsAppCampaign.findUnique({
      where: { id: campaignId },
      select: { status: true, last_error: true },
    });
    const counters = await countersOf(campaignId);

    if (fresh?.status === 'paused') {
      // The queue is kept: resuming picks up exactly the rows still waiting.
      await prisma.whatsAppCampaign.update({
        where: { id: campaignId },
        data: { ...counters, last_error: lastError || fresh.last_error || '' },
      });
      return { paused: true, ...counters };
    }

    if (fresh?.status === 'cancelled') {
      await prisma.whatsAppCampaign.update({
        where: { id: campaignId },
        data: { ...counters, finished_at: new Date(), last_error: lastError || fresh.last_error || '' },
      });
      return { cancelled: true, ...counters };
    }

    const nextStatus = counters.queued > 0
      ? 'sending'
      : counters.sent > 0
        ? 'sent'
        : 'failed';

    await prisma.whatsAppCampaign.update({
      where: { id: campaignId },
      data: {
        ...counters,
        status: nextStatus,
        finished_at: counters.queued > 0 ? null : new Date(),
        last_error: lastError || (counters.sent > 0 ? '' : fresh?.last_error || ''),
      },
    });

    return { status: nextStatus, ...counters };
  } catch (err) {
    console.error('[WhatsAppCampaign] Run failed:', err.message);
    await prisma.whatsAppCampaign.update({
      where: { id: campaignId },
      data: { status: 'failed', last_error: String(err.message || err).slice(0, 400), finished_at: new Date() },
    }).catch(() => {});
    return { failed: true, message: err.message };
  } finally {
    inflight.delete(campaignId);
    try {
      await sharedState.releaseLease(campaignLease(campaignId), leaseToken);
    } catch (err) {
      // The TTL still releases it; a failed release only delays the next run.
      console.error('[WhatsAppCampaign] Could not release campaign lease:', err.message);
    }
  }
};

/** Fire and forget: the route has already answered by the time this matters. */
const drain = (campaignId) => {
  run(campaignId).catch((err) => console.error('[WhatsAppCampaign] Drain failed:', err.message));
};

/**
 * Queues the audience and starts the run.
 * Returns as soon as the rows exist — the Graph calls happen after the answer.
 */
const begin = async (campaignId) => {
  const campaign = await prisma.whatsAppCampaign.findUnique({
    where: { id: campaignId },
    include: { template: true },
  });
  if (!campaign) return { missing: true };

  const queued = await enqueue(campaign);
  const started = await prisma.whatsAppCampaign.update({
    where: { id: campaignId },
    data: {
      status: 'sending',
      started_at: campaign.started_at || new Date(),
      finished_at: null,
      last_error: '',
      recipients: queued.audience || campaign.recipients,
    },
  });

  const counters = await countersOf(campaignId);
  // A campaign whose rows already all failed and were never reset would drain
  // nothing; syncing first keeps the answer truthful.
  await prisma.whatsAppCampaign.update({ where: { id: campaignId }, data: counters });

  drain(campaignId);

  return {
    campaign: started,
    added: queued.added,
    audience: queued.audience,
    truncated: queued.truncated,
    total: counters.recipients,
    queued: counters.queued,
  };
};

/** Stops a run: whatever has not been sent becomes skipped, not failed. */
const cancel = async (campaignId) => {
  const stopped = await prisma.whatsAppCampaignRecipient.updateMany({
    where: { campaign_id: campaignId, status: { in: ['queued', 'sending'] } },
    data: { status: 'skipped', error: 'Cancelled' },
  });

  const counters = await countersOf(campaignId);
  await prisma.whatsAppCampaign.update({
    where: { id: campaignId },
    data: { ...counters, status: 'cancelled', finished_at: new Date() },
  });

  return { moved: stopped.count, ...counters };
};

/**
 * Holds a run without losing it. The batch in flight finishes; the rows still
 * queued stay queued, so resume continues from where the pause landed.
 */
const pause = async (campaignId) => {
  const paused = await prisma.whatsAppCampaign.updateMany({
    where: { id: campaignId, status: 'sending' },
    data: { status: 'paused', paused_at: new Date() },
  });

  return { paused: paused.count };
};

/** Picks a paused campaign back up; the queue was never emptied. */
const resume = async (campaignId) => {
  const resumed = await prisma.whatsAppCampaign.updateMany({
    where: { id: campaignId, status: 'paused' },
    data: { status: 'sending', paused_at: null },
  });

  if (resumed.count) drain(campaignId);

  return { resumed: resumed.count };
};

/** Puts every failed row back in the queue; the caller then drains again. */
const retry = async (campaignId) => {
  const reset = await prisma.whatsAppCampaignRecipient.updateMany({
    where: { campaign_id: campaignId, status: 'failed' },
    data: { status: 'queued', attempts: 0, error: '' },
  });

  if (!reset.count) return { retried: 0 };

  await prisma.whatsAppCampaign.update({
    where: { id: campaignId },
    data: { status: 'sending', finished_at: null, last_error: '' },
  });
  await syncCounters(campaignId);
  drain(campaignId);

  return { retried: reset.count };
};

/** Claims left behind by a crash go back in the queue. */
const recoverStale = async () => {
  const cutoff = new Date(Date.now() - STALE_CLAIM_MS);
  return prisma.whatsAppCampaignRecipient.updateMany({
    where: { status: 'sending', updated_at: { lt: cutoff } },
    data: { status: 'queued' },
  });
};

/**
 * On boot nothing is in flight, so every `sending` row belongs to a process
 * that no longer exists. A row Meta did accept before the restart may be sent
 * once more: without an idempotency key there is no way to know, and this
 * window is a single batch.
 */
const recoverOnBoot = async () => {
  // Single-instance mode: nothing else can be sending, so every `sending` row
  // belongs to the dead process. Multi-instance mode: another replica may still
  // be draining its batch, so only rows past the stale claim window are
  // released here — the campaign lease decides who drains them.
  const where = sharedState.driverName() === sharedState.MEMORY
    ? { status: 'sending' }
    : { status: 'sending', updated_at: { lt: new Date(Date.now() - STALE_CLAIM_MS) } };
  await prisma.whatsAppCampaignRecipient.updateMany({
    where,
    data: { status: 'queued' },
  });

  const pending = await prisma.whatsAppCampaign.findMany({
    where: { status: 'sending' },
    select: { id: true },
  });

  for (const row of pending) drain(row.id);
  if (pending.length) console.log(`[WhatsAppCampaign] Resumed ${pending.length} campaign(s)`);

  return { resumed: pending.length };
};

/**
 * Drains campaigns left `sending`. Safe to call on every tick: `run()` skips a
 * campaign whose lease is still held, so only an orphaned drain is picked up.
 */
const resumeOrphaned = async () => {
  const pending = await prisma.whatsAppCampaign.findMany({
    where: { status: 'sending' },
    select: { id: true },
    take: 20,
  });
  for (const row of pending) drain(row.id);
  return { checked: pending.length };
};

/** Scheduled campaigns whose moment has come. */
const startScheduled = async () => {
  const due = await prisma.whatsAppCampaign.findMany({
    where: { status: 'scheduled', scheduled_at: { not: null, lte: new Date() } },
    select: { id: true },
    take: 10,
  });

  for (const row of due) {
    try {
      await begin(row.id);
    } catch (err) {
      console.error('[WhatsAppCampaign] Scheduled start failed:', err.message);
    }
  }

  return { started: due.length };
};

let started = false;

const SCHEDULER_LEASE = 'job:wa-campaign-scheduler';
const SCHEDULER_TICK_MS = 60 * 1000;

const start = () => {
  if (started) return;
  started = true;

  // Give the database connection a moment, then pick up what a restart cut off.
  setTimeout(() => {
    jobLease.withLease(SCHEDULER_LEASE, 50 * 1000, recoverOnBoot)
      .catch((err) => console.error('[WhatsAppCampaign] Boot recovery failed:', err.message));
  }, 20000);

  setInterval(() => {
    jobLease.runScheduled(SCHEDULER_LEASE, SCHEDULER_TICK_MS, async () => {
      await startScheduled();
      await resumeOrphaned();
    }).catch((err) => console.error('[WhatsAppCampaign] Schedule tick failed:', err.message));
  }, SCHEDULER_TICK_MS);

  setInterval(() => {
    jobLease.runScheduled('job:wa-stale-claims', 5 * 60 * 1000, recoverStale)
      .catch((err) => console.error('[WhatsAppCampaign] Stale claim sweep failed:', err.message));
  }, 5 * 60 * 1000);
};

module.exports = {
  MAX_ATTEMPTS,
  MAX_AUDIENCE,
  paramsFor,
  countersOf,
  preview,
  begin,
  cancel,
  pause,
  resume,
  retry,
  run,
  recoverStale,
  recoverOnBoot,
  resumeOrphaned,
  startScheduled,
  start,
};
