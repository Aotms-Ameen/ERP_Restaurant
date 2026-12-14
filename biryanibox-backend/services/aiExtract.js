// Turning an uploaded file into text the assistant can quote.
//
// The standalone product leans on pdfjs, mammoth, xlsx and tesseract. This
// build ships none of those, so the formats are read here with what Node
// already has: `zlib` for the two zip containers (docx, xlsx) and for the
// compressed content streams inside a PDF. The scope is deliberate —
//
//   * text, Markdown, CSV and JSON are read exactly as written;
//   * Word and Excel are unzipped and their text extracted, with sheet names
//     and row counts kept so a citation can say where it came from;
//   * a text PDF is read stream by stream, and its pages counted;
//   * a scanned PDF, a picture or a voice note is refused with a sentence that
//     says so. Guessing at a scan would put invented words in a reply.
//
// Every refusal is a `SourceError`-shaped plain Error; the caller turns the
// message into the source row's `error`.
const zlib = require('zlib');

/** How much text one source may contribute. Beyond this is a manual, not a menu. */
const MAX_TEXT_CHARS = 2_000_000;

/** Guard for an inflate bomb: a 25 MB file must not unpack into gigabytes. */
const MAX_INFLATE_BYTES = 64 * 1024 * 1024;

const extensionOf = (filename) => {
  const match = /\.([a-z0-9]+)$/i.exec(String(filename || '').trim());
  return match ? match[1].toLowerCase() : '';
};

