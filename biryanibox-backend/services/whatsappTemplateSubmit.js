/**
 * Talking to Meta about templates: submit one, ask what happened to it.
 *
 * Kept out of the route file because the background tick needs the same two
 * calls, and a route cannot be required from a scheduler.
 */

const prisma = require('../config/prisma');
const wa = require('./whatsappService');
const rules = require('./whatsappTemplateRules');

const TICK_MS = 10 * 60 * 1000;
/** Meta reviews in minutes to hours; asking every 10 is already generous. */
const SYNC_BATCH = 20;

const wabaOf = (account) => {
  const waba = String(account?.waba_id || account?.business_account_id || '').trim();
  if (!waba) throw new wa.WhatsappError('Save the WhatsApp Business Account ID before submitting a template', 'WABA_MISSING');
  return waba;
};

/**
 * A media header needs a *handle*, not a media id.
 *
 * Meta's resumable upload is two calls: open a session that says how many bytes
 * are coming, then push those bytes at offset 0. Only the second answer carries
 * the `h` the template component quotes.
 */
const uploadHeaderHandle = async (account, { buffer, mime }) => {
  const token = wa.accessTokenOf(account);
  const version = wa.graphVersionOf(account);
  const appId = String(account?.meta_app_id || '').trim();
  if (!appId) {
    throw new wa.WhatsappError('Save the Meta App ID before submitting a template with a media header', 'APP_ID_MISSING');
  }
  if (!buffer || !buffer.length) throw new wa.WhatsappError('The header file is empty', 'MEDIA_EMPTY');

  const type = mime || 'application/octet-stream';
  const session = await wa.graphRequest(`${appId}/uploads`, {
    method: 'POST',
    token,
    version,
    query: { file_length: buffer.length, file_type: type },
  });

  const sessionId = String(session?.id || '');
  if (!sessionId) {
    throw new wa.WhatsappError('Meta did not open an upload session for the header file', 'HEADER_UPLOAD_FAILED');
  }

  // `id` comes back as a full URL for this endpoint, so it is used as given.
  const target = /^https?:/i.test(sessionId)
    ? sessionId
    : `https://graph.facebook.com/${encodeURIComponent(version)}/${sessionId}`;

  const response = await fetch(target, {
    method: 'POST',
    headers: {
      authorization: `OAuth ${token}`,
      'content-type': 'application/octet-stream',
      file_offset: '0',
    },
    body: buffer,
    signal: AbortSignal.timeout(60 * 1000),
  });

  const text = await response.text();
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }

  if (!response.ok || !payload?.h) {
    const detail = payload?.error?.error_data?.details || payload?.error?.message || text.slice(0, 200) || response.statusText;
    throw new wa.WhatsappError(`Meta rejected the header file: ${detail}`, 'HEADER_UPLOAD_FAILED', {
      httpStatus: response.status,
      metaCode: payload?.error?.code,
      detail,
    });
  }

  return payload.h;
};

/** The stored copy, read back so the handle can be minted from the real bytes. */
const headerFileOf = async (template) => {
  if (!template.header_media_path) return null;
  const { signWhatsAppObject } = require('../config/supabase');
  const url = await signWhatsAppObject(template.header_media_path);
  if (!url) throw new wa.WhatsappError('The stored header file could not be read', 'HEADER_FILE_MISSING');

  const response = await fetch(url, { signal: AbortSignal.timeout(30 * 1000) });
  if (!response.ok) throw new wa.WhatsappError('The stored header file could not be read', 'HEADER_FILE_MISSING');

  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    mime: response.headers.get('content-type') || 'application/octet-stream',
  };
};

/**
 * Submits one template. Validation is the caller's job so this stays a
 * transport function; the route validates first and answers 400 with the list.
 */
const submit = async (account, template) => {
  const waba = wabaOf(account);
  const headerType = String(template.header_type || 'NONE').toUpperCase();

  let headerHandle = template.header_media_id || null;
  if (rules.MEDIA_TYPES.includes(headerType) && !headerHandle) {
    const file = await headerFileOf(template);
    headerHandle = await uploadHeaderHandle(account, file);
  }

  const payload = await wa.graphRequest(`${waba}/message_templates`, {
    method: 'POST',
    token: wa.accessTokenOf(account),
    version: wa.graphVersionOf(account),
    body: {
      name: template.name,
      language: template.language,
      category: String(template.category || 'MARKETING').toUpperCase(),
      components: rules.components(template, { headerHandle }),
    },
  });

  const metaId = String(payload?.id || '') || null;
  return prisma.whatsAppTemplate.update({
    where: { id: template.id },
    data: {
      status: 'submitted',
      meta_status: 'PENDING',
      meta_id: metaId,
      submitted_at: new Date(),
      synced_at: new Date(),
      header_media_id: headerHandle || template.header_media_id || null,
      rejected_reason: null,
    },
  });
};

/**
 * Asks Meta what it thinks of one template and writes the answer down.
 *
 * Matched on name + language, because the submit answer's id is the same thing
 * Meta lists — comparing both keeps a same-named template in another language
 * from answering for this one.
 */
const syncOne = async (account, template) => {
  const waba = wabaOf(account);
  const payload = await wa.graphRequest(`${waba}/message_templates`, {
    token: wa.accessTokenOf(account),
    version: wa.graphVersionOf(account),
    query: { name: template.name, fields: 'id,name,language,status,category,components,rejected_reason' },
  });

  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const match = rows.find((row) => String(row.language || '') === String(template.language || '')) || rows[0] || null;
  if (!match) return template;

  const mapped = rules.mapMetaStatus(match);

  // A status Meta did not name (e.g. an unknown word) must leave the local
  // workflow alone rather than write null over it.
  const data = {
    meta_status: mapped.meta_status,
    synced_at: mapped.synced_at,
    meta_id: String(match.id || '') || template.meta_id,
  };
  if (mapped.status) data.status = mapped.status;
  if (mapped.status === 'rejected' || mapped.status === 'paused') data.rejected_reason = mapped.rejected_reason;

  return prisma.whatsAppTemplate.update({ where: { id: template.id }, data });
};

const syncPending = async () => {
  const account = await wa.getAccount();
  if (!wa.canSend(account)) return { synced: 0 };

  const pending = await prisma.whatsAppTemplate.findMany({
    where: { status: { in: ['submitted', 'pending'] } },
    orderBy: { submitted_at: 'asc' },
    take: SYNC_BATCH,
  });

  let synced = 0;
  for (const template of pending) {
    try {
      await syncOne(account, template);
      synced += 1;
    } catch (err) {
      // One unreachable answer must not stop the rest of the batch.
      console.error(`[WhatsAppTemplate] Sync failed for ${template.name}:`, err.message);
    }
  }
  return { synced };
};

let started = false;

const start = () => {
  if (started) return;
  started = true;

  // Approval arrives without anyone clicking: this is what makes the status
  // pill truthful ten minutes after Meta decides.
  setTimeout(() => {
    syncPending().catch((err) => console.error('[WhatsAppTemplate] First sync failed:', err.message));
  }, 45 * 1000);

  setInterval(() => {
    syncPending().catch((err) => console.error('[WhatsAppTemplate] Sync tick failed:', err.message));
  }, TICK_MS);
};

module.exports = {
  uploadHeaderHandle,
  headerFileOf,
  submit,
  syncOne,
  syncPending,
  start,
};
