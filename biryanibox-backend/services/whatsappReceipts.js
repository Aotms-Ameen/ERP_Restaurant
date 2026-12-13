// Delivery receipts: the repair half of a fire-and-forget webhook.
//
// Meta announces `sent → delivered → read` exactly once, and the Cloud API has
// no endpoint that reads a message's status back — so a receipt that is lost
// stays lost. Two things can still be done about it:
//
//   1. The app subscription can be checked and re-made. A subscription that
//      lapsed is the one cause of missing receipts that is repairable here,
//      and it is exactly what the watchdog repairs.
//   2. A message that never got a receipt stops claiming it is on its way.
//      It is marked `unconfirmed`, which the thread draws as "no receipt"
//      instead of a tick that quietly lies forever.
//
// Nothing in here throws to the caller: a background repair must never take
// down the process that owns it.
const prisma = require('../config/prisma');
const wa = require('./whatsappService');

/** How long a message may wait for a receipt before it is called unconfirmed. */
const RECEIPT_GRACE_MS = 15 * 60 * 1000;

/**
 * Marks outbound rows that Meta never reported on.
 *
 * Only `sent` is swept: delivered/read/failed are terminal, and a late receipt
 * for an `unconfirmed` row still lands, because the webhook writes over it.
 */
const sweepReceipts = async () => {
  const cutoff = new Date(Date.now() - RECEIPT_GRACE_MS);
  const stale = await prisma.whatsAppMessage.findMany({
    where: {
      direction: 'out',
      status: 'sent',
      // A row Meta never issued (a refusal, an old note) has nothing to report
      // on, so it is not swept into a second kind of unknown.
      meta_id: { not: null },
      created_at: { lt: cutoff },
    },
    select: { id: true },
    take: 500,
  });
  if (!stale.length) return 0;

  const result = await prisma.whatsAppMessage.updateMany({
    where: { id: { in: stale.map((row) => row.id) } },
    data: { status: 'unconfirmed' },
  });
  return result.count;
};

/**
 * Re-makes the app subscription when Meta no longer lists it.
 *
 * Checked first, so a healthy account is read-only: the write happens only for
 * a subscription that actually went missing.
 */
const repairSubscription = async () => {
  const account = await wa.getAccount();
  if (!account || !wa.canSend(account) || !account.waba_id) return false;

  const appId = String(account.meta_app_id || '').trim();
  // Without the app id there is no way to tell which subscription is ours, and
  // re-subscribing blindly every few minutes is a write nobody asked for.
  if (!appId) return false;

  const apps = await wa.listSubscriptions(account);
  const subscribed = apps.some((row) => {
    const own = row?.whatsapp_business_api_data || row || {};
    return String(own.id || '') === appId;
  });
  if (subscribed) return false;

  await wa.subscribeAccount(account);
  return true;
};

/** One pass of both repairs, each isolated so one failure cannot hide the other. */
const run = async () => {
  const repaired = await repairSubscription().catch((err) => {
    console.error('[WhatsAppReceipts] subscription check failed:', err.message);
    return false;
  });

  const unconfirmed = await sweepReceipts().catch((err) => {
    console.error('[WhatsAppReceipts] receipt sweep failed:', err.message);
    return 0;
  });

  if (repaired) console.warn('[WhatsAppReceipts] app was not subscribed to the WABA — re-subscribed');
  if (unconfirmed) console.log(`[WhatsAppReceipts] marked ${unconfirmed} message(s) unconfirmed`);
  return { repaired, unconfirmed };
};

module.exports = { run, sweepReceipts, repairSubscription, RECEIPT_GRACE_MS };