const decodeEntities = (value) =>
  String(value || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');

/** Text without markup, keeping paragraph breaks. */
const textOfMarkup = (xml) =>
  decodeEntities(
    String(xml || '')
      .replace(/<w:tab\b[^>]*\/?>/g, ' ')
      .replace(/<w:br\b[^>]*\/?>/g, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

// ── Zip (docx, xlsx) ────────────────────────────────────────────────────────

/**
 * The central directory, as a name → entry map.
 *
 * Reading the directory rather than walking local headers is what makes a
 * data-descriptor zip (which Word writes) readable: the sizes live only here.
 */
function zipEntries(buffer) {
  const floor = Math.max(0, buffer.length - 65557);
  let eocd = -1;

  for (let at = buffer.length - 22; at >= floor; at -= 1) {
    if (at + 4 <= buffer.length && buffer.readUInt32LE(at) === 0x06054b50) {
      eocd = at;
      break;
    }
  }

  if (eocd < 0) throw new Error('This file is not a readable Word or Excel document.');

  const count = buffer.readUInt16LE(eocd + 10);
  let at = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();

  for (let index = 0; index < count; index += 1) {
    if (at + 46 > buffer.length || buffer.readUInt32LE(at) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(at + 10);
    const compressed = buffer.readUInt32LE(at + 20);
    const nameLen = buffer.readUInt16LE(at + 28);
    const extraLen = buffer.readUInt16LE(at + 30);
    const commentLen = buffer.readUInt16LE(at + 32);
    const localAt = buffer.readUInt32LE(at + 42);
    const name = buffer.toString('utf8', at + 46, at + 46 + nameLen).replace(/\\/g, '/');

    entries.set(name, { method, compressed, localAt });
    at += 46 + nameLen + extraLen + commentLen;
  }

  if (entries.size === 0) throw new Error('This file is not a readable Word or Excel document.');

  return entries;
}

/** One member, inflated; null when the name is not in the archive. */
function zipRead(buffer, entries, name) {
  const entry = entries.get(name);
  if (!entry) return null;

  const at = entry.localAt;
  if (at + 30 > buffer.length || buffer.readUInt32LE(at) !== 0x04034b50) return null;

  const nameLen = buffer.readUInt16LE(at + 26);
  const extraLen = buffer.readUInt16LE(at + 28);
  const start = at + 30 + nameLen + extraLen;
  const raw = buffer.subarray(start, start + entry.compressed);

  if (entry.method === 0) return raw;
  if (entry.method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: MAX_INFLATE_BYTES });

  throw new Error('This file uses a compression method this server cannot read.');
}

// ── PDF ─────────────────────────────────────────────────────────────────────

/** `\ddd` and the escaped symbol set a PDF string uses. */
const unescapePdf = (value) =>
  value
    .replace(/\\([nrtbf()\\])/g, (_, ch) => ({
      n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\',
    })[ch])
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));

/** The text a content stream draws, in reading order as the operators wrote it. */
function textOfContentStream(content) {
  const out = [];
  const token =
    /\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")|\[((?:\\.|[^\]])*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj|(T\*|Td|TD|ET)/g;
  let match;

  while ((match = token.exec(content))) {
    if (match[1] !== undefined) {
      out.push(unescapePdf(match[1]));
    } else if (match[2] !== undefined) {
      // A TJ array is strings interleaved with kerning numbers.
      for (const piece of match[2].matchAll(/\(((?:\\.|[^\\()])*)\)/g)) out.push(unescapePdf(piece[1]));
    } else if (match[3] !== undefined) {
      const hex = match[3].replace(/\s+/g, '');
      let text = '';
      for (let at = 0; at + 4 <= hex.length; at += 4) {
        const code = parseInt(hex.slice(at, at + 4), 16);
        if (code >= 32 && code <= 0xffff) text += String.fromCharCode(code);
      }
      out.push(text);
    } else {
      out.push('\n');
    }
  }

  return out
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Every page's text, or an empty array when the PDF only holds images. */
function pdfPages(buffer) {
  const raw = buffer.toString('latin1');

  if (/\/Encrypt\b/.test(raw)) {
    throw new Error('This PDF is password-protected, so its text can not be read. Remove the password and upload it again.');
  }

  const pages = [];
  const stream = /stream\r?\n/g;
  let match;

  while ((match = stream.exec(raw)) && pages.length < 300) {
    const start = match.index + match[0].length;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;

    const bytes = buffer.subarray(start, end);
    stream.lastIndex = end + 9;

    let data = null;
    try {
      data = zlib.inflateSync(bytes, { maxOutputLength: MAX_INFLATE_BYTES });
    } catch {
      try {
        data = zlib.inflateRawSync(bytes, { maxOutputLength: MAX_INFLATE_BYTES });
      } catch {
        // Not a compressed object (images, fonts): nothing to read here.
        continue;
      }
    }

    const text = textOfContentStream(data.toString('latin1'));
    if (text.length >= 2 && /[\p{L}\p{N}]/u.test(text)) pages.push(text);
  }

  return pages;
}

// ── Excel ───────────────────────────────────────────────────────────────────

function xlsxSheets(buffer) {
  const entries = zipEntries(buffer);

  const shared = [];
  const sharedXml = zipRead(buffer, entries, 'xl/sharedStrings.xml');
  if (sharedXml) {
    for (const item of sharedXml.toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      shared.push(
        [...item[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((part) => decodeEntities(part[1])).join(''),
      );
    }
  }

  const workbook = zipRead(buffer, entries, 'xl/workbook.xml');
  const rels = zipRead(buffer, entries, 'xl/_rels/workbook.xml.rels');

  const targets = new Map();
  if (rels) {
    for (const rel of rels.toString('utf8').matchAll(/<Relationship\b[^>]*>/g)) {
      const id = /\bId="([^"]+)"/.exec(rel[0])?.[1];
      const target = /\bTarget="([^"]+)"/.exec(rel[0])?.[1];
      if (!id || !target) continue;
      targets.set(id, target.replace(/^\/?xl\//, '').replace(/^\//, ''));
    }
  }

  const sheets = [];
  const workbookXml = workbook ? workbook.toString('utf8') : '';

  for (const tag of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const name = decodeEntities(/\bname="([^"]*)"/.exec(tag[0])?.[1] || '');
    const rid = /\br:id="([^"]+)"/.exec(tag[0])?.[1];
    const path = rid ? targets.get(rid) : null;
    if (!path) continue;
    sheets.push({ name, path: path.startsWith('xl/') ? path.slice(3) : path });
  }

  // A workbook whose relationship file is missing still has its parts.
  if (sheets.length === 0) {
    for (const name of entries.keys()) {
      const match = /^xl\/(worksheets\/sheet\d+\.xml)$/.exec(name);
      if (match) sheets.push({ name: match[1].replace('worksheets/', '').replace('.xml', ''), path: match[1] });
    }
  }

  const out = [];

  for (const sheet of sheets) {
    const xml = zipRead(buffer, entries, `xl/${sheet.path}`);
    if (!xml) continue;

    const rows = [];
    for (const row of xml.toString('utf8').matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];

      for (const cell of row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
        const type = /\bt="([^"]+)"/.exec(cell[1])?.[1] || '';
        let value = '';

        if (type === 's') {
          const index = Number(/<v>(\d+)<\/v>/.exec(cell[2])?.[1]);
          value = shared[index] ?? '';
        } else if (type === 'inlineStr') {
          value = [...cell[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((part) => part[1]).join('');
        } else {
          value = /<v>([\s\S]*?)<\/v>/.exec(cell[2])?.[1] ?? '';
        }

        cells.push(decodeEntities(value).replace(/[\t\r\n]+/g, ' ').trim());
      }

      if (cells.some(Boolean)) rows.push(cells.join('\t'));
      if (rows.length >= 20000) break;
    }

    if (rows.length > 0) out.push({ name: sheet.name || 'Sheet', rows });
  }

  return out;
}

