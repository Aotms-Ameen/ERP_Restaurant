// The campaigns feature's only door to the network.
//
// AOTMS answers each endpoint with the payload itself; this dashboard's request
// helper answers `{ success, data, message }`. The one thing this file does is
// open that envelope, so every screen above it sees the same shapes the
// reference screens do.
import { whatsappAutomationAPI } from '../../services/api';

const body = (promise) =>
  promise.then((answer) => (answer && typeof answer === 'object' && 'data' in answer ? answer.data : answer));

/** Approved templates, contact tags, and whether the number can send. */
export function fetchCampaignOptions() {
  return body(whatsappAutomationAPI.campaigns.options());
}

/** The live matched count behind a set of tags, counted on the server. */
export function fetchAudience(tags = []) {
  return body(whatsappAutomationAPI.campaigns.audience(tags));
}

/** Every campaign, newest first; `status` filters on the stored state. */
export function fetchCampaigns(status) {
  return body(whatsappAutomationAPI.campaigns.list(status));
}

/** One campaign and its first page of recipients. `cursor` walks further. */
export function fetchCampaign(id, cursor) {
  return body(whatsappAutomationAPI.campaigns.get(id, cursor));
}

/**
 * One approved template, sent to a list of numbers or to a tag segment. A list
 * campaign may carry its rows in the same request, which is how the create
 * screen uploads contacts before anything is sent.
 */
export function createCampaign(draft) {
  return body(whatsappAutomationAPI.campaigns.create(draft));
}

/** Name, audience, values, links, opt-in and schedule — never the template. */
export function updateCampaign(id, change) {
  return body(whatsappAutomationAPI.campaigns.update(id, change));
}

/** A draft that has not been sent has no history to keep. */
export function deleteCampaign(id) {
  return body(whatsappAutomationAPI.campaigns.remove(id));
}

/** Numbers added to a campaign that already exists; the reply is the report. */
export function addRecipients(id, recipients) {
  return body(whatsappAutomationAPI.campaigns.addRecipients(id, recipients));
}

export function removeRecipient(id, recipientId) {
  return body(whatsappAutomationAPI.campaigns.removeRecipient(id, recipientId));
}

export function startCampaign(id) {
  return body(whatsappAutomationAPI.campaigns.start(id));
}

export function pauseCampaign(id) {
  return body(whatsappAutomationAPI.campaigns.pause(id));
}

export function resumeCampaign(id) {
  return body(whatsappAutomationAPI.campaigns.resume(id));
}

export function cancelCampaign(id) {
  return body(whatsappAutomationAPI.campaigns.cancel(id));
}

/** One real send to one number; it is not a recipient and is not counted. */
export function testCampaign(id, to) {
  return body(whatsappAutomationAPI.campaigns.test(id, to));
}

/** Who received what, in the shape a spreadsheet opens. A blob, not JSON. */
export function fetchRecipientsCsv(id) {
  return whatsappAutomationAPI.campaigns.recipientsCsv(id);
}

/** The sentence an error carries, or the fallback when it carries none. */
export function readError(caught, fallback = 'The campaign could not be read.') {
  return caught?.message || fallback;
}
