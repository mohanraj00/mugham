// The locale and the text table of the kit (mohanraj00/mugham#316). The expected results are hand-written from the issue.
// The kit has one locale for each document, so each case loads its own copy of the module.
import assert from 'node:assert/strict';
import { test } from 'node:test';

let copies = 0;
const load = () => import(`../src/locale.js?copy=${copies += 1}`);
const FSI = '\u2068';
const PDI = '\u2069';
// The result of a table: null if the kit accepts it, else the message of the TypeError.
async function refusal(texts, tag = 'de-DE') {
  const { setLocale } = await load();
  try {
    setLocale(tag, { texts });
    return null;
  } catch (error) {
    assert.equal(error.constructor, TypeError);
    return error.message;
  }
}

test('with no locale, each text is the plain English text', async () => {
  const { t, kitMessage } = await load();
  assert.equal(t('action.done'), 'Done');
  assert.equal(t('action.retry_name', { name: 'Renew' }), 'Retry Renew');
  assert.equal(t('action.status', { state: t('action.pending'), message: ['Wait', '.'] }), 'Pending: Wait.');
  assert.deepEqual([1, 2].map((count) => t('upload.to_upload', { count })), ['1 file to upload.', '2 files to upload.']);
  assert.equal(kitMessage('No receipt came back.'), 'No receipt came back.');
  assert.equal(typeof t('action.done'), 'string');
});

test('a key of the table shows its translation, and a key with no translation shows English', async () => {
  const { setLocale, t } = await load();
  setLocale('de-de', { texts: { 'action.done': 'Erledigt', 'action.retry_name': '{name} wiederholen' } });
  const done = t('action.done');
  assert.deepEqual([String(done), done.lang, done.dir], ['Erledigt', 'de-DE', 'ltr']);
  assert.equal(String(t('action.retry_name', { name: 'Renew' })), 'Renew wiederholen');
  const english = t('action.cancel');
  assert.deepEqual([String(english), english.lang, english.dir], ['Cancel', 'en', 'ltr']);
});

test('a right-to-left text has its direction, and it isolates each value', async () => {
  const { setLocale, t } = await load();
  setLocale('he-IL', { texts: { 'action.retry_name': 'ניסיון חוזר: {name}' } });
  const text = t('action.retry_name', { name: 'Renew' });
  assert.deepEqual([text.lang, text.dir], ['he-IL', 'rtl']);
  assert.equal(String(text), `ניסיון חוזר: ${FSI}Renew${PDI}`);
  // The name of the page can go from right to left in an English text, so the locale sets the isolation.
  const english = t('action.cancel_name', { name: 'חדש' });
  assert.deepEqual([String(english), english.lang, english.dir], [`Cancel ${FSI}חדש${PDI}`, 'en', 'ltr']);
  for (const [tag, dir] of [['ar', 'rtl'], ['fa-IR', 'rtl'], ['ur', 'rtl'], ['az-Arab', 'rtl'], ['az', 'ltr'], ['ja', 'ltr']]) {
    const other = await load();
    other.setLocale(tag, { texts: { 'action.done': 'x1' } });
    assert.equal(other.t('action.done').dir, dir, tag);
  }
});

test('a plural text uses the categories of the locale', async () => {
  const { setLocale, t } = await load();
  setLocale('pl', { texts: { 'upload.to_upload': { one: '{count} plik', few: '{count} pliki', many: '{count} plików', other: '{count} pliku' } } });
  assert.deepEqual([1, 2, 5].map((count) => String(t('upload.to_upload', { count }))), ['1 plik', '2 pliki', '5 plików']);
  // With no data for the locale, Intl uses the rules of the device. Thus the kit shows the form other.
  const unknown = await load();
  unknown.setLocale('qaa', { texts: { 'upload.to_upload': { one: 'a {count}', other: 'b {count}' } } });
  assert.deepEqual([1, 2].map((count) => String(unknown.t('upload.to_upload', { count }))), ['b 1', 'b 2']);
});

