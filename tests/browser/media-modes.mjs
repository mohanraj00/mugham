#!/usr/bin/env node
// Forced colors and reduced motion for each catalog component, from issue #206. The check opens the component gallery,
// examples/guides/gallery.html, in three modes: the default mode, forced-colors: active and prefers-reduced-motion: reduce.
// It also opens each overlay of the gallery: the dialog, the drawer, the menu, the tooltip, the toast and each popup list.
// It adds a progress with no value, because the gallery does not show that state and it has an animation.
// Expected results:
// - COVERAGE has an entry for each contract in catalog/, and no other entry. Each entry with its own element shows in the
//   gallery, and each other entry shows in the fill of its parent.
// - Forced colors: each element and each border of the default mode stays visible. A mark with no text (a fill, a dot, an
//   SVG shape) stays visible. Each control has a visible edge, and a focus ring with a color that is not the color of its
//   background when it has the focus. An element with an ARIA state
//   (selected, current, pressed or checked) looks different from a sibling with no state, not only by a color that the
//   system replaces.
// - Reduced motion: no element and no pseudo element has a transition or an animation longer than 0.01 s, and no scroll
//   is smooth. The default mode has motion, so this rule finds a real change.
// - The generic rules of decision 0006 pass in each mode. The page makes no error.
// - The fixture page tests/browser/media-modes.html has one defect of each kind. The check finds each one, and no other.
// - The check runs in 120 s or less. If no step comes in 20 minutes, the check fails with a clear message.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, evaluate, newPage, open, pageRules, serve, sleep, stallWatch, startChrome } from '../../tools/browser_check.mjs';

export const PAGE = 'examples/guides/gallery.html';
export const FIXTURE = 'tests/browser/media-modes.html';
export const TIME_LIMIT_MS = 120000;
export const MOTION_LIMIT_S = 0.01;
const VIEWPORT = { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false };
const LIGHT = { name: 'prefers-color-scheme', value: 'light' };
export const MODES = {
  default: [LIGHT, { name: 'forced-colors', value: 'none' }, { name: 'prefers-reduced-motion', value: 'no-preference' }],
  'forced-colors': [LIGHT, { name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'no-preference' }],
  'reduced-motion': [LIGHT, { name: 'forced-colors', value: 'none' }, { name: 'prefers-reduced-motion', value: 'reduce' }],
};

// The components that the check covers. "own" means that the component has its own element in the gallery. A component
// name means that the component shows in the shadow root of that parent. A new contract with no entry fails the check.
export const COVERAGE = {
  accordion: 'own', 'action-button': 'own', 'action-queue': 'own', 'app-shell': 'own', 'approval-queue': 'own',
  avatar: 'own', badge: 'own', breadcrumbs: 'own', button: 'own', 'card-grid': 'own', card: 'own',
  'chart-series': 'chart', chart: 'own', 'choice-cell': 'data-grid', 'choice-field': 'editable-form', citation: 'own',
  'data-grid-column': 'data-grid', 'data-grid-row': 'data-grid', 'data-grid': 'own', 'date-cell': 'data-grid',
  'date-field': 'editable-form', 'date-range-field': 'editable-form', 'date-time-field': 'editable-form', dialog: 'own',
  comparison: 'own', 'comparison-cell': 'comparison', 'comparison-row': 'comparison',
  'diff-change': 'diff', 'diff-part': 'diff', diff: 'own', 'disclosure-card': 'own', drawer: 'own', 'editable-form': 'own', 'empty-state': 'own',
  excerpt: 'own', fact: 'card', field: 'editable-form', 'form-card': 'own', 'field-group': 'editable-form', 'form-line': 'editable-form', 'group-item': 'editable-form',
  'form-section': 'editable-form', grid: 'own', image: 'own', 'long-text-field': 'editable-form', menu: 'own',
  'multi-choice-field': 'editable-form', 'number-cell': 'data-grid', 'number-field': 'editable-form', pagination: 'own', 'quantity-field': 'editable-form',
  plan: 'own', progress: 'own', 'queued-action': 'action-queue', 'range-field': 'editable-form', 'rich-code': 'rich-text',
  'rich-heading': 'rich-text', 'rich-link': 'rich-text', 'rich-list': 'rich-text', 'rich-paragraph': 'rich-text',
  'rich-quote': 'rich-text', 'rich-span': 'rich-text', 'rich-text-field': 'editable-form', 'rich-text': 'own',
  'run-steps': 'own', 'select-field': 'editable-form', 'service-status': 'own', skeleton: 'own', 'source-status': 'own',
  stack: 'own', status: 'own', 'step-list': 'own', steps: 'own', 'table-row': 'table', table: 'own', tabs: 'own', 'text-cell': 'data-grid',
  text: 'own', 'time-field': 'editable-form', 'toggle-field': 'editable-form', toast: 'own', tooltip: 'own', upload: 'own', 'yes-no-field': 'editable-form',
};

