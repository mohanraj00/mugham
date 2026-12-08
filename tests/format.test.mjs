// The formats of numbers, dates and amounts (mohanraj00/mugham#316). The expected results are hand-written from the issue and
// docs/contracts/locale.md. The marks that Intl adds for the direction are not a part of the expected text, so a case removes
// them. The kit has one locale for each document, so each case loads its own copy of the module.
import assert from 'node:assert/strict';
import { test } from 'node:test';

let copies = 0;
const load = () => import(`../src/locale.js?format=${copies += 1}`);
async function inLocale(tag, options) {
  const kit = await load();
  if (tag) kit.setLocale(tag, options);
  return kit;
}
// A no-break space looks like a space, and a direction mark is not visible.
const plain = (text) => text.replace(/[‎‏؜]/g, '').replace(/[  ]/g, ' ');
const EUR = { format: 'currency', currency: 'EUR' };

const RESULTS = {
  'de-DE': [
    [1234.5, {}, '1234,5'],
    [2026, {}, '2026'],
    [1234.5, { format: 'number' }, '1.234,5'],
    [0.07, { format: 'percent' }, '7 %'],
    [0.0725, { format: 'percent' }, '7,25 %'],
    [1234.5, EUR, '1.234,50 €'],
    [1234.567, EUR, '1.234,567 €'],
    [-1234.5, EUR, '-1.234,50 €'],
    [0, EUR, '0,00 €'],
    ['2026-12-01', { format: 'date' }, '01.12.2026'],
    ['2026-12-01', { type: 'date' }, '01.12.2026'],
  ],
  'en-US': [
    [1234.5, {}, '1234.5'],
    [1234.5, { format: 'number' }, '1,234.5'],
    [0.0725, { format: 'percent' }, '7.25%'],
    [1234.567, EUR, '€1,234.567'],
    ['2026-12-01', { format: 'date' }, 'Dec 1, 2026'],
  ],
  'he-IL': [
    [1234.5, {}, '1234.5'],
    [1234.5, { format: 'number' }, '1,234.5'],
    [0.07, { format: 'percent' }, '7%'],
    [1234.5, EUR, '1,234.50 €'],
    ['2026-12-01', { format: 'date' }, '1 בדצמ׳ 2026'],
  ],
  'ar-EG': [
    [1234.5, {}, '١٢٣٤٫٥'],
    [1234.5, { format: 'number' }, '١٬٢٣٤٫٥'],
    [0.07, { format: 'percent' }, '٧٪'],
    [1234.5, EUR, '١٬٢٣٤٫٥٠ €'],
    ['2026-12-01', { format: 'date' }, '٠١/١٢/٢٠٢٦'],
  ],
};

for (const [tag, rows] of Object.entries(RESULTS)) {
  test(`formatValue gives the form of ${tag}`, async () => {
    const { formatValue } = await inLocale(tag);
    for (const [value, options, expected] of rows) {
      const text = formatValue(value, options);
      assert.equal(typeof text, 'string');
      assert.equal(plain(text), expected, JSON.stringify([value, options]));
    }
  });
}

test('a date and time shows in the time zone of the page, with the name of the zone', async () => {
  const at = ['2026-12-01T23:30:00Z', { format: 'date-time' }];
  const berlin = await inLocale('de-DE', { timeZone: 'Europe/Berlin' });
  assert.equal(plain(berlin.formatValue(...at)), '02.12.2026, 00:30:00 MEZ');
  assert.equal(plain(berlin.formatValue('2026-12-02T01:30:00+02:00', { format: 'date-time' })), '02.12.2026, 00:30:00 MEZ');
  const utc = await inLocale('de-DE');
  assert.equal(plain(utc.formatValue(...at)), '01.12.2026, 23:30:00 UTC');
});

test('a date and time with a part of a second shows its raw text, because the form of the locale has no such part', async () => {
  const { formatValue } = await inLocale('de-DE', { timeZone: 'Europe/Berlin' });
  const at = (value) => plain(formatValue(value, { format: 'date-time' }));
  for (const value of ['2026-12-01T23:30:00.9999Z', '2026-12-01T23:30:00.9990Z', '2026-12-01T23:30:00.001+02:00']) assert.equal(at(value), value);
  for (const value of ['2026-12-01T23:30:00.0Z', '2026-12-01T23:30:00.000Z']) assert.equal(at(value), '02.12.2026, 00:30:00 MEZ', value);
});

test('a date has no time zone, so a zone before UTC or after UTC does not change the day', async () => {
  for (const timeZone of ['Pacific/Honolulu', 'Pacific/Auckland', 'UTC']) {
    const { formatValue } = await inLocale('de-DE', { timeZone });
    assert.equal(formatValue('2026-12-01', { format: 'date' }), '01.12.2026', timeZone);
  }
});

test('a date uses the Gregorian calendar, unless the tag names a calendar', async () => {
  const thai = await inLocale('th-TH');
  assert.match(thai.formatValue('2026-12-01', { format: 'date' }), /2026/);
  const buddhist = await inLocale('th-TH-u-ca-buddhist');
  assert.match(buddhist.formatValue('2026-12-01', { format: 'date' }), /2569/);
});

// The text of a cell in release 1.2.1.
const RAW = [[null, {}, ''], [undefined, {}, ''], [true, {}, 'Yes'], [false, EUR, 'No'], ['MOSS', EUR, 'MOSS'], ['12', { format: 'number' }, '12'],
  ['2026-02-30', { format: 'date' }, '2026-02-30'], ['2026-12-01', {}, '2026-12-01'], ['soon', { type: 'date' }, 'soon'],
  ['soon', { format: 'date-time' }, 'soon'], [-0, {}, '0']];

