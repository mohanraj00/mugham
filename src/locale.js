// The locale of the kit and the text table (docs/contracts/locale.md). src/locale/texts.json has each kit text in English
// with its key. A page gives its translations with setLocale. With no locale, each text is the plain English text.
// The errors for a developer and the texts for a model have no key.
import ENGLISH from './locale/texts.json' with { type: 'json' };

const MAX_TEXT = 300;
const OPTIONS = new Set(['texts']);
const PLURALS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
// The labels of the states of one thing. A person must see a different label for each state.
const STATE_SETS = [['action.pending', 'action.done', 'action.not_done'], ['copy.copied', 'copy.not_copied']];
// The sentences that the kit writes into the message of an action. A message of a service goes into the same field.
const MESSAGES = new Map(['action.waiting', 'action.no_receipt', 'action.canceled', 'action.canceled_unknown', 'action.unconfirmed',
  'action.not_sent', 'action.saved_before_edit'].map((key) => [ENGLISH[key], key]));

const PLACEHOLDER = /\{([a-z_]+)\}/g;
const MARKUP = /<[a-z/!?]/iu;
// Control characters, line separators, parts of a character, and the marks that change the direction of a text.
const REFUSED = /[\p{Cc}\p{Cs}\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
const VISIBLE = /(?!\p{Default_Ignorable_Code_Point})[\p{L}\p{N}]/u;
const IGNORED = /[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu;
const RTL_SCRIPTS = new Set(['Adlm', 'Arab', 'Hebr', 'Mand', 'Nkoo', 'Rohg', 'Samr', 'Syrc', 'Thaa']);
const ENGLISH_PLURAL = new Intl.PluralRules('en');
const ISOLATE = ['\u2068', '\u2069'];

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isPlain = (value) => isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const placeholders = (text) => new Set([...text.matchAll(PLACEHOLDER)].map(([, name]) => name));

// { tag, dir, texts, plural } after setLocale.
let current = null;
let shown = false;

// A kit text in a locale. It is a String, so each use of a text also accepts it. src/render/dom.js shows its pieces with
// their language: a piece is { text } of the kit, or { value } with a list of texts of the page and other kit texts.
// In a locale that goes from right to left, the plain text isolates each value, also in an English text.
export class KitText extends String {
  constructor(pieces, lang, dir, isolated) {
    const [open, close] = isolated ? ISOLATE : ['', ''];
    super(pieces.map(({ text, value }) => text ?? open + value.join('') + close).join(''));
    Object.assign(this, { pieces, lang, dir });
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
  if (!own(ENGLISH, key)) throw new Error(`locale: unknown key ${key}`);
  shown = true;
  const translated = current?.texts.get(key);
  const entry = translated ?? ENGLISH[key];
  const plural = translated ? current.plural : ENGLISH_PLURAL;
  const text = typeof entry === 'string' ? entry : entry[plural?.select(values.count)] ?? entry.other;
  const pieces = piecesOf(text, values);
  if (!current) return pieces.map((piece) => piece.text ?? piece.value.join('')).join('');
  const isolated = current.dir === 'rtl';
  return translated ? new KitText(pieces, current.tag, current.dir, isolated) : new KitText(pieces, 'en', 'ltr', isolated);
}

// The message of an action, as a person sees it. If the message is a sentence of the kit, the result is its translation.
// Each other message is a text of the service and stays as it is. Use it only for a field that the kit writes.
export function kitMessage(message) {
  return current && MESSAGES.has(message) ? t(MESSAGES.get(message)) : message;
}

function textError(text, english, optional = false) {
  if (typeof text !== 'string' || text.trim() === '' || [...text].length > MAX_TEXT) return `must be text of 1 to ${MAX_TEXT} characters`;
  if (REFUSED.test(text)) return 'must not have a control character or a direction mark';
  if (MARKUP.test(text)) return 'must be plain text, not markup';
  const words = text.replace(PLACEHOLDER, '');
  if (/[{}]/.test(words)) return 'a brace must be a part of a placeholder';
  if (VISIBLE.test(english.replace(PLACEHOLDER, '')) && !VISIBLE.test(words)) return 'must have a letter or a digit';
  const [given, expected] = [placeholders(text), placeholders(english)];
  const extra = [...given].find((name) => !expected.has(name));
  if (extra) return `the English text has no placeholder {${extra}}`;
  const missing = optional ? undefined : [...expected].find((name) => !given.has(name));
  return missing ? `the placeholder {${missing}} is missing` : '';
}

function entryErrors(key, value, categories) {
  const path = `texts.${key}`;
  if (!own(ENGLISH, key)) return [`${path}: unknown key`];
  const english = ENGLISH[key];
  if (typeof english === 'string') {
    const error = textError(value, english);
    return error ? [`${path}: ${error}`] : [];
  }
  if (!isObject(value)) return [`${path}: must be an object with the plural forms of the locale`];
  if (!own(value, 'other')) return [`${path}.other: a required form is missing`];
  return Object.entries(value).flatMap(([form, text]) => {
    if (!categories.has(form)) return [`${path}.${form}: the locale has no such plural form`];
    const error = textError(text, english.other, form !== 'other');
    return error ? [`${path}.${form}: ${error}`] : [];
  });
}

// Two labels are equal if a person sees no difference: the letter case, the space and the invisible characters do not count.
// Upper case also makes the two lowercase forms of one letter equal.
const seen = (text) => text.normalize('NFKC').replace(IGNORED, '').replace(/\s+/gu, ' ').trim().toUpperCase();

function stateErrors(texts) {
  return STATE_SETS.flatMap((keys) => {
    const labels = keys.map((key) => seen(texts.get(key) ?? ENGLISH[key]));
    return keys.flatMap((key, index) => {
      const first = labels.indexOf(labels[index]);
      return first < index ? [`texts.${key}: must be different from ${keys[first]}`] : [];
    });
  });
}

function tagOf(tag) {
  try {
    if (typeof tag === 'string') return new Intl.Locale(tag).toString();
  } catch { /* The error below is the same for each tag that is not valid. */ }
  throw new TypeError('setLocale: the locale must be a language tag, for example de-DE');
}

// Set the locale of the kit, before the first component shows. texts gives the translations { <key>: text }. A key with no
// translation shows the English text. A second call before the first kit text replaces the locale and the full table.
// An error refuses the full call with a TypeError.
export function setLocale(locale, options = {}) {
  const tag = tagOf(locale);
  if (shown) throw new TypeError('setLocale: the kit already showed a text. Set the locale before define, and load the page again for a new locale');
  if (!isObject(options)) throw new TypeError('setLocale: the options must be an object');
  const unknown = Object.keys(options).find((key) => !OPTIONS.has(key));
  if (unknown !== undefined) throw new TypeError(`setLocale: unknown option ${unknown}`);
  const { texts: given = {} } = options;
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
  current = { tag, dir, texts, plural };
}

// The English table, for a translation tool. docs/contracts/texts.md has the same list.
export function kitTexts() {
  return Object.freeze(Object.fromEntries(Object.entries(ENGLISH).map(([key, text]) => [key, typeof text === 'string' ? text : Object.freeze({ ...text })])));
}