// The contract names of catalog/. Each contract file is catalog/<name>.json.
export function catalogNames(folder = join(ROOT, 'catalog')) {
  return readdirSync(folder).filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5)).sort();
}

// In the page: the facts of each kit element, in each shadow root. The facts are the same in each mode, so the check can
// compare the modes. With a scope, only the elements of that kit element and of the elements in it count.
function measure(scope) {
  const parse = (value) => {
    const match = /rgba?\(([^)]+)\)/.exec(value || '');
    if (!match) return null;
    const [r, g, b, a = '1'] = match[1].split(/[\s,/]+/).filter(Boolean);
    return { key: `${Math.round(r)},${Math.round(g)},${Math.round(b)}`, a: parseFloat(a) };
  };
  const shows = (color, behind) => {
    const value = parse(color);
    return Boolean(value && value.a > 0.1 && value.key !== behind);
  };
  const parent = (node) => node.parentElement ?? node.parentNode?.host ?? null;
  const backdrop = (node) => {
    for (let item = node; item; item = parent(item)) {
      const value = parse(getComputedStyle(item).backgroundColor);
      if (value && value.a > 0.5) return value.key;
    }
    return parse(getComputedStyle(document.documentElement).backgroundColor)?.key ?? '255,255,255';
  };
  const line = (style, side, behind) => {
    const width = parseFloat(style.getPropertyValue(`border-${side}-width`));
    const kind = style.getPropertyValue(`border-${side}-style`);
    return width >= 1 && !['none', 'hidden'].includes(kind) && shows(style.getPropertyValue(`border-${side}-color`), behind);
  };
  const look = (style, behind) => ({
    border: ['top', 'right', 'bottom', 'left'].filter((side) => line(style, side, behind)).join(' '),
    outline: parseFloat(style.outlineWidth) >= 1 && style.outlineStyle !== 'none' && shows(style.outlineColor, behind),
    fill: shows(style.backgroundColor, behind),
    shape: ['fill', 'stroke'].some((name) => style[name] && style[name] !== 'none' && shows(style[name], behind)
      && parseFloat(style[`${name}Opacity`] ?? '1') > 0.1 && (name === 'fill' || parseFloat(style.strokeWidth) > 0)),
    native: style.appearance !== 'none',
    underline: style.textDecorationLine.includes('underline'),
    state: [style.backgroundColor, style.color, style.borderTopWidth, style.borderTopStyle, style.borderBottomWidth,
      style.borderBottomStyle, style.borderLeftWidth, style.outlineStyle, style.outlineWidth, style.fontWeight,
      style.textDecorationLine, style.fontStyle].join('|'),
  });
  const seconds = (list) => Math.max(0, ...list.split(',').map((item) => parseFloat(item) * (item.trim().endsWith('ms') ? 0.001 : 1)));
  const motion = (style) => {
    const transition = style.transitionProperty === 'none' ? 0 : seconds(style.transitionDuration);
    const animation = style.animationName === 'none' ? 0 : seconds(style.animationDuration);
    return { time: Math.max(transition, animation), smooth: style.scrollBehavior === 'smooth' };
  };
  const CONTROL = 'button, input:not([type="hidden"]), select, textarea, summary, a[href], [role="option"], '
    + ['button', 'checkbox', 'combobox', 'link', 'menuitem', 'radio', 'slider', 'switch', 'tab'].map((role) => `[tabindex="0"][role="${role}"]`).join(', ');
  const NATIVE = 'input[type="checkbox"], input[type="radio"], input[type="range"], input[type="color"], select';
  const SHAPES = new Set(['rect', 'circle', 'ellipse', 'line', 'path', 'polyline', 'polygon']);
  const STATES = ['aria-selected', 'aria-current', 'aria-pressed', 'aria-checked'];
  const records = [];
  const motions = [];
  const components = new Set();
  const named = (host) => host.constructor.component || host.tagName.toLowerCase();
  const visible = (node) => {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return node.getClientRects().length > 0 && box.width > 1 && box.height > 1 && style.visibility === 'visible'
      && !node.closest('[inert]') && !node.closest('[hidden]');
  };
  const counts = new Map();
  const record = (node, host, index) => {
    const style = getComputedStyle(node);
    for (const pseudo of ['', '::before', '::after']) {
      const item = pseudo ? getComputedStyle(node, pseudo) : style;
      if (pseudo && (item.content === 'none' || item.content === 'normal')) continue;
      const found = motion(item);
      if (found.time > 0 || found.smooth) motions.push({ where: `${host}: ${describe(node)}${pseudo}`, ...found });
    }
    if (!visible(node)) return;
    const behind = backdrop(parent(node) ?? node);
    const own = backdrop(node);
    const control = node.matches(CONTROL) && !node.matches(':disabled, [aria-disabled="true"]');
    const leaf = !node.textContent.trim() && ![...node.children].some((child) => child.getClientRects().length > 0);
    const marks = ['::before', '::after'].map((pseudo) => getComputedStyle(node, pseudo))
      .filter((item) => item.content !== 'none' && item.content !== 'normal' && !/^["'].+["']$/.test(item.content))
      .filter((item) => parseFloat(item.width) > 1 && parseFloat(item.height) > 1)
      .map((item) => look(item, own));
    const state = STATES.find((name) => node.hasAttribute(name) && node.getAttribute(name) !== 'false');
    records.push({ key: `${host} ${index} ${describe(node)}`, host, name: describe(node), control, leaf,
      shape: SHAPES.has(node.tagName.toLowerCase()), native: node.matches(NATIVE), link: node.matches('a[href], [part~="link"]'),
      state: state ?? null, group: `${node.parentNode === node.getRootNode() ? 'root' : index - [...node.parentNode.children].indexOf(node)}|${node.tagName}|${node.getAttribute('part') ?? ''}`,
      look: look(style, behind), marks });
  };
  function describe(node) {
    const part = node.getAttribute('part');
    const role = node.getAttribute('role');
    return node.tagName.toLowerCase() + (part ? `[part="${part}"]` : '') + (role ? `[role="${role}"]` : '')
      + (node.getAttribute('aria-label') ? ` "${node.getAttribute('aria-label').slice(0, 30)}"` : '')
      + (!part && !role && node.textContent.trim() && node.children.length === 0 ? ` "${node.textContent.trim().slice(0, 30)}"` : '');
  }
  const walk = (root, inside) => {
    for (const node of root.querySelectorAll('*')) {
      if (!node.tagName.startsWith('MU-') || !node.shadowRoot) continue;
      const name = named(node);
      if (inside || !scope || node === scope) {
        components.add(name);
        const number = (counts.get(name) ?? 0) + 1;
        counts.set(name, number);
        const host = `${name}#${number}`;
        [...node.shadowRoot.querySelectorAll('*')].forEach((item, index) => record(item, host, index));
        [...node.children].filter((child) => !child.tagName.startsWith('MU-'))
          .flatMap((child) => [child, ...child.querySelectorAll('*')])
          .filter((item) => !item.closest('mu-thread *, [slot] mu-text'))
          .forEach((item, index) => record(item, `${host} light`, index));
      }
      walk(node.shadowRoot, inside || !scope || node === scope);
    }
  };
  walk(document, false);
  // The page itself: the gallery header and its native controls.
  if (!scope) {
    for (const node of document.querySelectorAll('*')) {
      for (const pseudo of ['', '::before', '::after']) {
        const item = getComputedStyle(node, pseudo || null);
        if (pseudo && (item.content === 'none' || item.content === 'normal')) continue;
        const found = motion(item);
        if (found.time > 0 || found.smooth) motions.push({ where: `page: ${describe(node)}${pseudo}`, ...found });
      }
    }
  }
  return { records, motions, components: [...components] };
}

// In the page: the focus ring of each control. The check gives the focus to each control with a key, and reads its outline.
function rings(scope) {
  const parse = (value) => /rgba?\(([^)]+)\)/.exec(value || '')?.[1].split(/[\s,/]+/).filter(Boolean);
  const alpha = (value) => parseFloat(value?.[3] ?? '1');
  const key = (value) => value.slice(0, 3).map((item) => Math.round(item)).join(',');
  // The color behind the ring: the background of the control for an outline inside it, if not the background around it.
  const parent = (node) => node.parentElement ?? node.parentNode?.host ?? null;
  const backdrop = (node) => {
    for (let item = node; item; item = parent(item)) {
      const value = parse(getComputedStyle(item).backgroundColor);
      if (value && alpha(value) > 0.5) return key(value);
    }
    const page = parse(getComputedStyle(document.documentElement).backgroundColor);
    return page && alpha(page) > 0.5 ? key(page) : '255,255,255';
  };
  const CONTROL = 'button, input:not([type="hidden"]), select, textarea, summary, a[href], [tabindex="0"]';
  const results = [];
  const counts = new Map();
  const deep = () => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active;
  };
  const walk = (root, inside) => {
    for (const node of root.querySelectorAll('*')) {
      if (!node.tagName.startsWith('MU-') || !node.shadowRoot) continue;
      const take = inside || !scope || node === scope;
      if (take) {
        const name = node.constructor.component || node.tagName.toLowerCase();
        const number = (counts.get(name) ?? 0) + 1;
        counts.set(name, number);
        for (const control of node.shadowRoot.querySelectorAll(CONTROL)) {
          if (control.matches(':disabled') || !control.getClientRects().length || control.closest('[hidden], [inert]')) continue;
          const box = control.getBoundingClientRect();
          if (box.width <= 1 || box.height <= 1 || getComputedStyle(control).visibility !== 'visible') continue;
          control.focus();
          if (deep() !== control) continue;
          const style = getComputedStyle(control);
          const color = parse(style.outlineColor);
          const ring = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 1 && Boolean(color) && alpha(color) > 0.1;
          const behind = backdrop(parseFloat(style.outlineOffset) < 0 ? control : parent(control) ?? control);
          results.push({ where: `${name}#${number}: ${control.tagName.toLowerCase()}${control.getAttribute('part') ? `[part="${control.getAttribute('part')}"]` : ''}`
            + ` "${(control.getAttribute('aria-label') || control.textContent).trim().slice(0, 30)}"`,
            visible: control.matches(':focus-visible'), ring, blends: ring && key(color) === behind });
          control.blur();
        }
      }
      walk(node.shadowRoot, take);
    }
  };
  walk(document, false);
  return results;
}

