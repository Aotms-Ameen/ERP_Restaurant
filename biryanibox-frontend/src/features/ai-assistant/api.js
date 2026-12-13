// The assistant feature's only door to the network.
//
// Every endpoint answers `{ success, data, message }`; this file opens that
// envelope so the screen above only ever sees the assistant, its sources and
// the answers it gave.
//
// Two shapes are worth naming here:
//
//   * a write that changes the setting or the material answers with the whole
//     state ({ assistant, sources, usage }) — the screen replaces what it has
//     instead of patching it;
//   * a single source write answers with that row, which is what a list wants
//     to prepend.
import { whatsappAutomationAPI } from '../../services/api';

const body = (promise) =>
  promise.then((answer) => (answer && typeof answer === 'object' && 'data' in answer ? answer.data : answer));

/** The assistant, its material and its usage, in one read. */
export function fetchState() {
  return body(whatsappAutomationAPI.ai.state());
}

/** Name, description, instructions, reply ceiling, escalation words — all at once. */
export function saveAssistant(patch) {
  return body(whatsappAutomationAPI.ai.save(patch));
}

export function activate() {
  return body(whatsappAutomationAPI.ai.activate());
}

export function deactivate() {
  return body(whatsappAutomationAPI.ai.deactivate());
}

/** Who gets an automatic reply; the answer carries the stored digits. */
export function saveReplyMode(mode, numbers) {
  return body(whatsappAutomationAPI.ai.replyMode({ mode, numbers }));
}

/**
 * The greeting line, stored with the workspace settings rather than on the
 * assistant: the Chat bots screen writes the same value, so a new contact is
 * greeted once whoever answers.
 */
export function saveGreeting(greeting) {
  return body(whatsappAutomationAPI.updateSettings({ greeting }));
}

/** A note the owner typed: the text is the material, the title its label. */
export function addNote(title, text) {
  return body(whatsappAutomationAPI.ai.note({ title, text }));
}

export function uploadSource(file) {
  return body(whatsappAutomationAPI.ai.upload(file));
}

export function replaceSource(id, file) {
  return body(whatsappAutomationAPI.ai.replace(id, file));
}

export function removeSource(id) {
  return body(whatsappAutomationAPI.ai.remove(id));
}

export function retrySource(id) {
  return body(whatsappAutomationAPI.ai.retry(id));
}

/** A short-lived signed link to the original file. */
export function sourceDownloadUrl(id) {
  return body(whatsappAutomationAPI.ai.download(id));
}

/** The playground: an answer with citations, sent nowhere. */
export function askQuestion(question) {
  return body(whatsappAutomationAPI.ai.ask(question));
}

/**
 * One page of runs, newest first.
 *
 * `cursor` walks back in time, so a long history is read a screenful at a
 * time instead of being truncated at a fixed cap.
 */
export function fetchRuns({ limit = 25, cursor = '', kind = '', status = '' } = {}) {
  const params = new URLSearchParams();
  if (limit) params.set('limit', String(limit));
  if (cursor) params.set('cursor', cursor);
  if (kind) params.set('kind', kind);
  if (status) params.set('status', status);

  const query = params.toString();
  return body(whatsappAutomationAPI.ai.runs(query));
}

/** The sentence an error carries, or the fallback when it carries none. */
export function readError(caught, fallback = 'That did not work.') {
  return caught?.message || fallback;
}