test('the kit refuses a text that is not plain, and accepts the valid pair', async () => {
  const at = (value) => refusal({ 'action.done': value });
  for (const value of ['Erledigt', 'a < b', 'Fertig & gut', 'می\u200cشود', 'x'.repeat(300), '完了']) assert.equal(await at(value), null, value);
  for (const value of [7, null, '', '   ', 'x'.repeat(301), ['Fertig'], { other: 'Fertig' }, 'Fertig\n', 'Fer\u0000tig', 'Fer\u2028tig', 'Fer\u202etig',
    'Fer\u2066tig', 'Fertig\u200f', '\ud800x', '<b>Fertig</b>', 'Fertig</p>', '<!-- Fertig -->']) {
    assert.match(await at(value), /^setLocale: texts\.action\.done: /, JSON.stringify(value));
  }
});

test('a value has a minimum of one visible letter or digit', async () => {
  for (const value of ['\u200b\u200b', '...', '\u3164', '\u00ad-']) {
    assert.match(await refusal({ 'bound.model_text': value }), /texts\.bound\.model_text: must have a letter or a digit/, JSON.stringify(value));
  }
  // A placeholder is not a letter of the text.
  assert.match(await refusal({ 'action.retry_name': '{name}' }), /must have a letter or a digit/);
  assert.equal(await refusal({ 'bound.model_text': 'KI' }), null);
  // The text that joins a state and its message has only placeholders, also in English.
  assert.equal(await refusal({ 'action.status': '{state} : {message}' }), null);
});

test('a translation has the placeholders of the English text', async () => {
  assert.equal(await refusal({ 'action.service': 'Dienst: {service}.' }), null);
  assert.match(await refusal({ 'action.service': 'Dienst: {code}.' }), /texts\.action\.service: .*\{code\}/);
  assert.match(await refusal({ 'action.service': 'Dienst.' }), /texts\.action\.service: .*\{service\}/);
  for (const value of ['Fertig {name}', 'Fertig {', 'Fertig }', 'Fertig {Name}']) assert.notEqual(await refusal({ 'action.done': value }), null, value);
  // A plural form can leave out the count: "a file".
  assert.equal(await refusal({ 'upload.to_upload': { one: 'eine Datei', other: '{count} Dateien' } }), null);
  assert.match(await refusal({ 'upload.to_upload': { one: 'eine Datei', other: 'Dateien' } }), /texts\.upload\.to_upload\.other: .*\{count\}/);
});

test('a plural text is an object with other and the categories of the locale', async () => {
  assert.match(await refusal({ 'upload.to_upload': '{count} Dateien' }), /texts\.upload\.to_upload: must be an object/);
  assert.match(await refusal({ 'upload.to_upload': { one: '{count} Datei' } }), /texts\.upload\.to_upload\.other: /);
  assert.match(await refusal({ 'upload.to_upload': { few: '{count} Datei', other: '{count} Dateien' } }), /texts\.upload\.to_upload\.few: /);
  assert.equal(await refusal({ 'upload.to_upload': { other: '{count} ファイル' } }, 'ja'), null);
});

test('the labels of one state set are all different, also with the English texts', async () => {
  assert.equal(await refusal({ 'action.pending': 'Offen', 'action.done': 'Fertig', 'action.not_done': 'Nicht fertig' }), null);
  for (const texts of [{ 'action.pending': 'Fertig', 'action.done': 'Fertig' }, { 'action.pending': ' fertig ', 'action.done': 'FERTIG' },
    { 'action.pending': 'Fer\u200dtig', 'action.done': 'Fertig' }, { 'action.pending': 'Done' }, { 'action.not_done': 'Done' },
    { 'action.pending': 'Σ', 'action.done': 'ς' }, { 'action.pending': 'σ', 'action.done': 'ς' }, { 'copy.not_copied': 'Copied' }]) {
    assert.match(await refusal(texts), /must be different/, JSON.stringify(texts));
  }
  // Two texts that are not states of one thing can be equal.
  assert.equal(await refusal({ 'action.cancel': 'Fertig', 'action.done': 'Fertig' }), null);
});

