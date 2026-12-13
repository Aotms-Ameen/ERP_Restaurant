/**
 * What the upload routes accept, in one place.
 *
 * The training dropzone and the "replace this file" control must offer exactly
 * the same files. The API follows the extension and then reads the bytes, so
 * these are the formats this build can actually turn into text: a picture or a
 * voice note is refused by the server with a sentence saying so.
 */
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

/** What the file picker offers. A drag bypasses it and the server decides. */
export const ACCEPT_ATTRIBUTE = ['.txt', '.md', '.csv', '.json', '.pdf', '.docx', '.xlsx'].join(',');

/**
 * The copy the server would refuse a file for on size, or null. Only the size
 * is checked here — a 25 MB body is worth refusing before it is sent, while
 * every other refusal is the server's to make and to word.
 */
export function sizeRejection(file) {
  if (file.size <= MAX_SOURCE_BYTES) return null;

  return `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 25 MB.`;
}
