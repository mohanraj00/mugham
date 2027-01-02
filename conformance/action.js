// Run the action cases of the conformance set. conformance/README.md, "Action cases", gives the format.
// kit.mjs uses trace and modelSteps in Node.js, and elementSteps in a page. tests/browser/action-cases.js also uses elementSteps.
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

// Do the events of a case with the steps of one action, and give the requests and the states with the names try-1, key-1 and time.
export function trace(events, { steps, sent, state }) {
  const names = { id: [], key: [] };
  const requests = [];
  // Name each new request before the next event, because a receipt can use its names.
  const record = () => {
    for (const { id, key, edits, ...rest } of sent.splice(0)) {
      if (!names.id.includes(id)) names.id.push(id);
      if (!names.key.includes(key)) names.key.push(key);
      requests.push({ id: `try-${names.id.indexOf(id) + 1}`, key: `key-${names.key.indexOf(key) + 1}`, ...rest,
        ...(edits ? { edits: edits.map((edit) => ({ ...edit, time: ISO_TIME.test(edit.time) ? 'time' : edit.time })) } : {}) });
    }
  };
  const real = (kind, prefix, value) => {
    const [, number] = new RegExp(`^${prefix}-([1-9][0-9]*)$`).exec(value) ?? [];
    return names[kind][number - 1] ?? value;
  };
  const states = events.map((event) => {
    const receipt = event.receipt && { ...event.receipt, ...(Object.hasOwn(event.receipt, 'id') ? { id: real('id', 'try', event.receipt.id) } : {}),
      ...(Object.hasOwn(event.receipt, 'key') ? { key: real('key', 'key', event.receipt.key) } : {}) };
    steps[event.do]({ ...event, receipt, id: names.id.at(-1) });
    record();
    return state();
  });
  return JSON.parse(JSON.stringify({ requests, states }));
}

// The steps of an action with no element, for receipts.json.
export function modelSteps(action, binding) {
  const errors = action.bind(binding);
  if (errors.length) throw new Error(errors.join('; '));
  const sent = [];
  const send = (request) => request && sent.push(request);
  return { sent, state: () => action.state, steps: {
    press: () => send(action.start()),
    'no-receipt': ({ id }) => action.noReceipt(id),
    retry: () => send(action.retry()),
    cancel: () => action.cancel(),
    receipt: ({ receipt }) => action.receipt(receipt),
  } };
}

// The steps of an element in a page, for elements.json. An action button, a form, a form card and a data grid have the same answer.
export function elementSteps(node, { fill, binding }) {
  const sent = [];
  node.addEventListener('mu-action', (event) => sent.push(event.detail));
  // The host names the author, because the kit does not take the author from the fill only.
  if (fill.slots) node.actor = fill.slots.authorship;
  node.fill = fill;
  node.action = binding;
  const root = () => node.shadowRoot;
  // A person can use only a control that the page shows.
  const shown = (part) => [...root().querySelectorAll(`[part="${part}"]`)].find((item) => item.getClientRects().length > 0);
  const click = (part) => shown(part)?.click();
  const type = (input, value) => {
    input.value = value;
    for (const name of ['input', 'change']) input.dispatchEvent(new Event(name, { bubbles: true, composed: true }));
  };
  const select = (place, value) => place.querySelector(`[part="edit-type"] input[value="${value}"]`).click();
  const enter = (target) => target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
  const line = (name) => [...root().querySelectorAll('[part="line"]')].find((item) => item.dataset.name === name);
  const places = {
    'editable-form': (name) => root().querySelectorAll('mu-field, mu-date-field, mu-long-text-field')[fill.data.fields.findIndex((item) => item.data.name === name)].shadowRoot,
    'form-card': (name) => {
      if (!shown('editor')) line(name).querySelector('[part="value"]').click();
      return line(name).querySelector('[part="editor"] [data-state]').shadowRoot;
    },
  };
  const at = (list, key) => list.findIndex((item) => item.data.key === key);
  const cell = ({ row, column }) => root().querySelectorAll('tbody tr')[at(fill.data.rows, row)].querySelectorAll('td')[at(fill.data.columns, column)];
  const steps = {
    press: () => (fill.component === 'action-button' ? root().querySelector('button').click() : root().querySelector('form')?.requestSubmit()),
    confirm: () => click('accept'),
    dismiss: () => click('cancel'),
    change: (event) => type(places[fill.component](event.field).querySelector('input, textarea'), event.value),
    'edit-type': (event) => select(places[fill.component](event.field), event.type),
    save: (event) => line(event.field).querySelector('[part="save"]').click(),
    'no-receipt': ({ id }) => node.noReceipt(id),
    retry: () => click('retry'),
    cancel: () => click('cancel'),
    receipt: ({ receipt }) => node.receipt(receipt),
  };
  if (fill.component === 'data-grid') Object.assign(steps, {
    change: (event) => {
      cell(event).focus();
      enter(cell(event));
      type(root().querySelector('td input'), event.value);
    },
    'edit-type': (event) => select(root(), event.type),
    save: () => enter(root().querySelector('td input')),
  });
  return { sent, state: () => node.dataset.state, steps };
}
