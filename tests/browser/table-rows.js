// The row layout of a narrow table (mohanraj00/mugham#390). The expected results come from issue 390 and docs/table.md.
import { waitFor } from './wait.js';

const PAGE = 'tests/browser/table-rows.html';

function view() {
  const by = (id) => document.getElementById(id);
  const root = (id) => by(id).shadowRoot;
  const area = (id) => root(id).querySelector('[role="group"]');
  // Only text that a person sees. A hidden element has no box.
  const shown = (node) => {
    let text = '';
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let each = walker.nextNode(); each; each = walker.nextNode()) if (each.parentElement.getClientRects().length) text += each.data;
    return text.replace(/\s+/g, ' ').trim();
  };
  const lines = (id) => [...root(id).querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map(shown));
  const names = (id) => [...root(id).querySelectorAll('tbody [part="column-name"]')].filter((node) => node.getClientRects().length).length;
  const tops = (id) => new Set([...root(id).querySelector('tbody tr').cells].map((cell) => Math.round(cell.getBoundingClientRect().top))).size;
  const side = (id) => area(id).scrollWidth > area(id).clientWidth;
  return {
    page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    rows: lines('rows'), plain: lines('plain'), scroll: lines('scroll'), source: lines('source'),
    names: names('rows'), tops: tops('rows'),
    side: { rows: side('rows'), plain: side('plain'), scroll: side('scroll'), source: side('source') },
    label: root('rows').querySelector('tbody tr').getAttribute('aria-label'),
    plainRoles: root('plain').querySelectorAll('table[role], tr[role], td[role], tbody th').length,
    targets: [...root('rows').querySelectorAll('thead button')].every((button) => button.getBoundingClientRect().height >= 28),
    sorts: [...root('rows').querySelectorAll('thead th')].map((th) => th.getAttribute('aria-sort')),
    focus: root('rows').activeElement?.textContent ?? '',
    pageText: root('source').querySelector('[part="view-status"]')?.textContent,
    panel: root('source').querySelector('[part="cite-panel"]').hidden ? '' : shown(root('source').querySelector('[part="cite-panel"]')),
  };
}

const LONG = 'x'.repeat(500);
const NARROW = [
  ['Product: Wooden train', 'Shelf: B2', 'Count: 12', 'Supplier: North Toys', 'Next delivery: 2027-01-12', 'Status: In stock'],
  ['Product: Kite', 'Shelf: A1', 'Count: 3', 'Supplier: No value', 'Next delivery: 2027-02-01', 'Status: Low'],
  ['Product: Puzzle', 'Shelf: C4', 'Count: 7', `Supplier: ${LONG}`, 'Next delivery: 2027-01-20', 'Status: No value'],
];
const WIDE = [
  ['Wooden train', 'B2', '12', 'North Toys', '2027-01-12', 'In stock'],
  ['Kite', 'A1', '3', '', '2027-02-01', 'Low'],
  ['Puzzle', 'C4', '7', LONG, '2027-01-20', ''],
];

export async function tableRowsChecks(session, id, base, modes, { open, evaluate, pageRules, axErrors }, problems) {
  const steps = [];
  const send = (method, params = {}) => session.send(method, params, id);
  const read = () => evaluate(session, id, `(${view})()`);
  const press = (host, selector) => evaluate(session, id,
    `(() => { const node = document.getElementById(${JSON.stringify(host)}).shadowRoot.querySelector(${JSON.stringify(selector)}); node.focus(); node.click(); return true; })()`);
  const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
  let where = PAGE;
  const check = (step, ok, detail) => steps.push({ page: where, step, ok: Boolean(ok), detail: JSON.stringify(detail)?.slice(0, 600) });
  try {
    // A width of 195 px is the layout width of a 390 px screen at a text size of 200%.
    for (const [width, mode] of [[390, 'light'], [390, 'dark'], [390, 'forced-colors'], [195, 'light'], [1280, 'light']]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setEmulatedMedia', { features: modes[mode] });
      where = `${PAGE} at ${width} px, ${mode}`;
      await open(session, id, base + '/' + PAGE, problems);
      steps.push(...await pageRules(session, id, where));
      const start = await waitFor(read, (value) => value.source.length === 25);
      const narrow = width < 500;
      check('The page does not scroll to the side', start.page, start.page);
      check('Each row shows the column name beside each value only in a narrow element', same(start.rows, narrow ? NARROW : WIDE), start.rows);
      check('The rows of a table with no option and with scroll do not change', same(start.plain, WIDE) && same(start.scroll, WIDE), start.plain);
      check('A table with no option gets no new role and no row header', start.plainRoles === 0, start.plainRoles);
      check('Each value has its own line only in the row layout', start.tops === (narrow ? 6 : 1), start.tops);
      check('The first value names the row', start.label === 'Wooden train', start.label);
      check('The sort controls keep the target size', start.targets, start.targets);
      if (narrow) {
        check('The row layout does not scroll to the side, and the default layout scrolls in its area',
          !start.side.rows && !start.side.source && start.side.plain && start.side.scroll, start.side);
      }
      for (const item of await axErrors(session, id, [['table', 'Stock'], ['row', 'Wooden train'], ['rowheader', narrow ? 'Product: Wooden train' : 'Wooden train'],
        ['cell', narrow ? 'Count: 12' : '12'], ['columnheader', 'Supplier']], where)) check(`The accessibility tree has ${item.role} ${item.name}`, item.ok, item.name);
      await press('rows', 'thead th:nth-child(2) button');
      const sorted = await read();
      check('A sort changes the order of the rows and keeps the focus', same(sorted.sorts, [null, 'ascending', null, null, null, null])
        && sorted.focus === 'Shelf' && same(sorted.rows.map((cells) => cells[0]), narrow ? ['Product: Kite', 'Product: Wooden train', 'Product: Puzzle']
          : ['Kite', 'Wooden train', 'Puzzle']), sorted.rows.map((cells) => cells[0]));
      const first = start.source[0];
      check('A cited cell and the follow-up button stay with their row', same(first, narrow
        ? ['Name: Toy 01', 'Shelf: B2', 'Count: 0 Source', 'Explain', 'Details'] : ['Toy 01', 'B2', '0 Source', 'Explain', 'Details']), first);
      await press('source', '[part="cite"]');
      const cited = await read();
      check('The citation of a cell opens', cited.panel.includes('Stock list'), cited.panel);
      await press('source', '[part="page-next"]');
      const next = await waitFor(read, (value) => value.source.length === 5);
      check('The next page shows the last rows in the same layout', next.source.length === 5
        && next.source[0][0] === (narrow ? 'Name: Toy 26' : 'Toy 26'), next.source[0]);
    }
  } catch (error) {
    check('Read the row layout checks', false, String(error));
  } finally {
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setEmulatedMedia', { features: modes.light });
  }
  return steps;
}