// ── The door ────────────────────────────────────────────────────────────────

/** A Word document's text, with its paragraphs. */
function docxText(buffer) {
  const entries = zipEntries(buffer);
  const document = zipRead(buffer, entries, 'word/document.xml');

  if (!document) throw new Error('This Word file has no readable text.');

  return textOfMarkup(document.toString('utf8'));
}

function checkText(text, what) {
  if (!text || text.trim().length === 0) {
    throw new Error(`${what} has no readable text. If it is a scan or a picture, type the facts in as a note instead.`);
  }

  return text.length > MAX_TEXT_CHARS ? text.slice(0, MAX_TEXT_CHARS) : text;
}

/**
 * `{ blocks, meta, text }` for one upload.
 *
 * `blocks` are what the chunker packs; `meta` is what the source row shows
 * ("4 pages", "2 sheets · 85 rows"); `text` is the plain extraction, kept on
 * the row so a retry never needs the bytes again.
 */
function extract({ buffer, mime, filename }) {
  if (!buffer || buffer.length === 0) throw new Error('The file is empty.');

  const extension = extensionOf(filename);
  const type = String(mime || '').toLowerCase();

  if (['txt', 'md', 'markdown', 'json', 'log', 'yml', 'yaml'].includes(extension) || type.startsWith('text/')) {
    const text = checkText(buffer.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), 'This file');
    return { blocks: [{ text }], meta: { kind: 'document' }, text };
  }

  if (extension === 'csv' || extension === 'tsv' || type === 'text/csv' || type === 'application/csv') {
    const text = checkText(buffer.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), 'This sheet');
    const rows = text.split('\n').filter((line) => line.trim().length > 0).length;
    return {
      blocks: [{ text }],
      meta: { kind: 'table', sheets: [{ name: 'CSV', rowCount: Math.max(rows - 1, 0) }], csv: true },
      text,
    };
  }

  if (extension === 'html' || extension === 'htm' || type === 'text/html') {
    const text = checkText(textOfMarkup(buffer.toString('utf8')), 'This page');
    return { blocks: [{ text }], meta: { kind: 'document' }, text };
  }

  if (extension === 'pdf' || type === 'application/pdf') {
    const pages = pdfPages(buffer);
    if (pages.length === 0) {
      throw new Error('This PDF has no readable text. If it is a scan, type the facts in as a note instead.');
    }

    return {
      blocks: pages.map((text, at) => ({ text, page: at + 1 })),
      meta: { kind: 'document', pages: pages.length },
      text: pages.join('\n\n'),
    };
  }

  if (extension === 'docx' || type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const text = checkText(docxText(buffer), 'This Word file');
    return { blocks: [{ text }], meta: { kind: 'document' }, text };
  }

  if (extension === 'xlsx' || type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    const sheets = xlsxSheets(buffer);
    if (sheets.length === 0) throw new Error('This spreadsheet has no readable rows.');

    const blocks = [];
    let total = 0;

    for (const sheet of sheets) {
      const header = sheet.rows[0];
      sheet.rows.slice(1).forEach((row, at) => {
        blocks.push({ text: `${header}\n${row}`, sheet: sheet.name, rowFrom: at + 1, rowTo: at + 1 });
        total += 1;
      });
    }

    if (blocks.length === 0) throw new Error('This spreadsheet has no readable rows.');

    return {
      blocks,
      meta: { kind: 'table', sheets: sheets.map((sheet) => ({ name: sheet.name, rowCount: Math.max(sheet.rows.length - 1, 0) })) },
      text: blocks.map((block) => block.text).join('\n\n'),
    };
  }

  throw new Error(
    'This build reads text, CSV, PDF, Word and Excel files. For a picture or a voice note, type the facts in as a note.',
  );
}

module.exports = {
  MAX_TEXT_CHARS,
  extensionOf,
  extract,
};
