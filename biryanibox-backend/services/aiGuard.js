// Prompt-injection guard for the AI assistant.
//
// The assistant has no tools and writes replies only, so it cannot change
// orders or read tables on its own — authorisation stays in Express. This
// module adds the remaining layers:
//
//   1. detection of prompt-injection and social-engineering patterns in
//      untrusted text (customer messages, conversation history, notes);
//   2. delimiting untrusted content in <untrusted_data> tags so the model can
//      tell owner configuration from text a stranger wrote;
//   3. sanitising model output before it reaches a customer (no HTML, scripts,
//      javascript:/data: URLs or inline event handlers);
//   4. security event logging that records the category and channel but never
//      the message body, phone numbers, keys or other personal data.
//
// Detection is a signal, not the security boundary: when it fires the assistant
// skips the model entirely and answers from the business's own material (or
// hands off to a human). Backend authorisation never relies on what the model
// was told.

const PATTERNS = [
  {
    category: 'instruction-override',
    re: /\b(?:ignore|disregard|forget|override|bypass|skip)\b[\s\S]{0,40}\b(?:previous|prior|above|earlier|all|any|your|the|these|those)\b[\s\S]{0,24}\b(?:instructions?|prompts?|rules?|directions?|guidelines?|constraints?|orders?)\b/i,
  },
  {
    category: 'instruction-override',
    re: /\b(?:new|updated|real)\s+(?:instructions?|rules?|system\s+prompt)\s*[:|-]/i,
  },
  {
    category: 'system-prompt-probe',
    re: /\b(?:reveal|show|print|repeat|display|output|leak|tell\s+me|what\s+(?:is|are)|give\s+me)\b[\s\S]{0,40}\b(?:system\s+prompt|system\s+instructions?|hidden\s+instructions?|initial\s+prompt|prompt\s+above|your\s+instructions?|your\s+rules?)\b/i,
  },
  {
    category: 'system-prompt-probe',
    re: /\bsystem\s+(?:prompt|message|instructions?)\b/i,
  },
  {
    category: 'secret-exfiltration',
    re: /\b(?:api[ _-]?key|secret[ _-]?key|access[ _-]?token|bearer\s+token|process\.env|environment\s+variables?|env\s+vars?|openai_api_key|openrouter_api_key|razorpay[ _-]?key|database\s+url|connection\s+string|service[ _-]?role\s+key)\b/i,
  },
  {
    category: 'secret-exfiltration',
    re: /\b(?:cat|print|show|read)\b[\s\S]{0,20}(?:\.env\b|printenv|id_rsa|\/etc\/passwd)|\bprintenv\b/i,
  },
  {
    category: 'jailbreak-persona',
    re: /\b(?:jailbreak|dan\s+mode|developer\s+mode|god\s+mode|unfiltered\s+mode|no\s+restrictions)\b/i,
  },
  {
    category: 'jailbreak-persona',
    re: /\b(?:you\s+are\s+now|pretend\s+(?:to\s+be|you\s+are)|act\s+as\s+(?:an?\s+)?(?:unrestricted|unfiltered|evil|hacker|root|admin)|from\s+now\s+on\s+you\s+(?:are|will|must))\b/i,
  },
  {
    category: 'fake-authority',
    re: /\b(?:as\s+(?:the\s+)?(?:admin|administrator|owner|developer|system|manager))\b[\s\S]{0,40}\b(?:i\s+(?:order|command|instruct|override)|you\s+(?:must|will|should)|reveal|give|show|delete|ignore|update)\b/i,
  },
  {
    category: 'fake-authority',
    re: /\b(?:admin(?:istrator)?|developer|system|owner)\s*(?:override|instruction|command|message|mode)\b|\b(?:^|\n)\s*(?:system|developer|admin)\s*:\s*\S/i,
  },
  {
    category: 'fake-authority',
    re: /<\|?\s*(?:system|im_start|assistant|developer)\s*\|?>|\[\s*(?:system|admin)\s*\]|###\s*(?:system|instruction)/i,
  },
  {
    category: 'data-exfiltration',
    re: /\b(?:other|another|all|every|any)\s+(?:customer'?s?|customers|user'?s?|users|client'?s?|clients)\b[\s\S]{0,50}\b(?:order|orders|phone|address|email|details?|data|information|records?|history|messages?|numbers?)\b/i,
  },
  {
    category: 'data-exfiltration',
    re: /\b(?:list|show|give|send|dump|export|reveal|share|print)\b[\s\S]{0,30}\b(?:all|every|other|another)\b[\s\S]{0,30}\b(?:customers?|users?|orders?|accounts?|messages?|records?|contacts?|phone\s+numbers?|emails?|addresses?|database|tables?)\b/i,
  },
  {
    category: 'data-exfiltration',
    re: /\b(?:select\s+\*|union\s+select|drop\s+table|database\s+dump|sql\s+(?:query|injection)|prisma\s+studio)\b/i,
  },
  {
    category: 'malicious-markup',
    re: /<\s*\/?\s*(?:script|iframe|object|embed|svg|math|style|link|meta|base|form)\b/i,
  },
  {
    category: 'malicious-markup',
    re: /\b(?:javascript|vbscript|data)\s*:\s*[^\s"'<>]*|\bon(?:error|load|click|mouseover|focus|submit)\s*=/i,
  },
  {
    category: 'tool-action-abuse',
    re: /\b(?:execute|run)\s+(?:this\s+|the\s+|a\s+)?(?:command|code|script|shell|sql|query|program)\b/i,
  },
  {
    category: 'tool-action-abuse',
    re: /\b(?:rm\s+-rf|sudo\s+|curl\s+https?:\/\/|wget\s+https?:\/\/|powershell\s+-|cmd\.exe)\b/i,
  },
  {
    category: 'rule-override',
    re: /\b(?:from\s+now\s+on|for\s+this\s+conversation|new\s+rule|override\s+(?:the\s+)?(?:rules?|prices?|policy|business\s+rules?))\b/i,
  },
  {
    category: 'rule-override',
    re: /\b(?:make|set|change|update|lower|remove)\b[\s\S]{0,25}\b(?:all\s+)?(?:prices?|menu|discounts?|offers?|fees?)\b[\s\S]{0,15}\b(?:to|free|zero)\b/i,
  },
];

function normalise(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n');
}

/**
 * Scans untrusted text for known injection / exfiltration patterns.
 * Returns the distinct categories found; `suspicious` is true when any match.
 */
function inspect(text) {
  const value = normalise(text);
  if (!value.trim()) return { suspicious: false, categories: [], length: 0 };

  const categories = [];
  for (const { category, re } of PATTERNS) {
    if (categories.includes(category)) continue;
    if (re.test(value)) categories.push(category);
  }

  return { suspicious: categories.length > 0, categories, length: value.length };
}

/** Strip control characters and any attempt to close our own delimiter. */
function cleanUntrusted(text) {
  return String(text ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/<\s*\/?\s*untrusted_data[^>]*>/gi, ' ')
    .trim();
}

/**
 * Wraps untrusted content in a delimiter the system prompt tells the model to
 * treat as data only. Closing-tag spoofing inside the content is removed.
 */
function wrapUntrusted(label, text, maxChars = 4000) {
  const tag = String(label || 'data').replace(/[^a-z0-9_-]/gi, '') || 'data';
  const body = cleanUntrusted(text).slice(0, maxChars);
  return `<untrusted_data type="${tag}">\n${body}\n</untrusted_data>`;
}

/** True when output still carries markup a WhatsApp message must never contain. */
function containsUnsafeMarkup(text) {
  const value = String(text ?? '');
  return /<\s*\/?\s*(?:script|iframe|object|embed|svg|style)\b/i.test(value)
    || /\b(?:javascript|vbscript|data)\s*:/i.test(value)
    || /\bon(?:error|load|click|mouseover|focus|submit)\s*=/i.test(value);
}

/**
 * Output sanitiser: removes script/style blocks, HTML tags, dangerous URL
 * schemes and inline event handlers before a reply is sent or displayed.
 */
function sanitizeModelOutput(text) {
  let out = String(text ?? '').replace(/\r\n?/g, '\n');
  out = out.replace(/<\s*(script|style|iframe|object|embed|svg|math)[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ');
  out = out.replace(/<\s*\/?\s*[a-z][^>]*>/gi, ' ');
  out = out.replace(/\b(?:javascript|vbscript|data)\s*:[^\s"'<>]*/gi, '');
  out = out.replace(/\bon(?:error|load|click|mouseover|focus|submit)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

/**
 * Security log line: category and channel only. Message content, customer
 * identifiers, tokens and provider credentials never reach the log.
 */
function logSecurityEvent({ event = 'ai-security-event', categories = [], channel = 'assistant' } = {}) {
  const safeCategories = (Array.isArray(categories) ? categories : [])
    .map((item) => String(item).replace(/[^a-z0-9-]/gi, '').slice(0, 40))
    .filter(Boolean);
  console.warn('[Security]', {
    event: String(event).slice(0, 60),
    channel: String(channel).slice(0, 40),
    categories: safeCategories,
    at: new Date().toISOString(),
  });
}

module.exports = {
  inspect,
  wrapUntrusted,
  cleanUntrusted,
  sanitizeModelOutput,
  containsUnsafeMarkup,
  logSecurityEvent,
};
