// The chat-bot feature's only door to the network.
//
// The endpoints answer `{ success, data, message }`; this file opens that
// envelope so the screen above only ever sees a flow and a library.
import { whatsappAutomationAPI } from '../../services/api';

const body = (promise) =>
  promise.then((answer) => (answer && typeof answer === 'object' && 'data' in answer ? answer.data : answer));

/** The saved flow, or the draft derived from the keyword bots when none is saved. */
export function fetchFlow() {
  return body(whatsappAutomationAPI.bots.flow());
}

/** Replaces the whole flow; a refused save carries its sentence in the error. */
export function saveFlow(flow) {
  return body(whatsappAutomationAPI.bots.saveFlow(flow));
}

/** Pictures, PDFs and videos a card may attach, newest first. */
export function fetchLibrary() {
  // The screen renders this list directly, so the envelope is closed here: a
  // wrapper object or a missing answer becomes an empty library instead of the
  // one value the editor cannot render.
  return body(whatsappAutomationAPI.bots.media.list())
    .then((value) => (Array.isArray(value) ? value : []));
}

export function uploadMedia(file) {
  return body(whatsappAutomationAPI.bots.media.upload(file));
}

export function removeMedia(path) {
  return body(whatsappAutomationAPI.bots.media.remove(path));
}

/** The workspace settings this screen reads, for the greeting line. */
export function fetchSettings() {
  return body(whatsappAutomationAPI.getSettings());
}

/**
 * The greeting, stored with the workspace settings rather than in the flow:
 * the AI assistant screen writes the same line, so a new contact is greeted
 * once whichever half answers.
 */
export function saveGreeting(greeting) {
  return body(whatsappAutomationAPI.updateSettings({ greeting }));
}

/**
 * The master switch the reply path reads before either half answers.
 *
 * Saved with the workspace settings, like the greeting: it is a fact about the
 * number, not about one card, and the screen that shows it is the one where an
 * owner has just built something and needs to know nothing is replying.
 */
export function saveAnswering(answering) {
  return body(whatsappAutomationAPI.updateSettings({ auto_reply: Boolean(answering) }));
}

/** The sentence an error carries, or the fallback when it carries none. */
export function readError(caught, fallback = 'That did not work.') {
  return caught?.message || fallback;
}
