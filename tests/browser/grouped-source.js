// The native controls of a grouped source work in both renderers at phone width.
import { waitFor } from './wait.js';
import { MARKUP } from '../source-literals.mjs';

const PAGE = 'tests/browser/grouped-source.html';
const PARTS = ['group', 'group-toggle', 'expand'];

async function mountLiteralViews(text) {
  const { bindSource, createKit, fill } = await import('/src/kit.js');
  const { mount } = createKit({ actor: { type: 'agent', id: 'reader' } });
  const columns = ['id', 'title', 'shelf'].map((name) => ({ name, type: 'text' }));
  const source = { source: 'loans', columns: ['title'], view: { group: { column: 'shelf', collapsed: [text] }, expand: { key: text } } };
  const views = [];
  for (const match of [false, true]) {
    const root = document.createElement('div');
    document.getElementById('stage').append(root);
    const rows = [{ id: match ? text : 'L-1', title: match ? text : 'River maps', shelf: 'First shelf' },
      { id: 'L-2', title: 'Seed guide', shelf: match ? text : 'Second shelf' }];
    bindSource(root, 'loans', { columns, key: 'id', rows });
    views.push(...[
      mount('table', { label: 'Loan table', columns: ['Title'], source }, { parent: root }),
      mount('data-grid', { label: 'Loan grid', columns: [fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' })], source }, { parent: root }),
    ].map((node) => ({ node, match })));
  }
  window.muLiteralViews = () => views.map(({ node, match }) => {
    const root = node.shadowRoot;
    const controls = [...root.querySelectorAll('[part="expand"]')];
    const groups = [...root.querySelectorAll('[part="group-toggle"]')];
    return {
      tag: node.localName, match, state: node.dataset.state, rows: controls.length, groups: groups.length,
      open: controls.filter((button) => button.getAttribute('aria-expanded') === 'true').map((button) => button.getAttribute('aria-label')),
      closed: groups.filter((button) => button.getAttribute('aria-expanded') === 'false').map((button) => button.textContent),
      detail: root.querySelector('.row-details dd')?.textContent ?? null,
      hasText: root.textContent.includes(text), hasElement: Boolean(root.querySelector('mark, [data-view-literal]')),
      hasOption: [...root.querySelectorAll('option')].some((option) => option.value.includes(text) || option.textContent.includes(text)),
      attributes: [...root.querySelectorAll('*')].flatMap((item) => [...item.attributes])
        .filter(({ value }) => value.includes(text)).map(({ name, value }) => [name, value]),
    };
  });
  return true;
}

export async function groupedSourceChecks(session, sessionId, base, modes, { evaluate, open, key, axErrors }, problems) {
  const steps = [];
  const step = (name, ok, detail) => steps.push({ page: PAGE, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const send = (method, args) => session.send(method, args, sessionId);
  const run = (expression) => evaluate(session, sessionId, expression);
  try {
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    for (const [mode, features] of Object.entries(modes)) {
      await send('Emulation.setEmulatedMedia', { features });
      await open(session, sessionId, `${base}/${PAGE}`, problems);
      await run(`window.grouped = (tag, part) => document.querySelector('mu-' + tag).shadowRoot.querySelector('[part="' + part + '"]'); true`);
      const ready = await waitFor(() => run(`Boolean(grouped('table', 'expand') && grouped('data-grid', 'expand'))`), Boolean);
      step(`${mode}: both bound components show the start view and refuse a keyless expansion`,
        ready && (await run('muKeylessRefusal && muGroupedFetches === 2')), ready);
      if (!ready) continue;
      const firstDetails = await run(`(() => {
        const button = grouped('table', 'expand');
        const root = button.getRootNode();
        const area = root.querySelector('[part="table"]');
        const header = root.querySelector('thead th button').closest('th');
        const before = header.style.minWidth;
        header.style.minWidth = '375px';
        const left = area.getBoundingClientRect().left + area.clientLeft;
        const right = left + area.clientWidth;
        const rect = button.getBoundingClientRect();
        const result = { width: innerWidth, scrollLeft: area.scrollLeft, overflow: area.scrollWidth > area.clientWidth,
          visible: rect.width > 0 && rect.left >= Math.max(0, left) && rect.right <= Math.min(innerWidth, right) };
        header.style.minWidth = before;
        return result;
      })()`);
      step(`${mode}: the first table Details button is visible at 375 pixels with no horizontal scroll`,
        firstDetails.width === 375 && firstDetails.overflow && firstDetails.scrollLeft === 0 && firstDetails.visible, firstDetails);
      const names = await axErrors(session, sessionId, [['combobox', 'Group by'], ['row', 'open (2 rows)'],
        ['button', 'open (2 rows)'], ['button', 'Details for L-1']], PAGE);
      step(`${mode}: the select, group row and two disclosure buttons have accessible names`, names.every(({ ok }) => ok), names);
      for (const tag of ['table', 'data-grid']) {
        const where = `${mode} ${tag}`;
        const node = (part) => `grouped('${tag}', '${part}')`;
        // Start each Tab walk above this component. The real Tab key must reach each control.
        for (const part of PARTS) {
          const expression = node(part);
          await run(`document.querySelector('#start').focus(); true`);
          let focused = false;
          for (let index = 0; index < 24 && !focused; index += 1) {
            await key(session, sessionId, 'Tab', 'Tab', 9);
            focused = await run(`${expression}.getRootNode().activeElement === ${expression}`);
          }
          const focus = await run(`(() => {
            const control = ${expression};
            control.scrollIntoView({ block: 'center', inline: 'nearest' });
            const style = getComputedStyle(control);
            const box = control.getBoundingClientRect();
            return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
              x: box.left + box.width / 2, y: box.top + box.height / 2, visible: control.matches(':focus-visible'),
              ring: parseFloat(style.outlineWidth), height: box.height, least: window.muControlSize(control),
              motion: style.transitionProperty === 'none' };
          })()`);
          step(`${where}: Tab reaches the ${part} control with a focus ring at 375 pixels`,
            focused && focus.visible && focus.ring >= 2 && focus.width === 375 && focus.scrollWidth <= 375
              && focus.height >= focus.least && (mode !== 'reduced-motion' || focus.motion), focus);

          // Re-enable hover on the phone layout with a mouse pointer.
          await send('Emulation.setTouchEmulationEnabled', { enabled: false });
          const hover = await run(`(() => {
            const control = ${expression};
            control.blur();
            control.scrollIntoView({ block: 'center', inline: 'nearest' });
            const box = control.getBoundingClientRect();
            return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
          })()`);
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hover.x, y: hover.y });
          const hovered = await waitFor(() => run(`(() => {
            const control = ${expression};
            const style = getComputedStyle(control);
            return control.matches(':hover') && (style.boxShadow !== 'none' || style.borderColor === style.color
              || matchMedia('(forced-colors: active)').matches);
          })()`), Boolean);
          step(`${where}: hover reaches the ${part} control at phone width`, hovered, hover);
          await send('Emulation.setTouchEmulationEnabled', { enabled: true });
        }
        await run(`${node('expand')}.focus(); true`);
        await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
        const closed = await run(`${node('expand')}.getAttribute('aria-expanded') === 'false'
          && ${node('expand')}.getRootNode().activeElement === ${node('expand')}`);
        await key(session, sessionId, ' ', 'Space', 32, ' ');
        const detail = await run(`(() => {
          const button = ${node('expand')};
          const panel = button.getRootNode().getElementById(button.getAttribute('aria-controls'));
          return panel && { words: panel.textContent, open: button.getAttribute('aria-expanded') };
        })()`);
        step(`${where}: Enter and Space close and open the row, and the detail has only shown columns`,
          closed && detail?.open === 'true' && detail.words === 'TitleRiver mapsStatusopen', detail);

        await run(`${node('group-toggle')}.focus(); true`);
        await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
        const collapsed = await run(`(() => {
          const button = ${node('group-toggle')};
          return button.getAttribute('aria-expanded') === 'false' && button.getRootNode().activeElement === button
            && button.closest('tr').getAttribute('aria-expanded') === 'false'
            && ${node('expand')}.getAttribute('aria-label') === 'Details for L-2';
        })()`);
        await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
        const reopened = await run(`${node('expand')}.getAttribute('aria-expanded') === 'true'`);
        step(`${where}: Enter collapses and opens the group, and the row keeps its state`, collapsed && reopened, { collapsed, reopened });

        const changed = await run(`(() => {
          const select = ${node('group')};
          select.value = 'title';
          select.dispatchEvent(new Event('change'));
          const byTitle = ${node('group-toggle')}.textContent.includes('River maps');
          select.value = '';
          select.dispatchEvent(new Event('change'));
          return byTitle && !${node('group-toggle')} && ${node('expand')}.getAttribute('aria-expanded') === 'true'
            && muGroupedFetches === 2;
        })()`);
        step(`${where}: the Group by select changes or removes the group without another fetch`, changed, changed);
      }
    }
    await run(`(${mountLiteralViews})(${JSON.stringify(MARKUP)})`);
    const literals = await waitFor(() => run('muLiteralViews()'), (views) => views.every(({ state }) => state !== 'loading'));
    const absent = literals.filter(({ match }) => !match);
    const present = literals.filter(({ match }) => match);
    const groupLabel = `${MARKUP} (1 row)`;
    const rowLabel = `Details for ${MARKUP}`;
    const plain = (view) => view.state === 'default' && view.groups === 2 && !view.hasElement && !view.hasOption;
    step('a missing literal key or group value shows no markup text, name or element', absent.length === 2
      && absent.every((view) => plain(view) && view.rows === 2 && view.open.length === 0 && view.closed.length === 0
        && view.detail === null && !view.hasText && view.attributes.length === 0), absent);
    step('a matching literal key and group value show only row text and accessible names', present.length === 2
      && present.every((view) => plain(view) && view.rows === 1 && view.open.join() === rowLabel && view.closed.join() === `▸${groupLabel}`
        && view.detail === MARKUP && view.hasText && JSON.stringify(view.attributes) === JSON.stringify([
          ['aria-label', rowLabel], ['aria-label', groupLabel], ['aria-label', groupLabel],
        ])), present);
  } finally {
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await send('Emulation.clearDeviceMetricsOverride', {});
    await send('Emulation.setEmulatedMedia', { features: modes.light });
  }
  return steps;
}
