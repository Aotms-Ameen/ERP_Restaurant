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
  return body(whatsappAutomationAPI.bots.media.list());
}

export function uploadMedia(file) {
  return body(whatsappAutomationAPI.bots.media.upload(file));
}

export function removeMedia(path) {
  return body(whatsappAutomationAPI.bots.media.remove(path));
}

/** The sentence an error carries, or the fallback when it carries none. */
export function readError(caught, fallback = 'That did not work.') {
  return caught?.message || fallback;
}
