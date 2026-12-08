// The shown form of a number, a date or an amount in a locale (docs/contracts/locale.md, "Numbers and dates"). src/locale.js
// has the locale of the page. A result is a text only for the display. Intl can add direction marks and can change with the
// browser, so the kit never compares, stores or sends it.

// The formats of each type of a source column and of a contract field. An integer field has the formats of a number.
export const FORMATS = Object.freeze({
  number: Object.freeze(['number', 'percent', 'currency']), date: Object.freeze(['date']), text: Object.freeze(['date-time']),
});
// A text field of a contract can also have the format name, which is a rule of the fill check and not a shown form.
const KNOWN = new Set([...Object.values(FORMATS).flat(), 'name']);
const CURRENCY = /^[A-Z]{3}$/;
// Intl accepts 20 decimals in each browser that the kit supports.
const MAX_DECIMALS = 20;
const DATE = /^[1-9]\d{3}-\d{2}-\d{2}$/;
// The shown form has no part of a second, so only a part with zeros has a form.
const DATE_TIME = /^([1-9]\d{3}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.0+)?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

// The words of a format for a model. Without them, a model can give 7 for 7 %, and the page shows 700 %.
export function formatWords({ type, format, currency }) {
  if (format === 'percent') return type === 'integer' ? 'a ratio, 1 is 100 %' : 'a ratio, 0.07 is 7 %';
  if (format === 'currency') return `an amount in ${currency}`;
  return format === 'date-time' ? 'a date and time as YYYY-MM-DDTHH:MM:SSZ, or with an offset such as +02:00 and no Z' : null;
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// The problem of { format, currency }, or null. The key names the wrong part.
export function formatProblem({ format, currency }, formats = KNOWN) {
  if (format !== undefined && ![...formats].includes(format)) {
    return { key: 'format', detail: [...formats].length ? `must be one of ${[...formats].join(', ')}` : 'the type has no format' };
  }
  if (format === 'currency') return typeof currency === 'string' && CURRENCY.test(currency) ? null : { key: 'currency', detail: 'must be a currency code of 3 capital letters' };
  return currency === undefined ? null : { key: 'currency', detail: 'only the format currency has a currency code' };
}

// The formats of a field of a contract. With no type, each format is permitted.
function formatsOf(type) {
  if (type === undefined) return KNOWN;
  const own = type === 'integer' ? 'number' : type;
  return [...(Object.hasOwn(FORMATS, own) ? FORMATS[own] : []), ...(type === 'text' ? ['name'] : [])];
}

export function checkFormat(options) {
  const problem = isObject(options) ? formatProblem(options, formatsOf(options.type)) : { key: 'options', detail: 'must be an object' };
  if (problem) throw new TypeError(`formatValue: ${problem.key}: ${problem.detail}`);
}

const isDay = (text) => {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
};

// The formatter of a locale: (value, { type, format, currency }) gives the shown form, or null for a value that keeps its raw text.
export function formatter(tag, timeZone) {
  if (!Intl.NumberFormat.supportedLocalesOf(tag).length || !Intl.DateTimeFormat.supportedLocalesOf(tag).length) return () => null;
  const calendar = new Intl.Locale(tag).calendar ? {} : { calendar: 'gregory' };
  const made = new Map();
  const formatOf = (key, make) => {
    if (!made.has(key)) made.set(key, make());
    return made.get(key);
  };
  const number = (value, format, currency) => {
    // The raw text has each digit of the number. Intl reads it with no change, and it rounds no decimal.
    const raw = String(value);
    if (!Number.isFinite(value) || raw.includes('e') || (raw.split('.')[1]?.length ?? 0) > MAX_DECIMALS) return null;
    const style = { number: {}, percent: { style: 'percent' }, currency: { style: 'currency', currency } }[format] ?? { useGrouping: false };
    return formatOf(`${format} ${currency}`, () => new Intl.NumberFormat(tag, { ...style, maximumFractionDigits: MAX_DECIMALS })).format(raw);
  };
  return (value, { type, format, currency }) => {
    if (typeof value === 'number') return number(value, format, currency);
    if (typeof value !== 'string') return null;
    if (format === 'date' || type === 'date') {
      // A date has no time, so it has no time zone.
      return DATE.test(value) && isDay(value) ? formatOf('date', () => new Intl.DateTimeFormat(tag, { ...calendar, dateStyle: 'medium', timeZone: 'UTC' }))
        .format(new Date(`${value}T00:00:00Z`)) : null;
    }
    if (format !== 'date-time') return null;
    const day = DATE_TIME.exec(value)?.[1];
    return day && isDay(day) ? formatOf('date-time', () => new Intl.DateTimeFormat(tag, { ...calendar, dateStyle: 'medium', timeStyle: 'long', timeZone }))
      .format(new Date(value)) : null;
  };
}
