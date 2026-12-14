// Leads — the numbers you can message, kept outside any one campaign.
//
// A campaign list is read by that campaign and nothing else: delete the campaign
// and the audience rows go with it. An imported lead is different — it is stored
// on the contact itself, so the next campaign can pick it by tag or by hand, and
// the inbox recognises the number when it writes to you.
//
// The cleaning rules are the campaign import's rules (same phone normaliser, same
// report), because a sheet that works in one screen must work in the other.

const prisma = require('../config/prisma');
const { normaliseWaId } = require('../utils/phone');

/** How many example numbers the report lists; the count is the part that matters. */
const REPORT_SAMPLE = 20;

const text = (value) => {
  const trimmed = String(value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
};

/** The workspace's lead count, so a flash can say where the list now stands. */
const count = () => prisma.whatsAppContact.count();

/**
 * Rows from the Leads screen become contacts, once each.
 *
 * A number already in the workspace is not an error: the contact keeps the name
 * it has (it came from the customer's own profile, which outranks a spreadsheet
 * column) and only its blank columns are filled. The reply is the report the
 * screen shows — added, already here, and rows that had no usable number.
 */
const importContacts = async (rows) => {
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
        reason:
          'Not a usable number. Write it in digits with the country code, for example 919876543210.',
      });
      continue;
    }

    const seen = byWaId.get(waId);

    if (seen) {
      // The repeated number goes; the columns it brought do not.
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
    };

    byWaId.set(waId, entry);
    entries.push(entry);
  }

  const existing = entries.length
    ? await prisma.whatsAppContact.findMany({
      where: { phone: { in: entries.map((entry) => entry.waId) } },
      select: { id: true, phone: true, name: true, email: true, external_id: true },
    })
    : [];

  const byPhone = new Map(existing.map((contact) => [contact.phone, contact]));
  const fresh = entries.filter((entry) => !byPhone.has(entry.waId));
  const already = entries.filter((entry) => byPhone.has(entry.waId));

  const created = fresh.length
    ? await prisma.whatsAppContact.createMany({
      data: fresh.map((entry) => ({
        phone: entry.waId,
        name: entry.name || '',
        email: entry.email,
        external_id: entry.externalId,
      })),
      skipDuplicates: true,
    })
    : { count: 0 };

  // A known lead is only completed, never overwritten.
  const fills = already.flatMap((entry) => {
    const contact = byPhone.get(entry.waId);
    const data = {};

    if (!contact.name && entry.name) data.name = entry.name;
    if (!contact.email && entry.email) data.email = entry.email;
    if (!contact.external_id && entry.externalId) data.external_id = entry.externalId;

    return Object.keys(data).length > 0
      ? [prisma.whatsAppContact.update({ where: { id: contact.id }, data })]
      : [];
  });

  if (fills.length > 0) await prisma.$transaction(fills);

  return {
    added: created.count,
    total: await count(),
    duplicates: {
      count: duplicates.length + already.length,
      phones: [...duplicates, ...already.map((entry) => entry.waId)].slice(0, REPORT_SAMPLE),
    },
    invalid: { count: invalid.length, rows: invalid.slice(0, REPORT_SAMPLE) },
  };
};

module.exports = { importContacts };