test('each other value of a cell shows its raw text', async () => {
  for (const tag of [null, 'de-DE']) {
    const { formatValue } = await inLocale(tag);
    for (const [value, options, expected] of RAW) assert.equal(formatValue(value, options), expected, JSON.stringify([tag, value, options]));
  }
});

test('with no locale, or with a locale that Intl does not have, each value shows its raw text', async () => {
  for (const tag of [null, 'qaa']) {
    const { formatValue } = await inLocale(tag);
    for (const [value, options] of Object.values(RESULTS).flat()) assert.equal(formatValue(value, options), String(value), tag);
    assert.equal(formatValue('2026-12-01T23:30:00Z', { format: 'date-time' }), '2026-12-01T23:30:00Z');
  }
});

test('a value that Intl cannot show in full shows its raw text', async () => {
  const { formatValue } = await inLocale('de-DE');
  for (const value of [1e-21, 5e-324, 1e21, -1.5e300, 0.0000012345678901234567]) {
    for (const options of [{}, { format: 'number' }, { format: 'percent' }, EUR]) assert.equal(formatValue(value, options), String(value));
  }
  assert.equal(formatValue(0.1 + 0.2), '0,30000000000000004');
  for (const value of ['0099-01-02', '0999-12-31']) assert.equal(formatValue(value, { format: 'date' }), value);
  assert.equal(formatValue('1000-01-01', { format: 'date' }), '01.01.1000');
  for (const value of ['2026-12-01T23:30:00', '2026-02-30T10:00:00Z', '2026-12-01T24:00:00Z', '2026-12-01T10:60:00Z', '0099-01-02T10:00:00Z', '2026-12-01T10:00:00+25:00']) {
    assert.equal(formatValue(value, { format: 'date-time' }), value);
  }
});

test('formatValue reads the keys of a contract field, and it refuses an unknown format or a currency with no code', async () => {
  for (const tag of [null, 'de-DE']) {
    const { formatValue } = await inLocale(tag);
    const shown = formatValue(5, { type: 'number', label: 'Fee', required: true, minimum: 0, ...EUR });
    assert.equal(plain(shown), tag ? '5,00 €' : '5');
    assert.equal(formatValue('loan_fee', { type: 'text', format: 'name' }), 'loan_fee');
    for (const options of [{ format: 'money' }, { format: 'constructor' }, { format: '' }, { format: null }, { format: 'currency' }, { format: 'currency', currency: 'eur' },
      { format: 'currency', currency: 'EURO' }, { format: 'number', currency: 'EUR' }, { currency: 'EUR' }, null, 'number', []]) {
      for (const value of [5, null, 'x']) assert.throws(() => formatValue(value, options), TypeError, JSON.stringify(options));
    }
  }
});

test('formatValue refuses a format that the type of the field does not have', async () => {
  for (const tag of [null, 'de-DE']) {
    const { formatValue } = await inLocale(tag);
    for (const options of [{ type: 'text', format: 'percent' }, { type: 'text', format: 'currency', currency: 'EUR' }, { type: 'date', format: 'date-time' },
      { type: 'number', format: 'date' }, { type: 'number', format: 'name' }, { type: 'boolean', format: 'number' }, { type: 'enum', format: 'date' }, { type: 'constructor', format: 'number' }]) {
      assert.throws(() => formatValue(0.07, options), (error) => error instanceof TypeError && /formatValue: format: /.test(error.message), JSON.stringify(options));
    }
    assert.equal(plain(formatValue(2, { type: 'integer', format: 'percent' })), tag ? '200 %' : '2');
    assert.equal(formatValue('2026-12-01', { type: 'date', format: 'date' }), tag ? '01.12.2026' : '2026-12-01');
    assert.equal(formatValue(true, { type: 'boolean' }), 'Yes');
  }
});

test('setLocale refuses a time zone that Intl does not know, and it keeps no part of the call', async () => {
  const kit = await load();
  for (const timeZone of ['Europe/Nowhere', '', 5, null]) {
    assert.throws(() => kit.setLocale('de-DE', { timeZone }), (error) => error instanceof TypeError && /timeZone/.test(error.message), String(timeZone));
  }
  assert.equal(kit.formatValue(1234.5), '1234.5');
});

test('a new locale after a formatted value is an error', async () => {
  const kit = await inLocale('de-DE');
  kit.formatValue(5);
  assert.throws(() => kit.setLocale('fr-FR'), TypeError);
});

test('a formatted value has the language and the direction of the locale, and a raw value has none', async () => {
  const { KitText, valueText } = await inLocale('he-IL');
  const shown = valueText(1234.5, EUR);
  assert.ok(shown instanceof KitText);
  assert.deepEqual([shown.lang, shown.dir, shown.pieces.length], ['he-IL', 'rtl', 1]);
  assert.equal(typeof valueText(1e21, EUR), 'string');
  assert.equal(typeof valueText('MOSS'), 'string');
});

test('a number in a translated text has the digits of the locale, and an English text keeps its digits', async () => {
  const texts = { 'upload.to_upload': { zero: '{count} م', one: '{count} م', two: '{count} م', few: '{count} م', many: '{count} م', other: '{count} م' } };
  const { t } = await inLocale('ar-EG', { texts });
  assert.deepEqual(t('upload.to_upload', { count: 1200 }).pieces[0].value, ['١٬٢٠٠']);
  assert.deepEqual(t('upload.limit_files', { count: 1200 }).pieces.find((piece) => piece.value).value, [1200]);
  // A number that the caller gives as a text stays as it is.
  assert.deepEqual(t('upload.to_upload', { count: '1200' }).pieces[0].value, ['1200']);
});