// The labels that one component shows in the same place for different states.
const STATES = ['action: pending done not_done', 'actor: human agent system', 'author: human agent system', 'approval: approved pending rejected',
  'approval: awaiting confirm_approve confirm_reject approved rejected unavailable action.pending action.not_done', 'approval: approve reject',
  'diff: added removed changed unchanged', 'diff: count_added count_removed count_changed count_unchanged', 'diff: before after', 'replay: full partial',
  'queue: action.pending action.not_done unreadable', 'queue: action.retry action.cancel dismiss', 'grid: changed action.pending action.not_done',
  'upload: action.pending uploading action.done action.not_done', 'source: ready stale empty error', 'check: pending passed failed unknown',
  'service: up refused unreachable', 'run: pending running done failed', 'run: pending in_progress done failed skipped', 'nav: done current later',
  'form: judgment correction override', 'field: on off', 'common: yes no', 'table: ascending descending', 'copy: copied not_copied',
  'upload: to_upload uploading_files no_receipt done_files not_done_files', 'queue: count_pending count_not_done count_unreadable',
  'table: sorted_ascending sorted_descending'].map((line) => {
  const [group, names] = line.split(': ');
  return names.split(' ').map((name) => (name.includes('.') ? name : `${group}.${name}`));
});

test('the kit refuses an equal label for each pair of each state set', async () => {
  const { kitTexts } = await load();
  const english = kitTexts();
  for (const keys of STATES) {
    for (const [index, key] of keys.entries()) {
      for (const other of keys.slice(index + 1)) {
        assert.match(await refusal({ [key]: english[other] }, 'en'), /must be different/, `${key} and ${other}`);
      }
    }
  }
});

test('each plural form of a state is different from each form of another state, with any number', async () => {
  const at = (pending, done) => refusal({ 'queue.count_pending': pending, 'queue.count_not_done': done }, 'de');
  assert.equal(await at({ one: 'eine offen', other: '{count} offen' }, { one: 'eine nicht erledigt', other: '{count} nicht erledigt' }), null);
  for (const form of [{ one: '{count} offen', other: '{count} nicht erledigt' }, { one: '1 offen', other: '{count} nicht erledigt' },
    { one: '{count} nicht erledigt', other: '{count} Offen' }]) {
    assert.match(await at({ other: '{count} offen' }, form), /texts\.queue\.count_not_done: must be different from queue\.count_pending/, JSON.stringify(form));
  }
});

test('one error refuses the full call, and the message names each key', async () => {
  const { setLocale, t } = await load();
  assert.throws(() => setLocale('de-DE', { texts: { 'action.done': 'Erledigt', 'action.redo': 'x', 'action.cancel': '<b>x</b>' } }),
    (error) => error instanceof TypeError && /texts\.action\.redo: unknown key/.test(error.message) && /texts\.action\.cancel: /.test(error.message));
  assert.equal(t('action.done'), 'Done');
});

test('the tag and the options are checked', async () => {
  const { setLocale } = await load();
  for (const tag of [undefined, null, '', 7, 'de_DE', 'not a tag', ['de']]) assert.throws(() => setLocale(tag), TypeError, String(tag));
  for (const options of [null, [], 'x', { text: {} }, { texts: null }, { texts: [] }, { texts: { 'action.done': () => 'x' } },
    { texts: new Map([['action.done', 7]]) }, { texts: new Map() }, { texts: new (class { 'action.done' = 'Erledigt'; })() }]) {
    assert.throws(() => setLocale('de', options), TypeError);
  }
  (await load()).setLocale('de', { texts: Object.assign(Object.create(null), { 'action.done': 'Erledigt' }) });
  assert.throws(() => setLocale('de', { texts: JSON.parse('{"__proto__": "x", "toString": "y"}') }), /__proto__: unknown key.*toString: unknown key/);
});

