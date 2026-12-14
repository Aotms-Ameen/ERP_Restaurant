// The templates feature's only door to the network.
//
// AOTMS answers each endpoint with the payload itself; this dashboard's request
// helper answers `{ success, data, message }`. The one thing this file does is
// open that envelope, so every screen above it sees the same shapes the
// reference screens do.

import { whatsappAutomationAPI } from '../../services/api';

const body = (promise) =>
  promise.then((answer) => (answer && typeof answer === 'object' && 'data' in answer ? answer.data : answer));

export function fetchTemplates(refresh = false) {
  return body(whatsappAutomationAPI.templates.list(refresh));
}

/**
 * A fresh signed URL for the stored sample. It dies in five minutes, so the
 * edit screen asks on mount rather than holding one from the list.
 */
export function fetchTemplateMediaUrl(id) {
  return body(whatsappAutomationAPI.templates.media(id));
}

/** One row, for the detail screen's header. */
export function fetchTemplate(id) {
  return body(whatsappAutomationAPI.templates.get(id));
}

export function fetchTemplateAnalytics(id, days) {
  return body(whatsappAutomationAPI.templates.analytics(id, days));
}

/**
 * Turns Meta's per-template insights on for the whole account. Irreversible on
 * Meta's side, so the screen asks before calling it.
 */
export function enableTemplateInsights() {
  return body(whatsappAutomationAPI.templates.insights());
}

/**
 * Submitting is the only write: Meta creates the template and starts its
 * review. A 400 lists every field to fix; a 502 carries Meta's own sentence.
 */
export function createTemplate(draft) {
  return body(whatsappAutomationAPI.templates.create(draft));
}

/**
 * Edits a template at Meta. Components are replaced wholesale, so the whole
 * message travels even when only one line changed.
 */
export function updateTemplate(id, change) {
  return body(whatsappAutomationAPI.templates.update(id, change));
}

/**
 * Deletes this language at Meta. The row stays here as a tombstone — campaigns
 * and statistics point at it — but the catalogue stops showing it.
 */
export function deleteTemplate(id) {
  return body(whatsappAutomationAPI.templates.remove(id));
}

/**
 * Stores a header image and answers its path. The bytes go to the API, which
 * validates them and keeps them in the private bucket; the Meta handle that
 * this file becomes is minted later, when the template is submitted.
 */
export function uploadTemplateMedia(file, name) {
  return body(whatsappAutomationAPI.templates.uploadMedia(file, name));
}
