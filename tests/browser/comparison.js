// The browser checks of the comparison (mohanraj00/mugham#349): the table relations, the narrow layout, forced colors
// and the refusals. The expected values come from the synthetic plans of examples/tables/plans.js.
import { waitFor } from './wait.js';

const PAGE = 'examples/tables/plans.html';

function view() {
  const [bound, plain] = [...document.querySelectorAll('mu-comparison')].map((node) => node.shadowRoot);
  const color = (value) => {
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.append(probe);
    const result = getComputedStyle(probe).color;
    probe.remove();
    return result;
  };
  const shown = (node) => node && getComputedStyle(node).display !== 'none';
  const table = bound.querySelector('table');
  const heads = [...table.querySelectorAll('thead th[scope="col"]')];
  const rows = [...table.querySelectorAll('tbody tr')];
  // Each cell of a body row has the column heading of its index, after the row heading.
  const cells = rows.map((row) => [...row.cells].slice(1).map((cell) => ({
    column: heads[cell.cellIndex - 1]?.firstChild.textContent,
    choice: cell.querySelector('[part="choice-name"]').firstChild.textContent,
    marks: [...cell.querySelectorAll('[part="choice-name"] [part="base"], [part="choice-name"] [part="pick"]')].map((mark) => mark.textContent),
    choiceShown: shown(cell.querySelector('[part="choice-name"]')),
    together: cell.querySelector('[part="choice-name"]').getBoundingClientRect().bottom
      <= (cell.querySelector('[part="value"], [part="missing"]').getBoundingClientRect().top + 1),
    text: [...cell.childNodes].filter((node) => node.getAttribute?.('part') !== 'choice-name').map((node) => node.textContent).join(''),
  })));
  const viewport = document.documentElement;
  return {
    labelledby: table.getAttribute('aria-labelledby') === 'title' && bound.getElementById('title').textContent === 'Membership plans',
    heads: heads.map((head) => head.textContent),
    rowHeads: rows.map((row) => row.cells[0].localName === 'th' && row.cells[0].getAttribute('scope') === 'row' ? row.cells[0].textContent : null),
    cells,
    pick: bound.querySelector('.pick-line')?.textContent,
    marks: bound.querySelectorAll('[part="model-mark"]').length + plain.querySelectorAll('[part="model-mark"]').length,
    plainPick: plain.querySelector('[part="pick"]'),
    fits: viewport.scrollWidth <= viewport.clientWidth,
    forced: matchMedia('(forced-colors: active)').matches
      && [...table.querySelectorAll('td')].every((cell) => getComputedStyle(cell).borderTopColor === color('CanvasText')
        || getComputedStyle(cell).borderTopStyle === 'none')
      && getComputedStyle(bound.querySelector('th [part="pick"]')).borderTopColor === color('Highlight')
      && getComputedStyle(bound.querySelector('[part="base"]')).borderTopColor === color('CanvasText'),
  };
}

// A fill that a rule refuses, and a literal from a model in a field that takes only a binding.
function refusals() {
  const [bound, plain] = document.querySelectorAll('mu-comparison');
  const result = {};
  const fill = structuredClone(plain.fill);
  plain.fill = { ...fill, data: { ...fill.data, base: 'Plan Z' } };
  result.base = [plain.dataset.state, plain.shadowRoot.textContent.includes('data.base: must name a choice')];
  plain.fill = fill;
  result.restored = plain.dataset.state;
  const literal = structuredClone(bound.fill);
  literal.data.rows[0].data.cells[1].data.value = 'EUR 1.00';
  bound.fill = literal;
  result.literal = [bound.dataset.state, bound.shadowRoot.textContent.includes('data.rows[0].data.cells[1].data.value')];
  return result;
}

export async function comparisonChecks(session, id, base, modes, { open, evaluate, pageRules, axErrors }, problems) {
  const steps = [];
  const send = (method, params = {}) => session.send(method, params, id);
  const read = (fn) => evaluate(session, id, `(${fn})()`);
  let where = PAGE;
  const check = (step, ok, detail) => steps.push({ page: where, step, ok: Boolean(ok), detail: JSON.stringify(detail) });
  try {
    for (const width of [1280, 375]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 880, deviceScaleFactor: 1, mobile: false });
      for (const mode of ['light', 'forced-colors', 'reduced-motion']) {
        await send('Emulation.setEmulatedMedia', { features: modes[mode] });
        where = `${PAGE} at ${width} px, ${mode}`;
        await open(session, id, base + '/' + PAGE, problems);
        await waitFor(() => evaluate(session, id,
          'document.querySelectorAll("mu-comparison").length === 2 && [...document.querySelectorAll("mu-comparison")].every((node) => node.shadowRoot?.querySelector("table"))'), Boolean);
        steps.push(...await pageRules(session, id, where));
        for (const item of await axErrors(session, id, [
          ['group', 'Membership plans'], ['table', 'Membership plans'], ['table', 'Two plans with no mark'],
          ['button', 'Open source: Synthetic plan sheet'],
        ], where)) check(`The accessibility tree has ${item.role} ${item.name}`, item.ok, item.name);
        const state = await read(view);
        check('Each choice is a column heading, each row has a row heading, and the table has the title as its name',
          state.labelledby && JSON.stringify(state.heads) === JSON.stringify(['Plan ABase', 'Plan BRecommended', 'Plan C'])
          && JSON.stringify(state.rowHeads) === JSON.stringify(['Yearly fee', 'Loans', 'Cost for 30 loans']), state);
        check('Each value is in the column of its choice', state.cells.every((row) => row.length === 3
          && row.every((cell, index) => cell.column === ['Plan A', 'Plan B', 'Plan C'][index] && cell.choice === cell.column)), state.cells);
        const [fee, loans] = state.cells;
        check('A bound value shows its unit and its subject, a difference shows its label, and a value that is not known shows its text',
          fee[1].text.includes('18.00EURPlan B') && fee[1].text.includes('Compared with Plan A: 12.00 lessEURPlan B')
          && loans[2].text === 'Not known: Not published' && !loans[0].text.includes('Compared'), { fee, loans });
        check('Each cell has the marks of its choice beside the name, so a narrow screen shows the base choice and the mark of the page',
          state.cells.every((row) => JSON.stringify(row.map((cell) => cell.marks)) === JSON.stringify([['Base'], ['Recommended'], []])), state.cells);
        check('The mark of the page is text with its reason, and a comparison with no mark shows none',
          state.pick === 'Recommended Plan B. Reason: Lowest cost for 30 loans' && state.plainPick === null && state.marks === 0, state);
        check(width === 375 ? 'On a narrow screen, each value shows the name of its choice above it, and the page fits'
          : 'On a wide screen, the name of the choice is only the column heading',
        state.fits && state.cells.flat().every((cell) => cell.choiceShown === (width === 375) && (width !== 375 || cell.together)), state);
        if (mode === 'forced-colors') check('Forced colors keep the cell borders and the marks', state.forced, state);
      }
    }
    const result = await read(refusals);
    check('A base that is not a choice is refused, and a valid fill shows again',
      result.base[0] === 'refused' && result.base[1] && result.restored !== 'refused', result);
    check('A literal from a model in a field that takes only a binding is refused', result.literal[0] === 'refused' && result.literal[1], result);
  } catch (error) {
    check('Read the comparison', false, String(error));
  } finally {
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setEmulatedMedia', { features: modes.light });
  }
  return steps;
}