// In the page: the states that the gallery does not show, in a section of the gallery. A progress with no value has an
// animation, so the reduced motion rule finds it.
async function addStates() {
  const { createKit } = await import('/src/kit.js');
  const { mount } = createKit({ actor: { type: 'agent', id: 'media-check', name: 'Media check' } });
  const section = document.createElement('section');
  section.setAttribute('aria-label', 'More states');
  document.getElementById('cards').append(section);
  mount('progress', { label: 'Trays to count', maximum: 8 }, { parent: section });
  return true;
}

// The overlays of the page. Each one has a scope (the kit element to measure), an open step and a close step.
function overlays() {
  const all = [];
  const walk = (root) => {
    for (const node of root.querySelectorAll('*')) {
      if (node.tagName.startsWith('MU-') && node.shadowRoot) {
        all.push(node);
        walk(node.shadowRoot);
      }
    }
  };
  walk(document);
  const list = [];
  for (const [index, node] of all.entries()) {
    const name = node.constructor.component;
    if (['dialog', 'drawer'].includes(name)) list.push({ index, name, open: 'open', close: 'close' });
    if (name === 'toast') list.push({ index, name, open: 'show', close: 'hide' });
    if (name === 'tooltip') list.push({ index, name, open: 'focus-child', close: 'blur' });
    [...node.shadowRoot.querySelectorAll('[aria-haspopup]:not([aria-haspopup="false"]), [role="combobox"]')]
      .filter((control) => control.getClientRects().length && !control.matches(':disabled'))
      .forEach((control, number) => list.push({ index, name: `${name} popup ${number + 1}`, open: 'click', close: 'escape', number }));
  }
  window.muOverlayHosts = all;
  return list;
}

