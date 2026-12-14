// The leads feature's only door to the network.
//
// The contact endpoints answer `{ success, data, message }`; this file opens
// that envelope so the screen above only ever sees rows and reports.
import { whatsappAutomationAPI } from '../../services/api';

const body = (promise) =>
  promise.then((answer) => (answer && typeof answer === 'object' && 'data' in answer ? answer.data : answer));

/** Every lead, newest first; `search` matches a name or part of a number. */
export function fetchLeads(search = '') {
  return body(whatsappAutomationAPI.contacts.list(search));
}

/** One sheet, one request: the reply is the added/already-here/skipped report. */
export function importLeads(contacts) {
  return body(whatsappAutomationAPI.contacts.import(contacts));
}

export function createLead(draft) {
  return body(whatsappAutomationAPI.contacts.create(draft));
}

export function updateLead(id, change) {
  return body(whatsappAutomationAPI.contacts.update(id, change));
}

export function deleteLead(id) {
  return body(whatsappAutomationAPI.contacts.remove(id));
}

/** The sentence an error carries, or the fallback when it carries none. */
export function readError(caught, fallback = 'The lead could not be saved.') {
  return caught?.message || fallback;
}
