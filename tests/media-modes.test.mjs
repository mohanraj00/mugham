// The rules of the forced colors and reduced motion check (issue 206). Each rule must fail for its defect: a catalog
// component with no entry, a lost border, a lost mark, a control with no edge, a lost SVG shape, a lost pseudo mark,
// a hidden element, a state that only a color shows, a lost focus ring, a focus ring with the color of its background,
// a motion that stays, a page error and a slow run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COVERAGE, catalogNames, forcedDefects, mediaSteps, motionDefects, ringDefects } from './browser/media-modes.mjs';

const look = (values = {}) => ({ border: '', outline: false, fill: false, shape: false, native: false, underline: false, state: 'a', ...values });
const item = (key, values = {}, styles = {}) => ({ key, host: 'card#1', name: key, control: false, leaf: false, shape: false, native: false,
  link: false, state: null, group: 'g|SPAN|', marks: [], ...values, look: look(styles) });
const view = (records = [], motions = []) => ({ records, motions, rings: [], components: [] });

function good() {
  const catalog = Object.keys(COVERAGE).sort();
  const own = catalog.filter((name) => COVERAGE[name] === 'own');
  const forced = view([item('button', { control: true }, { border: 'top right bottom left' })]);
  forced.rings = [{ where: 'button#1: button "Save"', visible: true, ring: true, blends: false }];
  return {
    catalog, coverage: COVERAGE,
    gallery: { components: own, fills: catalog, overlays: ['dialog', 'drawer', 'menu popup 1', 'tooltip', 'toast', 'select-field popup 1', 'drawer'],
      default: view([item('button', { control: true }, { border: 'top right bottom left' })], [{ where: 'button', time: 0.12, smooth: false }]),
      forced, reduced: view() },
    fixture: { wanted: { forced: [], motion: [] }, default: view(), forced: view(), reduced: view() },
    rules: { default: [{ ok: true }], 'forced-colors': [{ ok: true }], 'reduced-motion': [{ ok: true }] },
    errors: [], ms: 9000,
  };
}
const failed = (found) => mediaSteps(found).filter((step) => !step.ok).map((step) => step.step);

test('COVERAGE has an entry for each contract in catalog/', () => {
  assert.deepEqual(Object.keys(COVERAGE).sort(), catalogNames());
});

test('the good facts pass each step', () => {
  assert.deepEqual(failed(good()), []);
});

test('a new catalog component with no entry fails the check', () => {
  const found = good();
  found.catalog = [...found.catalog, 'new-widget'].sort();
  assert.deepEqual(failed(found), ['each catalog component has an entry in COVERAGE, and each entry is a catalog component']);
});

test('a covered component that does not show in the gallery fails the check', () => {
  const found = good();
  found.gallery.components = found.gallery.components.filter((name) => name !== 'badge');
  found.gallery.fills = found.gallery.fills.filter((name) => name !== 'fact');
  const [step] = mediaSteps(found).filter((entry) => !entry.ok);
  assert.equal(step.step, 'each covered component shows in the gallery');
  assert.deepEqual(JSON.parse(step.detail), { absent: ['badge'], unfilled: ['fact'] });
});

test('each forced colors defect has its message', () => {
  const base = view([
    item('frame', {}, { border: 'top bottom' }),
    item('dot', { leaf: true }, { fill: true }),
    item('flat', { control: true }, { fill: true }),
    item('bar', { shape: true }, { shape: true }),
    item('check', { marks: [look({ fill: true })] }),
    item('kept', { leaf: true }, { fill: true }),
  ]);
  const forced = view([
    item('frame', {}, { border: 'top' }),
    item('dot', { leaf: true }),
    item('flat', { control: true }),
    item('bar', { shape: true }),
    item('check', { marks: [look()] }),
    item('kept', { leaf: true }, { border: 'top right bottom left' }),
    item('tab 1', { control: true, state: 'aria-selected', group: 'tabs' }, { border: 'top', state: 'same' }),
    item('tab 2', { control: true, group: 'tabs' }, { border: 'top', state: 'same' }),
  ]);
  assert.deepEqual(forcedDefects(base, forced), [
    'frame: the bottom border is not visible in forced colors',
    'dot: the mark is not visible in forced colors',
    'flat: the control has no visible edge in forced colors',
    'bar: the SVG shape is not visible in forced colors',
    'check: the mark of a pseudo element is not visible in forced colors',
    'tab 1: aria-selected looks the same as a sibling with no state in forced colors',
  ]);
});

test('an element that a forced colors rule hides fails', () => {
  const base = view([item('label', { leaf: true }, { fill: true }), item('kept')]);
  const forced = view([item('kept')]);
  assert.deepEqual(forcedDefects(base, forced), ['label: the element is not visible in forced colors']);
});

test('a state that changes a border, a native control and an underlined link pass', () => {
  const base = view([item('box', { control: true, native: true }, { fill: true }), item('link', { control: true, link: true }, { fill: true })]);
  const forced = view([
    item('box', { control: true, native: true }, { native: true }),
    item('link', { control: true, link: true }, { underline: true }),
    item('tab 1', { state: 'aria-selected', group: 'tabs' }, { state: 'thick' }),
    item('tab 2', { group: 'tabs' }, { state: 'thin' }),
  ]);
  assert.deepEqual(forcedDefects(base, forced), []);
});

test('a lost focus ring and a focus that is not visible fail', () => {
  assert.deepEqual(ringDefects([{ where: 'a', visible: true, ring: true }, { where: 'b', visible: true, ring: false },
    { where: 'c', visible: false, ring: true }]), ['b: no visible focus ring in forced colors', 'c: the focus is not visible in forced colors']);
});

test('a focus ring with the color of its background fails', () => {
  assert.deepEqual(ringDefects([{ where: 'a', visible: true, ring: true, blends: false },
    { where: 'b', visible: true, ring: true, blends: true }]), ['b: the focus ring has the color of its background in forced colors']);
});

test('a motion that stays with reduced motion fails', () => {
  assert.deepEqual(motionDefects([{ where: 'a', time: 0.01, smooth: false }, { where: 'b', time: 0.3, smooth: false },
    { where: 'c', time: 0, smooth: true }]), ['b: motion of 0.3 s with reduced motion', 'c: smooth scroll with reduced motion']);
  const found = good();
  found.gallery.reduced.motions = [{ where: 'progress#1: span[part="indicator"]', time: 1.6, smooth: false }];
  assert.deepEqual(failed(found), ['reduced motion: no transition or animation is longer than 0.01 s']);
});

test('a default mode with no motion fails, because the reduced motion rule then proves nothing', () => {
  const found = good();
  found.gallery.default.motions = [];
  assert.deepEqual(failed(found), ['the default mode has motion, so the reduced motion rule finds a change']);
});

test('a fixture defect that the check does not find fails', () => {
  const found = good();
  found.fixture.wanted.forced = ['[part="flat"]: the control has no visible edge'];
  assert.deepEqual(failed(found), ['the check finds each planned defect of the fixture in forced colors, and no other']);
});

test('a page error, a failed page rule and a slow run fail', () => {
  const found = good();
  found.errors = ['TypeError: x'];
  found.rules['forced-colors'] = [{ ok: false, step: 'each control has a name' }];
  found.ms = 130000;
  assert.deepEqual(failed(found), ['forced-colors: the generic rules of decision 0006 pass', 'the pages make no error',
    'the check runs in 120 s or less']);
});