function toggleOverlay(item, opening) {
  const host = window.muOverlayHosts[item.index];
  const popupControl = () => [...host.shadowRoot.querySelectorAll('[aria-haspopup]:not([aria-haspopup="false"]), [role="combobox"]')]
    .filter((control) => control.getClientRects().length && !control.matches(':disabled'))[item.number];
  const step = opening ? item.open : item.close;
  if (step === 'open' || step === 'show' || step === 'close') host[step]();
  if (step === 'hide') (host.hide ?? host.hidePanel)?.call(host);
  if (step === 'focus-child') host.querySelector('button, a[href], [tabindex]')?.focus();
  if (step === 'blur') document.activeElement?.blur();
  if (step === 'click') { const control = popupControl(); control.focus(); control.click(); }
  if (step === 'escape') {
    const control = popupControl();
    control.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    control.blur();
    document.activeElement?.blur();
  }
  return true;
}

// The defects of forced colors: compare the facts of the default mode and of forced colors, key by key.
export function forcedDefects(base, forced) {
  const before = new Map(base.records.map((item) => [item.key, item]));
  const defects = [];
  const groups = new Map();
  for (const item of forced.records) {
    const old = before.get(item.key);
    const { look } = item;
    const edge = Boolean(look.border) || look.outline;
    if (old) {
      const lost = old.look.border.split(' ').filter((side) => side && !look.border.includes(side));
      if (lost.length && !look.outline) defects.push(`${item.key}: the ${lost.join(', ')} border is not visible in forced colors`);
      if (old.leaf && !item.control && old.look.fill && !look.fill && !edge) defects.push(`${item.key}: the mark is not visible in forced colors`);
      if (old.shape && old.look.shape && !look.shape) defects.push(`${item.key}: the SVG shape is not visible in forced colors`);
      old.marks.forEach((mark, index) => {
        const now = item.marks[index];
        if ((mark.fill || mark.border || mark.shape) && !(now && (now.fill || now.border || now.outline || now.shape))) {
          defects.push(`${item.key}: the mark of a pseudo element is not visible in forced colors`);
        }
      });
    }
    // A control that has an edge or a fill in the default mode keeps an edge in forced colors. A native control, a
    // link with an underline and an option of a list box get their edge from the system or from the list.
    if (old && item.control && (old.look.border || old.look.outline || old.look.fill) && !edge && !look.fill
      && !(item.native && look.native) && !(item.link && look.underline) && !item.name.includes('[role="option"]')) {
      defects.push(`${item.key}: the control has no visible edge in forced colors`);
    }
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }
  // An element that shows in the default mode and that a forced colors rule hides has no record in forced colors.
  const after = new Set(forced.records.map((item) => item.key));
  for (const old of base.records) {
    if (!after.has(old.key)) defects.push(`${old.key}: the element is not visible in forced colors`);
  }
  for (const items of groups.values()) {
    const plain = items.filter((item) => !item.state);
    for (const item of items.filter((entry) => entry.state)) {
      if (plain.length && plain.every((other) => other.look.state === item.look.state)) {
        defects.push(`${item.key}: ${item.state} looks the same as a sibling with no state in forced colors`);
      }
    }
  }
  return [...new Set(defects)];
}