test('the call comes before the first text, and a second call replaces the full table', async () => {
  const { kitTexts, setLocale, t } = await load();
  kitTexts();
  setLocale('fr', { texts: { 'action.cancel': 'Annuler' } });
  setLocale('de', { texts: { 'action.done': 'Erledigt' } });
  assert.equal(String(t('action.done')), 'Erledigt');
  assert.equal(String(t('action.cancel')), 'Cancel');
  assert.throws(() => setLocale('fr'), /^TypeError: setLocale: the kit already showed a text/);
  assert.equal(String(t('action.done')), 'Erledigt');
});

test('a later change of the table of the page changes nothing', async () => {
  const { setLocale, t } = await load();
  const texts = { 'action.done': 'Erledigt' };
  setLocale('de', { texts });
  texts['action.done'] = 'Offen';
  assert.equal(String(t('action.done')), 'Erledigt');
});

test('kitTexts gives a frozen copy of the English table', async () => {
  const { kitTexts } = await load();
  const texts = kitTexts();
  assert.equal(texts['refusal.reason'], 'This content did not show because it did not match the rules of the application.');
  assert.deepEqual(texts['upload.to_upload'], { one: '{count} file to upload.', other: '{count} files to upload.' });
  assert.ok(Object.isFrozen(texts) && Object.isFrozen(texts['upload.to_upload']));
});

test('each English text obeys the rules of a translation', async () => {
  const { kitTexts } = await load();
  assert.equal(await refusal({ ...kitTexts() }, 'en'), null);
});

test('a kit sentence in a message shows its translation, and each other message stays', async () => {
  const { kitMessage, setLocale } = await load();
  setLocale('de', { texts: { 'action.no_receipt': 'Es kam keine Quittung.', 'action.done': 'Erledigt' } });
  assert.equal(String(kitMessage('No receipt came back.')), 'Es kam keine Quittung.');
  for (const message of ['no receipt came back.', 'No receipt came back. ', 'The tray is full.', '', 'Done']) assert.equal(kitMessage(message), message);
});

test('each kind of field translates only its own sentences', async () => {
  const { kitMessage, setLocale } = await load();
  const sentences = {
    action: [['queue.rejected', 'The service rejected the action.'], ['queue.too_old', 'The action waited too long. The device did not send it.']],
    entry: [['queue.saved_unreadable', 'A saved action that this version cannot read']],
    source: [['source.failed', 'The source failed.'], ['source.too_old', 'The data is older than the limit.']],
    run: [['run.ended'], ['run.stopped']],
    refusal: [['refusal.actor', 'Actor check failed.'], ['refusal.part_type', 'The kit does not know this part type, so it does not show the part.']],
  };
  const { kitTexts } = await load();
  const all = Object.entries(sentences).flatMap(([kind, list]) => list.map(([key, text = kitTexts()[key]]) => ({ kind, key, text })));
  setLocale('de', { texts: Object.fromEntries(all.map(({ key }) => [key, `Satz ${key.replace('.', ' ')}`])) });
  for (const { kind, key, text } of all) {
    for (const other of Object.keys(sentences)) {
      assert.equal(String(kitMessage(text, other)), other === kind ? `Satz ${key.replace('.', ' ')}` : text, `${key} as ${other}`);
    }
  }
});

test('the sentence of a full queue keeps its number', async () => {
  const { kitMessage, setLocale } = await load();
  setLocale('de', { texts: { 'queue.full': { other: 'Das Gerät hat {count} offene Aktionen.' } } });
  assert.equal(String(kitMessage('The device holds 100 pending actions. Wait until the device sends them.')), 'Das Gerät hat 100 offene Aktionen.');
  for (const message of ['The device holds many pending actions. Wait until the device sends them.', 'The device holds 100 pending actions.']) {
    assert.equal(kitMessage(message), message);
  }
});
