// The locale of the kit and the text table (docs/contracts/locale.md). src/locale/texts.json has each kit text in English
// with its key. A page gives its translations with setLocale. With no locale, each text is the plain English text.
// The errors for a developer and the texts for a model have no key.
import ENGLISH from './locale/texts.json' with { type: 'json' };
import { checkFormat, formatter } from './format.js';

const MAX_TEXT = 300;
// The maximum length of the locale in src/replay/record-v1.schema.json.
const MAX_TAG = 255;
// A text that goes into a field of a fill has the limit of the field in the contract: the label of an action button, and the
// shortest field that can show the value of a source, which is a category of a chart.
const LIMITS = { 'approval.approve': 40, 'approval.reject': 40, 'common.no': 80, 'common.no_value': 80, 'common.yes': 80 };
const OPTIONS = new Set(['texts', 'timeZone']);
const PLURALS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
// The labels that a component shows in the same place for different states, and the labels or the accessible names of controls
// that show together. A person must see a different label for each state, and hear a different name for each control.
const STATE_SETS = [
  ['action.pending', 'action.done', 'action.not_done'],
  ['actor.human', 'actor.agent', 'actor.system'],
  ['author.human', 'author.agent', 'author.system'],
  ['approval.approved', 'approval.pending', 'approval.rejected'],
  ['approval.awaiting', 'approval.confirm_approve', 'approval.confirm_reject', 'approval.approved', 'approval.rejected',
    'approval.unavailable', 'action.pending', 'action.not_done'],
  ['approval.approve', 'approval.reject'],
  ['diff.added', 'diff.removed', 'diff.changed', 'diff.unchanged'],
  ['diff.count_added', 'diff.count_removed', 'diff.count_changed', 'diff.count_unchanged', 'diff.no_changes'],
  ['diff.before', 'diff.after'],
  ['replay.full', 'replay.partial', 'replay.refused'],
  ['action.pending', 'action.not_done', 'queue.unreadable'],
  ['action.retry', 'action.cancel', 'queue.dismiss', 'upload.remove'],
  ['action.retry_name', 'action.cancel_name', 'queue.dismiss_name', 'upload.remove_name'],
  ['action.cancel', 'form.save'],
  ['action.cancel', 'rich_text.link_apply'],
  ['card.expand', 'card.collapse'],
  ['card.expand_name', 'card.collapse_name'],
  ['card.expand_all', 'card.collapse_all'],
  ['nav.previous', 'nav.next'],
  ['nav.previous_name', 'nav.next_name'],
  ['field.minimum', 'field.maximum'],
  ['field.minimum_name', 'field.maximum_name'],
  ['field.start_date', 'field.end_date'],
  ['rich_text.paragraph', 'rich_text.heading_one', 'rich_text.heading_two', 'rich_text.heading_three', 'rich_text.bullets', 'rich_text.numbers',
    'rich_text.quote', 'rich_text.code_block', 'rich_text.strong', 'rich_text.emphasis', 'rich_text.code', 'rich_text.link'],
  ['grid.changed', 'action.pending', 'action.not_done'],
  ['grid.changed', 'action.pending', 'action.not_done', 'field.state_invalid', 'field.state_proposed', 'field.state_stale'],
  ['form.changed', 'action.pending', 'action.not_done', 'field.state_invalid', 'field.state_proposed', 'field.state_stale'],
  ['action.pending', 'upload.uploading', 'action.done', 'action.not_done'],
  ['source.ready', 'source.stale', 'source.empty', 'source.error'],
  ['check.pending', 'check.passed', 'check.failed', 'check.unknown'],
  ['service.up', 'service.refused', 'service.unreachable'],
  ['run.pending', 'run.running', 'run.done', 'run.failed'],
  ['run.pending', 'run.in_progress', 'run.done', 'run.failed', 'run.skipped'],
  ['nav.done', 'nav.current', 'nav.later'],
  ['form.judgment', 'form.correction', 'form.override'],
  ['field.on', 'field.off'],
  ['common.yes', 'common.no'],
  ['table.ascending', 'table.descending'],
  ['upload.to_upload', 'upload.uploading_files', 'upload.no_receipt', 'upload.done_files', 'upload.not_done_files'],
  ['queue.count_pending', 'queue.count_not_done', 'queue.count_unreadable', 'queue.none'],
  ['table.sorted_ascending', 'table.sorted_descending'],
  ['copy.copied', 'copy.not_copied'],
];
// The types of an actor. A person reads the type next to a name that the actor can select.
const TYPE_SETS = [['actor.human', 'actor.agent', 'actor.system'], ['author.human', 'author.agent', 'author.system']];
// The text around a label, if the component shows the label only in that text.
const AROUND = { 'queue.count_pending': 'queue.summary', 'queue.count_not_done': 'queue.summary', 'queue.count_unreadable': 'queue.summary' };
// The texts that the kit stores or sends in English, for each kind of field. A text of the page or of a service can go into the
// same field. action is the message of an action, label the label of an action in the offline queue, entry the label of an entry
// that the queue cannot read, source the reason of a source, run the detail of a run step, steps the label of the run steps, and
// refusal an error or a fallback text of the message reader.
const MESSAGES = {
  action: ['action.waiting', 'action.no_receipt', 'action.canceled', 'action.canceled_unknown', 'action.unconfirmed', 'action.not_sent',
    'action.saved_before_edit', 'queue.rejected', 'queue.full', 'queue.not_kept', 'queue.closed', 'queue.earlier', 'queue.not_removed',
    'queue.too_old', 'queue.too_old_tried', 'queue.too_large', 'queue.same_key'],
  label: ['approval.approve', 'approval.reject'],
  entry: ['queue.saved_unreadable'],
  source: ['source.bad_request', 'source.no_answer', 'source.failed', 'source.bad_result', 'source.too_old'],
  run: ['run.ended', 'run.stopped'],
  steps: ['run.earlier', 'run.steps'],
  refusal: ['refusal.part_type', 'refusal.actor'],
};