export function ringDefects(found) {
  const problem = (item) => {
    if (!item.visible) return 'the focus is not visible';
    if (!item.ring) return 'no visible focus ring';
    return item.blends ? 'the focus ring has the color of its background' : null;
  };
  return found.filter(problem).map((item) => `${item.where}: ${problem(item)} in forced colors`);
}

export function motionDefects(found) {
  return found.filter((item) => item.time > MOTION_LIMIT_S || item.smooth)
    .map((item) => `${item.where}: ${item.smooth ? 'smooth scroll' : `motion of ${item.time} s`} with reduced motion`);
}

// The steps of the check, from the facts that the flow found. The unit tests give this function changed facts.
export function mediaSteps(found) {
  const step = (page, name, ok, detail) => ({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const { catalog, coverage, gallery, fixture, rules, errors, ms } = found;
  const entries = Object.keys(coverage);
  const missing = catalog.filter((name) => !entries.includes(name));
  const extra = entries.filter((name) => !catalog.includes(name));
  const own = entries.filter((name) => coverage[name] === 'own');
  const absent = own.filter((name) => !gallery.components.includes(name));
  const parents = entries.filter((name) => coverage[name] !== 'own' && !own.includes(coverage[name]));
  const unfilled = entries.filter((name) => coverage[name] !== 'own' && !gallery.fills.includes(name));
  const forced = forcedDefects(gallery.default, gallery.forced).concat(ringDefects(gallery.forced.rings));
  const motion = motionDefects(gallery.reduced.motions);
  const expected = (list, wanted) => list.length === wanted.length && wanted.every((item) => list.some((entry) => entry.includes(item)));
  const fixtureForced = forcedDefects(fixture.default, fixture.forced).concat(ringDefects(fixture.forced.rings));
  const fixtureMotion = motionDefects(fixture.reduced.motions);
  return [
    step(PAGE, 'each catalog component has an entry in COVERAGE, and each entry is a catalog component',
      missing.length === 0 && extra.length === 0 && parents.length === 0, { missing, extra, parents }),
    step(PAGE, 'each covered component shows in the gallery', absent.length === 0 && unfilled.length === 0, { absent, unfilled }),
    step(PAGE, 'the gallery opened each overlay', gallery.overlays.length >= 7, gallery.overlays),
    step(PAGE, 'forced colors: each border, mark, control edge, focus ring and state mark stays visible', forced.length === 0, forced),
    step(PAGE, 'the default mode has motion, so the reduced motion rule finds a change', gallery.default.motions.length > 0,
      gallery.default.motions.length),
    step(PAGE, `reduced motion: no transition or animation is longer than ${MOTION_LIMIT_S} s`, motion.length === 0, motion),
    ...Object.entries(rules).map(([mode, list]) => step(PAGE, `${mode}: the generic rules of decision 0006 pass`,
      list.length > 0 && list.every((item) => item.ok), list.filter((item) => !item.ok))),
    step(FIXTURE, 'the check finds each planned defect of the fixture in forced colors, and no other',
      expected(fixtureForced, fixture.wanted.forced), fixtureForced),
    step(FIXTURE, 'the check finds each planned defect of the fixture with reduced motion, and no other',
      expected(fixtureMotion, fixture.wanted.motion), fixtureMotion),
    step(PAGE, 'the pages make no error', errors.length === 0, errors),
    step(PAGE, `the check runs in ${TIME_LIMIT_MS / 1000} s or less`, ms <= TIME_LIMIT_MS, { ms }),
  ];
}

// In the page: the component name of each fill in each kit element, also the fills in the fill of a parent.
async function fills() {
  const names = new Set();
  const read = (value) => {
    if (value === null || typeof value !== 'object') return;
    if (typeof value.component === 'string') names.add(value.component);
    for (const item of Object.values(value)) read(item);
  };
  const walk = (root) => {
    for (const node of root.querySelectorAll('*')) {
      if (node.tagName.startsWith('MU-')) read(node.fill);
      if (node.shadowRoot) walk(node.shadowRoot);
    }
  };
  walk(document);
  return [...names];
}

async function main() {
  const start = Date.now();
  const report = { page: PAGE, steps: [], errors: [] };
  const problems = [];
  const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
  let chrome;
  let starting = null;
  let server;
  const close = () => {
    chrome?.kill();
    server?.close();
  };
  const finish = () => {
    report.passed = report.errors.length === 0 && report.steps.length > 0 && report.steps.every((item) => item.ok);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
  };
  const watch = stallWatch(async (message) => {
    report.errors.push(`stall: ${message}`);
    close();
    if (!chrome && starting) await Promise.race([starting.then((item) => item.chrome.kill(), () => {}), sleep(12000)]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    finish();
  }, { limit: Number(process.env.MUGHAM_STALL_MS) || undefined });
  try {
    watch.beat('start the file server and Chrome');
    server = await serve();
    const base = `http://127.0.0.1:${server.address().port}`;
    starting = startChrome(profile);
    const started = await starting;
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable', 'Accessibility.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setDeviceMetricsOverride', VIEWPORT, sessionId);
    const run = (fn, ...args) => evaluate(session, sessionId, `(${fn})(${args.map((item) => JSON.stringify(item)).join(', ')})`);
    const media = (mode) => session.send('Emulation.setEmulatedMedia', { features: MODES[mode] }, sessionId);
    // A key press before the focus checks, so that a focus from a script matches :focus-visible, as after a Tab.
    const keyboard = () => session.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 }, sessionId)
      .then(() => session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 }, sessionId));
    const settle = () => sleep(120);

    // Measure the page and each overlay in one mode. An overlay has its own keys, so that the modes compare.
    const views = async (mode, list, withRings) => {
      await media(mode);
      await settle();
      const result = { ...await run(measure, null), rings: [] };
      if (withRings) {
        await keyboard();
        result.rings.push(...await run(rings, null));
      }
      for (const item of list) {
        await run(toggleOverlay, item, true);
        await settle();
        const scope = `window.muOverlayHosts[${item.index}]`;
        const found = await evaluate(session, sessionId, `(${measure})(${scope})`);
        const prefix = (key) => `${item.name} ${item.index} open: ${key}`;
        result.records.push(...found.records.map((entry) => ({ ...entry, key: prefix(entry.key), group: prefix(entry.group) })));
        result.motions.push(...found.motions.map((entry) => ({ ...entry, where: prefix(entry.where) })));
        if (withRings) {
          await keyboard();
          const ringList = await evaluate(session, sessionId, `(${rings})(${scope})`);
          result.rings.push(...ringList.map((entry) => ({ ...entry, where: prefix(entry.where) })));
        }
        await run(toggleOverlay, item, false);
        await settle();
      }
      return result;
    };

    const found = { catalog: catalogNames(), coverage: COVERAGE, rules: {} };
    watch.beat(`open ${FIXTURE}`);
    await media('default');
    await open(session, sessionId, `${base}/${FIXTURE}`);
    for (let i = 0; i < 100 && !await evaluate(session, sessionId, 'window.muFixtureReady === true'); i += 1) await sleep(50);
    found.fixture = { wanted: await evaluate(session, sessionId, 'window.muWanted') };
    for (const [mode, name, withRings] of [['default', 'default', false], ['forced-colors', 'forced', true], ['reduced-motion', 'reduced', false]]) {
      found.fixture[name] = await views(mode, [], withRings);
    }

    watch.beat(`open ${PAGE}`);
    await media('default');
    await open(session, sessionId, `${base}/${PAGE}`);
    for (let i = 0; i < 100; i += 1) {
      if (await evaluate(session, sessionId, `document.querySelector('mu-image')?.dataset.state === 'default'
        && document.querySelector('mu-thread')?.shadowRoot?.querySelectorAll('li.message').length === 2`)) break;
      await sleep(50);
    }
    await run(addStates);
    const list = await run(overlays);
    found.gallery = { overlays: list.map((item) => item.name), fills: await run(fills) };
    for (const [mode, name, withRings] of [['default', 'default', false], ['forced-colors', 'forced', true], ['reduced-motion', 'reduced', false]]) {
      watch.beat(`${PAGE} in the ${mode} mode`);
      found.gallery[name] = await views(mode, list, withRings);
      await media(mode);
      found.rules[mode] = await pageRules(session, sessionId, `${PAGE} ${mode}`);
    }
    found.gallery.components = found.gallery.default.components;
    found.errors = problems;
    found.ms = Date.now() - start;
    report.steps = mediaSteps(found);
    const count = (view) => ({ elements: view.records.length, controls: view.records.filter((item) => item.control).length,
      states: view.records.filter((item) => item.state).length, motions: view.motions.length, rings: view.rings.length });
    report.facts = { overlays: found.gallery.overlays, components: found.gallery.components.length,
      ...Object.fromEntries(['default', 'forced', 'reduced'].map((name) => [name, count(found.gallery[name])])) };
    watch.beat('done');
  } catch (error) {
    report.errors.push(String(error.stack || error));
  } finally {
    watch.stop();
    close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  report.ms = Date.now() - start;
  finish();
}

// Run the check only when Node runs this file. The unit tests import the rules.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