const PLACEHOLDER = /\{([a-z_]+)\}/g;
const MARKUP = /<[a-z/!?]/iu;
// Control characters, line separators, parts of a character, and the marks that change the direction of a text.
const REFUSED = /[\p{Cc}\p{Cs}\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
const VISIBLE = /(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}]/u;
const IGNORED = /[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu;
const RTL_SCRIPTS = new Set(['Adlm', 'Arab', 'Hebr', 'Mand', 'Nkoo', 'Rohg', 'Samr', 'Syrc', 'Thaa']);
const ENGLISH_PLURAL = new Intl.PluralRules('en');
const ISOLATE = ['\u2068', '\u2069'];
// [key, pattern] of each English form of the stored texts. A group of the pattern has the name of its placeholder.
const PATTERNS = Object.fromEntries(Object.entries(MESSAGES).map(([kind, keys]) => [kind, keys.flatMap((key) =>
  (typeof ENGLISH[key] === 'string' ? [ENGLISH[key]] : Object.values(ENGLISH[key])).map((text) => [key, new RegExp(`^${text.replace(/[().?]/g, '\\$&')
    .replace(PLACEHOLDER, (_, name) => `(?<${name}>${name === 'count' ? '\\d+' : '.+'})`)}$`, 's')]))]));

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isPlain = (value) => isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const placeholders = (text) => [...text.matchAll(PLACEHOLDER)].map(([, name]) => name);

// { tag, dir, texts, plural, format } after setLocale.
let current = null;
let shown = false;
// The tag of the locale, or null with no locale.
export const localeTag = () => current?.tag ?? null;

// A kit text in a locale. It is a String, so each use of a text also accepts it. src/render/dom.js shows its pieces with
// their language: a piece is { text } of the kit, or { value } with a list of texts of the page and other kit texts.
// In a locale that goes from right to left, the plain text isolates each value, also in an English text. key is the key of the text.
export class KitText extends String {
  constructor(pieces, lang, dir, isolated, key) {
    const [open, close] = isolated ? ISOLATE : ['', ''];
    super(pieces.map(({ text, value }) => text ?? open + value.join('') + close).join(''));
    Object.assign(this, { pieces, lang, dir, key });
  }
}

function piecesOf(text, values) {
  const pieces = [];
  let start = 0;
  for (const match of text.matchAll(PLACEHOLDER)) {
    if (match.index > start) pieces.push({ text: text.slice(start, match.index) });
    if (!own(values, match[1])) throw new Error(`locale: no value for ${match[0]}`);
    pieces.push({ value: [values[match[1]]].flat() });
    start = match.index + match[0].length;
  }
  if (start < text.length) pieces.push({ text: text.slice(start) });
  return pieces;
}

// The text of a key. values gives the value of each placeholder: a text, a number, a kit text or a list of them.
// A plural text uses the value count. The result is a plain string with no locale, and a KitText with a locale.
export function t(key, values = {}) {
  const { pieces, lang, dir } = textPieces(key, values);
  if (!lang) return pieces.map((piece) => piece.text ?? piece.value.join('')).join('');
  return new KitText(pieces, lang, dir, current.dir === 'rtl', key);
}

// The pieces of the text of a key, with its language and its direction. With no locale, lang is null.
export function textPieces(key, values = {}) {
  if (!own(ENGLISH, key)) throw new Error(`locale: unknown key ${key}`);
  shown = true;
  const translated = current?.texts.get(key);
  const entry = translated ?? ENGLISH[key];
  const plural = translated ? current.plural : ENGLISH_PLURAL;
  const text = typeof entry === 'string' ? entry : entry[plural?.select(values.count)] ?? entry.other;
  const pieces = piecesOf(text, values);
  // A number in a translation has the form of the locale. An English text in a different locale keeps its digits.
  if (translated) for (const piece of pieces) piece.value &&= piece.value.map((value) => (typeof value === 'number' ? current.format(value, { format: 'number' }) ?? value : value));
  if (!current) return { pieces, lang: null, dir: null };
  return translated ? { pieces, lang: current.tag, dir: current.dir } : { pieces, lang: 'en', dir: 'ltr' };
}

// The text of a value that the page or a model gave, for el() and setText(). options has the keys type, format and currency of a
// source column or a contract field. With a locale, a number and a date have the form of the locale, with its language.
// Each other value has its raw text, and a null value is empty.
export function valueText(value, options = {}) {
  shown = true;
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? t('common.yes') : t('common.no');
  const words = current?.format(value, options) ?? null;
  return words === null || words === String(value) ? String(value) : new KitText([{ text: words }], current.tag, current.dir, false);
}

// The same text as a string, for an element of the application. An unknown format or a currency with no code causes a TypeError.
export function formatValue(value, options = {}) {
  checkFormat(options);
  return String(valueText(value, options));
}

// The stored text of a field, as a person sees it. kind is a kind of MESSAGES. If it is a text of the kit, the result is its
// translation. Each other text is a text of the page or of a service and stays as it is. Use it only for a field that the kit writes.
export function kitMessage(message, kind = 'action') {
  if (!current) return message;
  for (const [key, pattern] of PATTERNS[kind]) {
    const match = pattern.exec(message);
    const { count, label } = match?.groups ?? {};
    if (match) return t(key, { count: Number(count), label: label && kitMessage(label, kind) });
  }
  return message;
}

function textError(text, english, { limit = MAX_TEXT, optional = false } = {}) {
  if (typeof text !== 'string' || text.trim() === '' || [...text].length > limit) return `must be text of 1 to ${limit} characters`;
  if (REFUSED.test(text)) return 'must not have a control character or a direction mark';
  if (MARKUP.test(text)) return 'must be plain text, not markup';
  const words = text.replace(PLACEHOLDER, '');
  if (/[{}]/.test(words)) return 'a brace must be a part of a placeholder';
  if (VISIBLE.test(english.replace(PLACEHOLDER, '')) && !VISIBLE.test(words)) return 'must have a letter or a digit';
  const [given, expected] = [placeholders(text), placeholders(english)];
  const extra = given.find((name) => !expected.includes(name));
  if (extra) return `the English text has no placeholder {${extra}}`;
  const twice = given.find((name, index) => given.indexOf(name) < index);
  if (twice) return `the placeholder {${twice}} must be in the text one time only`;
  const missing = optional ? undefined : expected.find((name) => !given.includes(name));
  if (missing) return `the placeholder {${missing}} is missing`;
  // With no character between them, a part of a name can look like a part of the type of an actor.
  return expected.includes('type') && text.replace(IGNORED, '').includes('}{') ? 'must have a character between two placeholders' : '';
}

function entryErrors(key, value, categories) {
  const path = `texts.${key}`;
  if (!own(ENGLISH, key)) return [`${path}: unknown key`];
  const english = ENGLISH[key];
  if (typeof english === 'string') {
    const error = textError(value, english, { limit: LIMITS[key] });
    return error ? [`${path}: ${error}`] : [];
  }
  if (!isObject(value)) return [`${path}: must be an object with the plural forms of the locale`];
  if (!own(value, 'other')) return [`${path}.other: a required form is missing`];
  return Object.entries(value).flatMap(([form, text]) => {
    if (!categories.has(form)) return [`${path}.${form}: the locale has no such plural form`];
    const error = textError(text, english.other, { optional: form !== 'other' });
    return error ? [`${path}.${form}: ${error}`] : [];
  });
}

// Two labels are equal if a person sees no difference: the letter case, the space, the invisible characters and the
// punctuation at the end do not count. Upper case also makes the two lowercase forms of one letter equal.
const seen = (text) => text.normalize('NFKC').replace(IGNORED, '').replace(/\s+/gu, ' ').replace(/[\p{P}\s]+$/u, '').trim().toUpperCase();

function stateErrors(texts) {
  const entryOf = (key) => texts.get(key) ?? ENGLISH[key];
  // Each plural form is a label. In a set with a count, a number is not a difference, because two states can have the same number.
  const labelsOf = (key, counted) => {
    const entry = entryOf(key);
    const around = AROUND[key] ? entryOf(AROUND[key]) : '{counts}';
    return (typeof entry === 'string' ? [entry] : Object.values(entry)).map((text) => around.replace('{counts}', () => text))
      .map((text) => seen(counted ? text.replace('{count}', '').replace(/\p{N}/gu, '') : text));
  };
  const equal = STATE_SETS.flatMap((keys) => {
    const counted = keys.some((key) => typeof ENGLISH[key] !== 'string');
    const labels = keys.map((key) => labelsOf(key, counted));
    return keys.flatMap((key, index) => {
      const first = labels.findIndex((other) => other.some((label) => labels[index].includes(label)));
      return first < index ? [`texts.${key}: must be different from ${keys[first]}`] : [];
    });
  });
  // If one type is the start or the end of another type, a name or an id can complete it: Agent and IA Tray, or Agent IA and
  // Tray. A letter, a mark or a digit next to the type makes a different word, for example in a compound.
  const parts = TYPE_SETS.flatMap((keys) => keys.flatMap((key) => {
    const label = seen(entryOf(key));
    const part = keys.find((other) => {
      const type = seen(entryOf(other));
      return (label.startsWith(type) && /^[^\p{L}\p{M}\p{N}]/u.test(label.slice(type.length)))
        || (label.endsWith(type) && /[^\p{L}\p{M}\p{N}]$/u.test(label.slice(0, label.length - type.length)));
    });
    return part ? [`texts.${key}: must not start or end with the label of ${part}`] : [];
  }));
  return [...new Set([...equal, ...parts])];
}

function zoneOf(timeZone) {
  try {
    if (typeof timeZone === 'string') return new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
  } catch { /* The error below is the same for each zone that is not valid. */ }
  throw new TypeError('setLocale: timeZone must be the name of a time zone, for example Europe/Berlin');
}

function tagOf(tag) {
  try {
    const name = typeof tag === 'string' ? new Intl.Locale(tag).toString() : null;
    if (name !== null && name.length <= MAX_TAG) return name;
  } catch { /* The error below is the same for each tag that is not valid. */ }
  throw new TypeError(`setLocale: the locale must be a language tag of ${MAX_TAG} characters or less, for example de-DE`);
}

// Set the locale of the kit, before the first component shows. texts gives the translations { <key>: text }. A key with no
// translation shows the English text. timeZone gives the zone of each date and time, and the default is UTC. A second call before the first kit text replaces the locale and the full table.
// An error refuses the full call with a TypeError.
export function setLocale(locale, options = {}) {
  const tag = tagOf(locale);
  if (shown) throw new TypeError('setLocale: the kit already showed a text. Set the locale before define, and load the page again for a new locale');
  if (!isObject(options)) throw new TypeError('setLocale: the options must be an object');
  const unknown = Object.keys(options).find((key) => !OPTIONS.has(key));
  if (unknown !== undefined) throw new TypeError(`setLocale: unknown option ${unknown}`);
  const { texts: given = {}, timeZone = 'UTC' } = options;
  const zone = zoneOf(timeZone);
  if (!isPlain(given)) throw new TypeError('setLocale: texts must be an object');
  let table;
  try {
    table = structuredClone(given);
  } catch {
    throw new TypeError('setLocale: texts must be data');
  }
  // If Intl does not have the locale, it uses the locale of the device. Then the kit uses only the form other.
  const plural = Intl.PluralRules.supportedLocalesOf(tag).length ? new Intl.PluralRules(tag) : null;
  const categories = plural ? new Set(plural.resolvedOptions().pluralCategories) : PLURALS;
  const entries = Object.entries(table);
  const errors = entries.flatMap(([key, value]) => entryErrors(key, value, categories));
  const texts = new Map(entries);
  if (!errors.length) errors.push(...stateErrors(texts));
  if (errors.length) throw new TypeError(`setLocale: ${errors.join('; ')}`);
  const dir = RTL_SCRIPTS.has(new Intl.Locale(tag).maximize().script) ? 'rtl' : 'ltr';
  current = { tag, dir, texts, plural, format: formatter(tag, zone) };
}

// The English table, for a translation tool. docs/contracts/texts.md has the same list.
export function kitTexts() {
  return Object.freeze(Object.fromEntries(Object.entries(ENGLISH).map(([key, text]) => [key, typeof text === 'string' ? text : Object.freeze({ ...text })])));
}
