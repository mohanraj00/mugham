// An editable grid with typed cells (catalog/data-grid.json). A person moves between the cells with the
// keyboard and edits one cell in place. Each saved change goes to the application as one action. The cell
// shows a text marker until the receipt comes back. The kit computes no formula: the application sends each
// new value in a new fill. src/components/data-grid.md gives the rules. Instead of rows, a fill can name a
// source that the page bound in code. Such a grid is read-only (mohanraj00/mugham#278).
import { kitMessage, t, valueText } from '../locale.js';
import { MuElement } from '../primitives/base.js';
import { editTypeGroup } from '../primitives/fields.js';
import { ActionState, BINDING_KEYS, canRetry } from '../actions/action.js';
import { isRevision } from '../offline/queue.js';
import { beginFieldObservation, beginUIObservation } from '../observation.js';
import { isLocalRefusal } from '../field-refusals.js';
import { authorLine, between, el, readingKey, setText, sheet, showsText } from '../render/dom.js';
import { BOUND_VALUES, REBIND } from '../render/bind.js';
import { BOUND_CSS, BoundCellView, bindingAt, rebindValues, shownData } from '../render/bound-view.js';
import { CONTRACTS } from '../render/registry.js';
import { PLACE_ERRORS } from '../render/source.js';
import { SourceView } from '../render/source-view.js';
import { GROUP_VIEW_CSS, groupSelect, sourceViewRows } from '../render/group-view.js';
import { checkFollowUp, followUpButton, markFollowUp, pressFollowUp, refText } from '../render/follow-up-view.js';
import { isDate, NUMBER } from '../render/validate.js';
import { PATIENCE, patienceOf, ReceiptTimer } from './pending.js';
import { REFERENCE_CSS, showReference } from './receipt.js';
import { PERSON, sendAction, sessionClearing } from '../session.js';
import { FRESHNESS_CHANGED, heldReason } from '../render/freshness.js';
import { fieldState, fieldStateKey, pageFieldState } from './field-state.js';
import { BaseChoices, CHOICES_CSS, updateEntries, updateError } from './mounted-update.js';
import { UpdateOrder } from '../update-order.js';
import { isSourceKind, ValueSources } from '../source-kinds.js';

// The key of the follow-up column. A symbol is never equal to the key of a column of a fill.
const FOLLOW_UP = Symbol('follow-up');
// The maximum number of code points of a text value. It is the limit of catalog/text-cell.json.
const MAX_TEXT = 500;
// The maximum number of UTF-16 units that a person can type in an editor.
const MAX_INPUT = 1000;
// The names of the values that a request sends for one change. A binding needs the labels, and no person sees them.
const SENT = Object.freeze({ row: 'Row', column: 'Column', value: 'Value' });
const TYPES = Object.freeze(['text', 'number', 'date', 'choice']);
// The column type of a bound source that each cell type shows.
const SOURCE_TYPES = Object.freeze({ text: 'text', number: 'number', date: 'date', choice: 'enum' });
// The keys of a binding.
const KEYS = BINDING_KEYS['data-grid'];
// The limits of the contracts: 200 rows, 30 columns, 20 choices, a key of 40 characters and a label of 80 characters.
const MAX_ROWS = 200;
const MAX_COLUMNS = 30;
const MAX_CHOICES = 20;
const MAX_KEY = 40;
const MAX_LABEL = 80;
// The label of a grid has 120 characters at most. The application gives it as the title of the binding.
const MAX_TITLE = 120;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const short = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max * 2 && [...value].length <= max;
const sameList = (left, right) => left.length === right.length && left.every((item, index) => item === right[index]);

// The source needs a key column: the key and the label of each row are its key cell. Each column of the grid shows a
// source column of the same type, and a choice column has the values of an enum column. The check of the element compares
// the column keys with the source, so a column with a different key has no error here.
function columnErrors(data, { key, columns }) {
  if (key === null) return ['data.source.source: a grid needs a source with a key column'];
  const types = new Map(columns.map((column) => [column.name, column]));
  return data.columns.flatMap(({ data: column }, index) => {
    const source = types.get(column.key);
    const at = `data.columns[${index}].data`;
    if (!source) return [];
    if (source.type !== SOURCE_TYPES[column.type]) return [`${at}.type: the source column ${column.key} has the type ${source.type}`];
    return column.type === 'choice' && !sameList(column.choices ?? [], source.values)
      ? [`${at}.choices: must be the values of the source column ${column.key}`] : [];
  });
}

// The names of the values in a row of a follow-up. With a source, a row has the shown columns and the key column.
const rowValues = (data, declared = null) => (declared ? [...data.source.columns, declared.key] : data.columns.map(({ data: column }) => column.key));

// The errors of the title, the rows and the columns of a binding. The application gives the title of the grid,
// and the key, the label and the type of each row and each column that a person can edit. Thus a fill cannot
// give a different meaning to a key, or a different name to the target of the bound arguments.
function policyErrors(binding) {
  const errors = [];
  if (!short(binding.title, MAX_TITLE)) errors.push('title must be the title of the grid, with 1 to 120 characters');
  const rows = isObject(binding.rows) ? Object.entries(binding.rows) : null;
  if (!rows || rows.length > MAX_ROWS || !rows.every(([key, label]) => short(key, MAX_KEY) && short(label, MAX_LABEL))) {
    errors.push('rows must map each editable row key to its label');
  }
  const columns = isObject(binding.columns) ? Object.entries(binding.columns) : null;
  const valid = ([key, column]) => short(key, MAX_KEY) && isObject(column)
    && Object.keys(column).every((name) => name === 'label' || name === 'type' || name === 'choices')
    && short(column.label, MAX_LABEL) && TYPES.includes(column.type)
    && (column.type === 'choice'
      ? Array.isArray(column.choices) && column.choices.length >= 1 && column.choices.length <= MAX_CHOICES
        && column.choices.every((choice) => short(choice, MAX_LABEL)) && new Set(column.choices).size === column.choices.length
      : column.choices === undefined);
  if (!columns || columns.length > MAX_COLUMNS || !columns.every(valid)) {
    errors.push('columns must map each editable column key to its label and its type, with the choices of a choice column');
  }
  // The application gives the token of each cell, because a model can make the fill.
  const revisions = binding.revisions === undefined ? [] : isObject(binding.revisions) ? Object.entries(binding.revisions) : null;
  if (!revisions || (rows && columns && !revisions.every(([row, cells]) => Object.hasOwn(binding.rows, row) && isObject(cells)
    && Object.entries(cells).every(([column, token]) => Object.hasOwn(binding.columns, column) && isRevision(token))))) {
    errors.push('revisions must map editable row keys and column keys to a text of 1 to 128 characters');
  }
  // The application gives the source kind of each cell for the same reason.
  const sources = binding.sources === undefined ? [] : isObject(binding.sources) ? Object.entries(binding.sources) : null;
  if (!sources || (rows && columns && !sources.every(([row, cells]) => Object.hasOwn(binding.rows, row) && isObject(cells)
    && Object.entries(cells).every(([column, kind]) => Object.hasOwn(binding.columns, column) && isSourceKind(kind))))) {
    errors.push('sources must map editable row keys and column keys to source kinds that the page declared');
  }
  // Only the application makes a column typed. The action path checks the editor.
  const typed = binding.typed ?? [];
  if (!Array.isArray(typed) || new Set(typed).size !== typed.length
    || !typed.every((key) => typeof key === 'string' && (!columns || Object.hasOwn(binding.columns, key)))) {
    errors.push('typed must list editable column keys, each one time');
  }
  return errors;
}

// The edit type that the person selected in an open editor, or null.
const editedType = ({ types }) => types?.querySelector('input:checked')?.value ?? null;

// A frozen copy with no prototype, so a key such as constructor is not in the map.
const frozenMap = (entries) => Object.freeze(Object.assign(Object.create(null), Object.fromEntries(entries)));
const MOVES = Object.freeze({ ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] });

// The value of a typed text, or the reason that the grid refuses it. An empty text gives an empty cell.
function parse(column, raw) {
  // A choice is exact text. A choice can have a space at its start or its end, so the exact text comes first.
  if (column.type === 'choice' && column.choices.includes(raw)) return { value: raw };
  const words = column.type === 'text' ? raw : raw.trim();
  if (words === '') return { value: '' };
  if (column.type === 'text') {
    let count = 0;
    for (const _ of words) count += 1;
    return count > MAX_TEXT ? { reason: t('grid.too_long', { count: MAX_TEXT }) } : { value: words };
  }
  if (column.type === 'number') {
    const number = NUMBER.test(words) ? Number(words) : NaN;
    return Number.isFinite(number) ? { value: number } : { reason: t('field.number') };
  }
  if (column.type === 'date') {
    return isDate(words) ? { value: words } : { reason: t('field.date') };
  }
  if (column.choices.includes(words)) return { value: words };
  // A typed text can differ from one choice only by the spaces at its start and its end.
  const near = column.choices.filter((choice) => choice.trim() === words);
  return near.length === 1 ? { value: near[0] } : { reason: t('grid.choice', { choices: between(column.choices, t('common.separator')) }) };
}

export class MuDataGrid extends MuElement {
  static component = 'data-grid';
  static styles = [REFERENCE_CSS, CHOICES_CSS, BOUND_CSS, sheet(`
    :host { display: block; min-width: 0; }
    .grid { color: var(--mu-color-text); font: var(--mu-type-body); display: flex; flex-direction: column; gap: var(--mu-space-2); }
    /* The frame fits the columns. A wide grid scrolls in the frame. */
    .scroll {
      overflow: auto; max-block-size: 30rem; background: var(--mu-color-surface);
      inline-size: fit-content; max-inline-size: 100%;
      border: 1px solid var(--mu-color-border-subtle); border-radius: var(--mu-radius-2);
    }
    table { border-collapse: separate; border-spacing: 0; }
    th, td {
      text-align: start; vertical-align: top; padding: var(--mu-space-2) var(--mu-space-3);
      min-width: 5rem; max-width: 16rem; block-size: var(--mu-size-control); overflow-wrap: break-word; background: var(--mu-color-surface);
      padding-block: var(--mu-space-1); vertical-align: middle;
      border-block-end: 1px solid var(--mu-color-border-subtle);
    }
    tbody tr:last-child > * { border-block-end: 0; }
    /* The header row is different from the body: a subtle surface, caption text and the muted color. */
    thead th, thead td {
      background: var(--mu-color-surface-subtle); color: var(--mu-color-text-muted);
      font: var(--mu-type-caption); font-weight: var(--mu-type-weight-strong);
      border-block-end: 1px solid var(--mu-color-border);
    }
    thead th.number { text-align: end; }
    tbody th { font-weight: 400; }
    tbody tr:hover > * { background: color-mix(in srgb, var(--mu-color-surface-subtle) 60%, var(--mu-color-surface)); }
    thead th, thead td { position: sticky; inset-block-start: 0; z-index: 2; }
    tbody th, thead td { position: sticky; inset-inline-start: 0; z-index: 1; }
    thead td { z-index: 3; }
    td.number { text-align: end; font-variant-numeric: tabular-nums; }
    td[aria-readonly="true"] { color: var(--mu-color-text-muted); }
    td:focus-visible, .editor:focus-visible { outline-offset: -2px; }
    .marker { display: block; font: var(--mu-type-caption); font-weight: var(--mu-type-weight-strong); }
    .field-announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .marker.bound { display: flex; }
    td.number .marker.bound { justify-content: flex-end; }
    .marker.bound[hidden] { display: none; }
    .marker.source, .marker.bound { font-weight: inherit; color: var(--mu-color-text-muted); }
    td[data-state="error"] .marker, .status.error { color: var(--mu-color-danger); }
    .editor {
      font: inherit; color: var(--mu-color-text); background: var(--mu-color-surface); width: 100%; min-width: 4rem;
      border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-1); padding: var(--mu-space-1);
    }
    p { margin: 0; overflow-wrap: anywhere; }
    /* With no choices, the grid has the height of a grid that never got an update. */
    .choices:empty { display: none; }
    fieldset {
      margin: var(--mu-space-1) 0 0; padding: var(--mu-space-2); border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-1);
      display: flex; flex-direction: column; gap: var(--mu-space-1); text-align: start; white-space: normal;
    }
    fieldset[hidden] { display: none; }
    legend, .hint { font: var(--mu-type-caption); }
    .hint { color: var(--mu-color-text-muted); }
    .option { display: flex; flex-wrap: wrap; align-items: center; min-height: var(--mu-size-control); }
    .option input { margin: 0; inline-size: 1.25rem; block-size: 1.25rem; cursor: pointer; }
    .option label { display: inline-flex; align-items: center; min-height: var(--mu-size-control); min-width: var(--mu-size-control);
      padding-inline: var(--mu-space-2); cursor: pointer; }
    .title { font-weight: var(--mu-type-weight-strong); }
    .status { font: var(--mu-type-caption); min-height: 1.5em; }
    .status.done { color: var(--mu-color-success); border-inline-start: 2px solid currentColor; padding-inline-start: var(--mu-space-2); }
    .pending-exits { display: flex; flex-wrap: wrap; gap: var(--mu-space-2); }
    .pending-exits[hidden] { display: none; }
    .pending-exits button, .base-choices button {
      min-width: var(--mu-size-control); min-height: var(--mu-size-control); padding: var(--mu-space-2) var(--mu-space-3);
      border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-1);
      background: var(--mu-color-surface); color: var(--mu-color-text); font: var(--mu-type-body); cursor: pointer;
    }
    .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    .view-controls { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-2); margin-block-end: var(--mu-space-2); }
    .view-controls:empty { display: none; }
    .view-control { display: inline-flex; align-items: center; gap: var(--mu-space-1); font: var(--mu-type-caption); }
    .view-controls select, .view-controls button { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    .view-controls [aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }
    [part="follow-up"] { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    [part="follow-up"][aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }
    @media (forced-colors: active) {
      .scroll, th, td, .editor, fieldset { border-color: CanvasText; }
      .hint { color: CanvasText; }
      thead th, thead td { color: CanvasText; }
      th, td { background: Canvas; }
      td[aria-readonly="true"], td[data-state="error"] .marker, .status.done, .status.error, .muted { color: CanvasText; }
      .pending-exits button, .base-choices button { background: ButtonFace; color: ButtonText; border-color: ButtonText; forced-color-adjust: none; }
    }
  `), GROUP_VIEW_CSS];

  #action = new ActionState();
  // The rows and the columns that the application binds, or null.
  #policy = null;
  #columns = [];
  #rows = [];
  // The changes that have no receipt with ok, by cell id. A change is changed, pending or error.
  #changes = new Map();
  // The change of the pending request.
  #sent = null;
  // The values that a receipt or an update of the page gave, by cell id, until the application sends new data.
  #confirmed = new Map();
  #marks = new Map();
  #baseChanges = new Map();
  // The updates of the page, by cell id: the token of each new value, the new base value of each draft that waits for the
  // choice of the person, and the newest update of the pending cell.
  #tokens = new Map();
  #next = new Map();
  #held = new Map();
  #order = new UpdateOrder();
  #sources = new ValueSources();
  // The view of each cell with a bound value, by cell id.
  #bound = new Map();
  #choices = new Map();
  #choicesHost = null;
  #announcement = null;
  #seen = '';
  // The keys of the cell that has the Tab stop, and the open editor.
  #current = null;
  #editing = null;
  #armed = false;
  #scroll = null;
  #status = null;
  #reference = null;
  #success = null;
  #pending = null;
  #timer = new ReceiptTimer();
  #patience = PATIENCE;
  static [PLACE_ERRORS](data, place, declared) {
    const errors = declared ? columnErrors(data, declared) : [];
    return errors.length || !data.follow_up ? errors : checkFollowUp(place, data.follow_up, rowValues(data, declared)).errors;
  }

  #source = new SourceView(this, CONTRACTS['data-grid']?.data.source?.operations ?? [], {
    show: (result) => this.#showSource(result),
    wait: () => this.#waitSource(),
    fail: (errors) => this.refuse(errors),
    check: (declared) => this.#sourceErrors(declared),
    label: (name) => this.fill?.data.columns.find(({ data: column }) => column.key === name)?.data.label ?? name,
    sortSelect: true,
    groupSelect: (...options) => groupSelect(...options),
    showsKey: () => true,
  });
  #rowsHost = null;
  #empty = null;
  // The key column of the source and the template slots of the follow-up, after the check of the binding.
  #keyColumn = null;
  #slots = [];

  // The state of the action can only be read. Only the binding, a saved change and a receipt change it.
  get action() {
    return this.#action;
  }

  // The application binds the tool, its fixed arguments, and the rows and the columns that a person can edit.
  // Each request also sends row, column and value. The grid has no label and no confirm step, so the
  // binding has no other key.
  set action(binding) {
    let errors = ['the action must be an object'];
    let policy = null;
    if (binding === null) errors = this.#action.bind(null);
    else if (isObject(binding)) {
      errors = Object.keys(binding).every((key) => KEYS.includes(key))
        ? policyErrors(binding) : ['a data grid accepts only tool, arguments, title, rows, columns, revisions, sources, typed and editor'];
      // The policy is valid before the action changes, so a refused binding changes nothing.
      if (!errors.length) errors = this.#action.bind({ tool: binding.tool, arguments: binding.arguments, editable: SENT,
        ...(binding.typed?.length ? { typed: ['value'] } : {}), ...(binding.editor === undefined ? {} : { editor: binding.editor }) });
      if (!errors.length) {
        policy = Object.freeze({ title: binding.title, typed: Object.freeze([...(binding.typed ?? [])]), rows: frozenMap(Object.entries(binding.rows)),
          columns: frozenMap(Object.entries(binding.columns).map(([key, column]) => [key, Object.freeze({ label: column.label,
            type: column.type, choices: Object.freeze([...(column.choices ?? [])]) })])),
          revisions: frozenMap(Object.entries(binding.revisions ?? {}).map(([row, cells]) => [row, frozenMap(Object.entries(cells))])) });
      }
    }
    if (errors.length) throw new TypeError('action: ' + errors.join('; '));
    this.#policy = policy;
    this.#sources.bind(policy ? Object.entries(binding.sources ?? {}).flatMap(([row, cells]) => Object.entries(cells).map(([column, kind]) => [JSON.stringify([row, column]), kind])) : []);
    // A new binding is a new target, so no change of the old target stays.
    this.#forget();
    this.#updatePending();
    if (this.fill) this.fill = this.fill;
  }

  #forget() {
    this.#bound.clear();
    this.#changes.clear();
    this.#confirmed.clear();
    this.#marks.clear();
    this.#baseChanges.clear();
    this.#forgetUpdates();
    this.#sent = null;
    this.#success = null;
  }

  #forgetUpdates() {
    this.#tokens.clear();
    this.#next.clear();
    this.#held.clear();
  }

  [PERSON]() {
    this.#timer.clear();
    this.#action.renew();
    this.#editing = null;
    this.#pending = null;
    this.#forget();
    this.#order.reset();
    this.#sources.bind([]);
  }

  get patience() {
    return this.#patience;
  }

  set patience(value) {
    this.#patience = patienceOf(value);
  }

  hold(update) {
    const waiting = this.#action.wait;
    if (!this.#action.hold(update)) return false;
    if (!canRetry(waiting) && canRetry(this.#action.wait)) this.#stall();
    else this.#updatePending();
    return true;
  }

  noReceipt(id) {
    if (this.#action.noReceipt(id)) this.#stall();
  }

  // Shows that the try got no receipt in its wait time.
  #stall() {
    const action = beginUIObservation(this, 'action');
    const receipt = beginUIObservation(this, 'receipt');
    this.#updatePending();
    action?.('stalled');
    receipt?.('absent');
  }

  cancel(key) {
    const sent = this.#sent;
    if (!sent || !key || key !== this.#action.key || !this.#action.cancel()) return false;
    const observation = beginUIObservation(this, 'action');
    this.#sent = null;
    this.#settleOld(sent, false);
    if (this.#changes.get(sent.id) === sent) {
      // The sent edit stays Changed until a person saves it again.
      sent.state = 'changed';
      sent.canceled = true;
      const cell = this.#find(sent.row, sent.column);
      if (cell) this.#paint(cell);
    }
    this.#settle(sent.id);
    if (this.fill) this.#say(this.#action.outcomeParts);
    this.#updatePending(sent);
    observation?.('canceled');
    this.#flush();
    this.#sync();
    return true;
  }

  // Returns true if the receipt belongs to the pending request. Only a receipt with ok removes the marker.
  receipt(value) {
    const local = isLocalRefusal(value);
    const observation = beginUIObservation(this, local ? 'action' : 'receipt');
    if (!this.#action.receipt(value)) {
      if (!local) observation?.('ignored');
      return false;
    }
    const change = this.#sent;
    const ok = this.#action.state === 'done';
    const failed = this.#action.stopped ? t('action.stopped') : t('action.not_done');
    const message = this.#action.outcomeParts;
    const reference = this.#action.reference;
    const listed = Boolean(this.#action.fieldRefusals);
    const refusal = ok || !change ? null : this.#action.refusalOf(change.row, change.column);
    this.#sent = null;
    // The action can start again for the next change. The grid has one action for all its cells and no confirm step,
    // so a stop of one change does not hold the next one.
    this.#action.reopen('', true);
    this.#updatePending(change);
    if (!change) {
      observation?.(local ? 'blocked' : ok ? 'done' : 'refused');
      return true;
    }
    const cell = this.#find(change.row, change.column);
    // A newer change of the same cell stays. It goes in the next request.
    const latest = this.#changes.get(change.id) === change;
    if (ok) {
      this.#confirmed.set(change.id, change.value);
      this.#find(change.row, change.column)?.bound?.base(change.value);
      this.#sources.fill(change.id, change.value);
      if (latest) {
        this.#changes.delete(change.id);
        this.#marks.delete(change.id);
        this.#baseChanges.delete(change.id);
        this.#next.delete(change.id);
      }
      // The follow-up of the row reads the confirmed values, so its button can change from disabled.
      for (const each of cell?.row.cells ?? []) if (each.button) markFollowUp(each.button);
    } else if (latest) {
      change.state = 'error';
      change.reason = refusal;
    }
    this.#settleOld(change, ok);
    // A newer change with the value that is now confirmed needs no request.
    const newer = this.#changes.get(change.id);
    if (cell && newer && newer !== change && !this.#next.has(change.id) && newer.value === this.#base(cell)) {
      this.#changes.delete(change.id);
      this.#baseChanges.delete(change.id);
      this.#marks.delete(change.id);
    }
    this.#settle(change.id, ok ? change.value : undefined);
    if (cell) this.#paint(cell);
    const name = cell ? `${cell.row.label}, ${cell.column.label}.` : [t('grid.cell'), '.'];
    // If a newer change of this cell stays, its marker shows the current state.
    if (ok && this.#changes.has(change.id)) this.#say('');
    else this.#say([t('action.status', { state: ok ? t('action.done') : failed, message: name }), ...(message.length ? [' ', ...message] : [])], ok ? 'done' : 'error', reference);
    // A receipt with ok for an earlier value of the cell leaves the newer change open.
    observation?.(local ? 'blocked' : !ok ? 'refused' : this.#changes.has(change.id) ? 'stale' : 'done');
    this.#flush();
    this.#sync();
    // An open editor keeps the focus, because a move of the focus would end the edit.
    if (listed && latest && cell && !this.#editing) this.#focus(cell);
    return true;
  }

  // The contract format cannot compare a cell with its column, or a key with a different key. The application
  // gives the label and the type of each key that a person can edit. A fill with a different label or type for
  // such a key is refused, so a fill cannot show a different meaning for a key that a request sends.
  check(data) {
    if (!data.columns.length) return ['data.columns: at least one column is necessary'];
    const policy = this.#policy;
    // The bound arguments select a target that a person cannot see. The application names it.
    if (policy && data.label !== policy.title) return ['data.label: the label is not the title of the application'];
    const keys = new Set();
    for (const [index, { data: column }] of data.columns.entries()) {
      const at = `data.columns[${index}].data`;
      if (keys.has(column.key)) return [`${at}.key: two columns have the same key`];
      keys.add(column.key);
      const choices = column.choices;
      if (column.type === 'choice' && !choices?.length) return [`${at}.choices: a choice column needs its choices`];
      if (column.type !== 'choice' && choices !== undefined) return [`${at}.choices: only a choice column has choices`];
      if (choices && new Set(choices).size !== choices.length) return [`${at}.choices: two choices are the same`];
      const bound = policy && Object.hasOwn(policy.columns, column.key) ? policy.columns[column.key] : null;
      if (bound && column.label !== bound.label) return [`${at}.label: the label is not the label of the application`];
      if (bound && column.type !== bound.type) return [`${at}.type: the type is not the type of the application`];
      if (bound && !sameList(choices ?? [], bound.choices)) return [`${at}.choices: the choices are not the choices of the application`];
    }
    if (data.source) {
      // A grid with a source is read-only. The page check of the source gives the type of each column.
      if (policy) return ['data.source: a grid with a source is read-only, so it has no action binding'];
      const names = data.source.columns;
      if (names.length !== data.columns.length) return ['data.columns: the column count must equal the count of data.source.columns'];
      const index = data.columns.findIndex(({ data: column }, at) => column.key !== names[at]);
      if (index >= 0) return [`data.columns[${index}].data.key: must be the source column ${names[index]}`];
      return [];
    }
    if (data.follow_up && this.isConnected) {
      const errors = this.#followUpErrors(data, rowValues(data));
      if (errors.length) return errors;
    }
    const rows = new Set();
    for (const [index, { data: row }] of data.rows.entries()) {
      const at = `data.rows[${index}].data`;
      if (rows.has(row.key)) return [`${at}.key: two rows have the same key`];
      rows.add(row.key);
      if (policy && Object.hasOwn(policy.rows, row.key) && row.label !== policy.rows[row.key]) {
        return [`${at}.label: the label is not the label of the application`];
      }
      if (row.cells.length !== data.columns.length) return [`${at}.cells: the cell count must equal the column count`];
      for (const [position, cell] of row.cells.entries()) {
        const column = data.columns[position].data;
        if (cell.component !== `${column.type}-cell`) return [`${at}.cells[${position}].component: must be ${column.type}-cell`];
        if (column.type === 'choice' && cell.data.value !== undefined && !column.choices.includes(cell.data.value)) {
          return [`${at}.cells[${position}].data.value: the value is not one of the choices`];
        }
      }
    }
    return [];
  }

  state(data) {
    if (data.source) return 'loading';
    if (this.#sent) return 'pending';
    if ([...this.#changes.values()].some((change) => change.state === 'error')) return 'error';
    if (!data.rows.length) return 'empty';
    return this.#action.state === 'disabled' ? 'disabled' : 'default';
  }

  refuse(errors) {
    this.#editing = null;
    this.#source.close();
    this.#rowsHost = null;
    super.refuse(errors);
  }

  connectedCallback() {
    const data = this.fill?.data;
    if (data?.source) this.#source.open(data.source);
    else if (data?.follow_up && this.dataset.state !== 'refused') {
      // A grid gets its fill before it connects, so the binding above it is checked here.
      const errors = this.#followUpErrors(data, rowValues(data));
      if (errors.length) this.refuse(errors);
      else for (const button of this.shadowRoot.querySelectorAll('[part="follow-up"]')) markFollowUp(button);
    }
  }

  // Check the follow-up binding above the grid. columns gives the names of the row values.
  #followUpErrors(data, columns) {
    const { errors, slots } = checkFollowUp(this, data.follow_up, columns);
    this.#slots = slots;
    return errors;
  }

  disconnectedCallback() {
    this.#source.suspend();
  }

  rendered() {
    this.#flush();
    this.#source.open(this.fill?.data.source ?? null);
  }

  #sourceErrors(declared) {
    const errors = columnErrors(this.fill.data, declared);
    if (declared.key !== null) this.#keyColumn = declared.key;
    return errors.length || !this.fill.data.follow_up ? errors : this.#followUpErrors(this.fill.data, rowValues(this.fill.data, declared));
  }

  // The shown data and the name of the binding of each cell. Two bindings can have the same value and label.
  #signature(data) {
    return JSON.stringify([data, [...this[BOUND_VALUES]?.keys() ?? []].map((path) => [path, bindingAt(this, path).name])]);
  }

  render(data) {
    // New data keeps the focus on the same cell, and an open editor keeps its text.
    const active = this.shadowRoot.activeElement;
    const keep = active && this.#current && this.#scroll?.contains(active)
      ? { ...this.#current, draft: this.#editing ? this.#editing.input.value : undefined, edit: this.#editing && { start: this.#editing.start, old: this.#editing.old, type: editedType(this.#editing), time: this.#editing.time },
        onType: Boolean(this.#editing?.types?.contains(active)) } : null;
    const heldExit = this.#pending?.exits.contains(active) ? active.getAttribute('part') : null;
    this.#editing = null;
    const json = this.#signature(data);
    const fresh = json !== this.#seen;
    if (fresh) {
      this.#bound.clear();
      this.#confirmed.clear();
      this.#marks.clear();
      this.#baseChanges.clear();
      this.#forgetUpdates();
    }
    this.#choices.clear();
    this.#choicesHost = el('div', { class: 'choices' });
    this.#seen = json;
    this.#rowsHost = null;
    if (data.source) return this.#renderSource(data);
    this.#table(data);
    // A change stays if its cell is in the new data and a person can edit it. A change that waits for its
    // receipt also stays on a cell that is now read-only, so the receipt can show its result. A change that
    // is not done on such a cell stays until the application sends new data.
    for (const [id, change] of this.#changes) {
      const cell = this.#find(change.row, change.column);
      const waits = change === this.#sent || (change.state === 'error' && !fresh);
      if (!cell || !(waits || (cell.editable && cell.column.type === change.type))) this.#changes.delete(id);
    }
    // The state of the grid agrees with the changes that stay.
    this.dataset.state = this.state(data);
    for (const row of this.#rows) for (const cell of row.cells) {
      this.#sources.fill(cell.id, this.#base(cell));
      this.#paint(cell);
    }
    this.#status = el('p', { class: 'status', id: 'status', role: 'status', 'aria-live': 'polite', part: 'status' });
    this.#announcement = el('span', { class: 'field-announcement', role: 'status' });
    this.#reference = el('div', { class: 'reference-row' });
    const detail = el('p', { class: 'muted', role: 'status', part: 'pending' });
    const retry = el('button', { type: 'button', part: 'retry' }, t('action.retry'));
    const cancel = el('button', { type: 'button', part: 'cancel' }, t('action.cancel'));
    retry.addEventListener('click', () => {
      if (!this.fill || this.#pending?.retry !== retry) return;
      const request = this.#action.retry();
      if (request) this.#send(request);
    });
    cancel.addEventListener('click', () => {
      if (!this.fill || this.#pending?.cancel !== cancel) return;
      const key = this.#action.key;
      if (!key || cancel.hidden) return;
      const event = new CustomEvent('mu-action-cancel', { bubbles: true, composed: true, cancelable: true, detail: Object.freeze({ key }) });
      if (this.dispatchEvent(event)) this.cancel(key);
    });
    const exits = el('div', { class: 'pending-exits', part: 'exit' }, retry, cancel);
    this.#pending = { detail, retry, cancel, exits };
    this.#updatePending();
    if (this.#success) this.#say(this.#success.words, 'done', this.#success.reference);
    if (keep) queueMicrotask(() => this.#restore(keep));
    if (heldExit) queueMicrotask(() => {
      const button = this.#pending[heldExit];
      if (button.isConnected && !button.hidden) button.focus();
    });
    return [el('div', { class: 'grid', role: 'group', 'aria-label': data.label, part: 'data-grid' },
      el('p', { class: 'title', part: 'title' }, data.label), this.#scroll,
      data.rows.length ? null : el('p', { part: 'empty' }, t('table.none')),
      this.#choicesHost, this.#status, this.#reference, detail, exits, this.#announcement,
      el('p', { class: 'muted', part: 'authorship' }, authorLine(this.fill.slots.authorship)))];
  }

  // Make the columns, the rows, the cells and the table of data. #paint gives each cell its text.
  #table(data) {
    const policy = this.#policy;
    const bound = policy !== null;
    // A person can edit a cell only if the application binds its row key and its column key.
    this.#columns = data.columns.map(({ data: column }) => ({ key: column.key, label: column.label, type: column.type,
      locked: column.read_only === true || !bound || !Object.hasOwn(policy.columns, column.key), choices: column.choices ?? [] }));
    // A follow-up is the last column. Its cell has a button, and Enter or Space on the cell presses it.
    const followUp = data.follow_up;
    const component = followUp ? refText(data.label) : '';
    if (followUp) this.#columns.push({ key: FOLLOW_UP, label: followUp.label, type: 'follow-up', locked: true, choices: [], followUp: true });
    const body = el('tbody');
    this.#rows = data.rows.map(({ data: item }, at) => {
      const row = { key: item.key, label: item.label, cells: [] };
      const line = el('tr', {}, el('th', { scope: 'row' }, item.label));
      for (const [index, column] of this.#columns.entries()) {
        if (column.followUp) {
          // A source row gives its values. A fill row gives the values that the grid confirmed: the value of the
          // fill, or the value of an edit that a receipt accepted. A change with no receipt does not count.
          const values = item.values ?? (() => Object.fromEntries(row.cells.filter((each) => !each.column.followUp)
            .map((each) => [each.column.key, this.#confirmed.has(each.id) ? this.#confirmed.get(each.id) : each.given])));
          const button = followUpButton(this, followUp, () => this.#slots, values, { component, row: refText(item.key) }, item.label);
          button.tabIndex = -1;
          const td = el('td', { class: 'follow-up', part: 'follow-up-cell', tabindex: '-1', 'aria-readonly': 'true' }, button);
          row.cells.push({ id: null, row, column, td, editable: false, value: '', button });
          line.append(td);
          continue;
        }
        const source = item.cells[index].data;
        const editable = bound && Object.hasOwn(policy.rows, row.key) && !column.locked && source.read_only !== true;
        const td = el('td', { class: column.type, part: 'cell', tabindex: '-1', 'aria-readonly': editable ? 'false' : 'true' });
        const cell = { id: JSON.stringify([row.key, column.key]), row, column, td, editable, value: source.value ?? '', given: source.value };
        cell.path = `data.rows[${at}].data.cells[${index}].data.value`;
        const found = bindingAt(this, cell.path);
        cell.bound = this.#bound.get(cell.id) ?? (found && new BoundCellView(found, item.cells[index].component));
        if (cell.bound) this.#bound.set(cell.id, cell.bound);
        row.cells.push(cell);
        line.append(td);
      }
      body.append(line);
      return row;
    });
    const start = (this.#current && this.#find(this.#current.row, this.#current.column)) ?? this.#rows[0]?.cells[0];
    if (start) {
      start.td.setAttribute('tabindex', '0');
      this.#current = { row: start.row.key, column: start.column.key };
    } else {
      this.#current = null;
    }
    const table = el('table', { role: 'grid', 'aria-label': data.label, 'aria-readonly': bound ? 'false' : 'true' },
      el('thead', {}, el('tr', {}, el('td'), ...this.#columns.map((column) => el('th', { scope: 'col', class: column.type }, column.label)))), body);
    table.addEventListener('keydown', (event) => this.#key(event));
    table.addEventListener('focusin', (event) => this.#focused(event));
    table.addEventListener('focusout', (event) => {
      // The focus left the editor, for example with Tab or a click. A valid value is saved.
      const { input, types } = this.#editing ?? {};
      const inside = (node) => Boolean(node) && (node === input || Boolean(types?.contains(node)));
      if (input && inside(event.target) && !inside(event.relatedTarget)) this.#commit(false);
    });
    table.addEventListener('mousedown', (event) => {
      const cell = this.#cellOf(event.target);
      this.#armed = Boolean(cell) && this.shadowRoot.activeElement === cell.td;
      // A press on a follow-up button puts the focus on its cell, not on the button. The click still presses the
      // button, and the arrow keys then move in the grid from that cell.
      if (cell?.button && cell.button.contains(event.target)) {
        event.preventDefault();
        cell.td.focus();
      }
    });
    // The first click moves the focus to a cell. A click on the cell that has the focus opens its editor.
    table.addEventListener('click', (event) => {
      const cell = this.#cellOf(event.target);
      if (cell && this.#armed && !this.#editing) this.#open(cell);
      this.#armed = false;
    });
    this.#scroll = el('div', { class: 'scroll', part: 'scroll' }, table);
  }

  // The rows of a bound source. The grid is read-only, so it has no pending part and no action.
  #renderSource(data) {
    this.#choicesHost = null;
    this.#pending = null;
    this.#announcement = null;
    this.#scroll = null;
    this.#rows = [];
    this.#columns = [];
    this.#current = null;
    this.#rowsHost = el('div', { class: 'source-rows', part: 'source-rows' });
    this.#empty = el('p', { part: 'empty' }, t('table.none_filter'));
    this.#empty.hidden = true;
    this.#status = el('p', { class: 'status', id: 'status', role: 'status', 'aria-live': 'polite', part: 'status' });
    this.#reference = el('div', { class: 'reference-row' });
    return [this.#source.bar, el('div', { class: 'grid', role: 'group', 'aria-label': data.label, part: 'data-grid' },
      el('p', { class: 'title', part: 'title' }, data.label), this.#rowsHost, this.#empty, this.#source.status,
      this.#status, this.#reference, el('p', { class: 'muted', part: 'authorship' }, authorLine(this.fill.slots.authorship)))];
  }

  #waitSource() {
    if (!this.#rowsHost) return;
    this.#rowsHost.replaceChildren();
    this.#empty.hidden = true;
    this.#scroll = null;
    this.#rows = [];
    this.#current = null;
    this.dataset.state = 'loading';
  }

  // Each row of the view is a row of read-only cells. A view change keeps the focus on the same cell.
  #showSource(result) {
    if (!this.#rowsHost || !this.fill) return;
    const data = this.fill.data;
    const active = this.shadowRoot.activeElement;
    const keep = active && this.#current && this.#cellOf(active) ? { ...this.#current } : null;
    const rows = result.rows.map((row, index) => ({ data: { key: String(result.keys[index]), label: String(this.#source.text(this.#keyColumn, result.keys[index])),
      values: { ...Object.fromEntries(data.source.columns.map((name) => [name, row[name]])), [this.#keyColumn]: result.keys[index] },
      cells: data.columns.map(({ data: column }) => ({ component: `${column.type}-cell`,
        data: row[column.key] === null ? {} : { value: row[column.key] } })) } }));
    this.#table({ ...data, rows });
    for (const row of this.#rows) for (const cell of row.cells) {
      this.#sources.fill(cell.id, this.#base(cell));
      this.#paint(cell);
    }
    const body = this.#scroll.querySelector('tbody');
    const lines = [...body.rows];
    const canExpand = this.#source.canExpand;
    if (canExpand) this.#scroll.querySelector('thead td').after(el('th', { scope: 'col' }, t('table.row_details')));
    const rendered = sourceViewRows(this.#source, result, {
      columns: data.columns.map(({ data: { key, label } }) => ({ name: key, label })),
      width: this.#columns.length + 1 + Number(canExpand),
      row: (_values, _key, index) => lines[index],
      expandCell: canExpand ? (line, cell) => line.cells[0].after(cell) : null,
    });
    body.replaceChildren(...rendered.lines);
    this.#rowsHost.replaceChildren(this.#scroll);
    rendered.restore();
    this.#empty.hidden = result.page.total > 0 || Boolean(result.groups?.length);
    this.dataset.state = this.#empty.hidden ? 'default' : 'empty';
    if (!keep) return;
    const cell = this.#find(keep.row, keep.column) ?? this.#rows[0]?.cells[0];
    if (cell) this.#focus(cell);
  }

  #restore(keep) {
    const cell = this.#find(keep.row, keep.column);
    if (!cell || !cell.td.isConnected) return;
    if (keep.draft !== undefined && cell.editable) {
      this.#open(cell, keep.draft, keep.edit);
      if (keep.onType) this.#focusType();
    }
    else cell.td.focus();
  }

  #find(rowKey, columnKey) {
    const column = this.#columns.findIndex((item) => item.key === columnKey);
    return column < 0 ? undefined : this.#rows.find((row) => row.key === rowKey)?.cells[column];
  }

  #cellOf(target) {
    const td = target instanceof Element ? target.closest('td') : null;
    if (!td) return undefined;
    for (const row of this.#rows) {
      const cell = row.cells.find((item) => item.td === td);
      if (cell) return cell;
    }
    return undefined;
  }

  // The value that the application confirmed for the cell, then the value that the cell shows.
  #base(cell) {
    return this.#confirmed.has(cell.id) ? this.#confirmed.get(cell.id) : cell.value;
  }

  #shown(cell) {
    const change = this.#changes.get(cell.id);
    return change ? change.value : this.#base(cell);
  }

  // A page can mark an existing editable cell, but cannot set a person's edit or a receipt state.
  mark(address, state, newValue) {
    pageFieldState(state);
    const cell = this.fill && this.#find(address?.row, address?.column);
    if (!cell?.editable) throw new TypeError('mark: the address must name an editable cell');
    const before = cell.td.getAttribute('aria-description');
    if (state === 'base-changed') {
      const change = this.#changes.get(cell.id);
      const draft = this.#editing?.cell === cell && this.#editing.input.value !== String(this.#shown(cell));
      if (!(change || draft) || !['string', 'number'].includes(typeof newValue) || parse(cell.column, String(newValue)).value !== newValue) {
        throw new TypeError('mark: base-changed needs a draft and a valid base value');
      }
      this.#baseChanges.set(cell.id, newValue);
    } else if (newValue !== undefined) {
      throw new TypeError('mark: only base-changed takes a new value');
    } else if (state === 'base') {
      this.#marks.delete(cell.id);
      this.#baseChanges.delete(cell.id);
    } else {
      this.#marks.set(cell.id, state);
    }
    const observation = state === 'base-changed' ? beginUIObservation(this, 'interaction') : undefined;
    this.#paint(cell);
    observation?.(state);
    const after = cell.td.getAttribute('aria-description');
    if (after !== before) setText(this.#announcement, `${cell.row.label}, ${cell.column.label}. `, after ?? t('field.state_base'));
  }

  // New values of the page for the shown cells, as { row: { column: { value, revision } } }, with the edits of the person kept
  // (src/components/data-grid.md, "Updates"). Returns the errors.
  update(values, sequence) {
    return this.#order.run(this, sequence, () => this.#readUpdate(values), (entries) => this.#apply(entries));
  }

  #apply(entries) {
    let waits = false;
    const changed = [];
    for (const entry of entries) {
      if (this.#sent?.id === entry.id) {
        this.#held.set(entry.id, entry);
        waits = true;
      } else if (this.#rebase(entry)) changed.push(entry);
    }
    this.#announceNext(changed);
    this.#flush();
    this.#sync();
    return waits;
  }

  // New bound values are an update of the cells that show them. The edits of the person stay.
  [REBIND](context) {
    const next = rebindValues(this, context);
    this.#seen = this.#signature(shownData(this));
    this.#apply(this.#rows.flatMap((row) => row.cells.flatMap((cell) => {
      const binding = next.get(cell.path);
      if (!cell.bound || cell.bound.binding === binding) return [];
      cell.bound.rebind(binding);
      const { value } = cell.bound;
      return [{ id: cell.id, row: row.key, column: cell.column.key, value, token: value === this.#base(cell) ? this.#revision(cell) : {} }];
    })));
  }

  #readUpdate(values) {
    if (!this.fill) return { errors: ['the grid has no fill'] };
    if (this.fill.data.source) return { errors: ['a grid with a source takes no update'] };
    const rows = updateEntries(values);
    if (!rows) return { errors: ['the values must be an object'] };
    const errors = [];
    const entries = [];
    for (const [row, cells] of rows) {
      const columns = updateEntries(cells);
      if (!columns) errors.push(`${row}: must map column keys to values`);
      for (const [column, entry] of columns ?? []) {
        const cell = this.#find(row, column);
        const error = cell ? updateError(entry, cell.editable)
          || (['string', 'number'].includes(typeof entry.value) && parse(cell.column, String(entry.value)).value === entry.value ? ''
            : 'the value does not agree with the type of the column') : 'the grid has no cell with these keys';
        if (error) errors.push(`${row}.${column}: ${error}`);
        else entries.push({ id: cell.id, row, column, value: entry.value, source: entry.source, token: Object.hasOwn(entry, 'revision') ? { [column]: entry.revision } : {} });
      }
    }
    return { errors, entries };
  }

  // Tells each cell that got the two choices.
  #announceNext(entries) {
    const open = entries.filter(({ id }) => this.#next.has(id)).map(({ row, column }) => this.#find(row, column));
    if (open.length) setText(this.#announcement, ...open.flatMap((cell) => [`${cell.row.label}, ${cell.column.label}. `, cell.td.getAttribute('aria-description') ?? '', ' ']));
  }

  // The update that waited for the receipt of the cell. confirmed is the value that the receipt confirmed, or undefined.
  #settle(id, confirmed) {
    const entry = this.#held.get(id);
    this.#held.delete(id);
    if (!entry || !this.#find(entry.row, entry.column)) return;
    const observation = beginUIObservation(this, 'update');
    this.#rebase(entry);
    // The kit cannot know if this value is older than the value that the receipt confirmed.
    if (confirmed !== undefined && confirmed !== entry.value) {
      this.#marks.set(id, 'stale');
      this.#paint(this.#find(entry.row, entry.column));
    }
    this.#announceNext([entry]);
    observation?.('applied');
  }

  // Gives one cell its new value and token, and shows it. Returns true if the person sees a change.
  #rebase({ id, row, column, value, token, source }) {
    this.#sources.set(id, value, source);
    const cell = this.#find(row, column);
    const change = this.#changes.get(id);
    const editing = this.#editing?.cell === cell ? this.#editing : null;
    const draft = editing ? parse(cell.column, editing.input.value) : null;
    const typing = Boolean(draft) && (draft.reason !== undefined || draft.value !== this.#shown(cell));
    const same = value === this.#base(cell);
    this.#tokens.set(id, token);
    this.#marks.delete(id);
    this.#baseChanges.delete(id);
    let seen = true;
    if ((!change && !typing) || (typing ? !change && draft.value === value : change.value === value)) {
      // There is no edit, or the edit is equal to the new value.
      seen = Boolean(change) || !same;
      this.#changes.delete(id);
      this.#setBase(cell, value);
      if (editing) {
        editing.start = token;
        editing.old = value;
        if (!typing && !same) this.#fillEditor(editing.input, value);
      }
    } else if (same) {
      if (change) change.start = token;
      if (editing) editing.start = token;
      this.#setOld(id, value);
      seen = this.#next.delete(id);
    } else {
      seen = this.#next.get(id) !== value;
      this.#next.set(id, value);
    }
    this.#paint(cell);
    return seen;
  }

  // The editor keeps its focus, and a text that was selected to its end stays selected to its end. A caret stays a caret.
  #fillEditor(input, value) {
    const { selectionStart: start, selectionEnd: end } = input;
    const last = end > start && end === input.value.length;
    input.value = String(value);
    input.setSelectionRange(Math.min(start, input.value.length), last ? input.value.length : Math.min(end, input.value.length));
  }

  #setBase(cell, value) {
    this.#confirmed.set(cell.id, value);
    cell.bound?.base(value);
    this.#next.delete(cell.id);
    for (const each of cell.row.cells) if (each.button) markFollowUp(each.button);
  }

  // With no edit, a cell shows its new base value.
  #dropDraft(cell) {
    if (this.#changes.has(cell.id)) return;
    this.#baseChanges.delete(cell.id);
    if (this.#next.has(cell.id)) this.#setBase(cell, this.#next.get(cell.id));
  }

  // The choice of the person after the base value of a draft changed. A change that stays goes out now.
  #choose(row, column, keep) {
    if (this.#editing) this.#commit(false);
    const cell = this.#find(row, column);
    if (!cell || !this.#next.has(cell.id) || this.#sent?.id === cell.id) return;
    const change = this.#changes.get(cell.id);
    this.#setBase(cell, this.#next.get(cell.id));
    if (keep && change) Object.assign(change, { start: this.#revision(cell), old: this.#base(cell), state: 'changed', canceled: false });
    else this.#changes.delete(cell.id);
    this.#say('');
    this.#focus(cell);
    this.#paint(cell);
    this.#flush();
    this.#sync();
  }

  // The choices show below the table, because a cell holds one Tab stop.
  #showChoices(cell, text) {
    const shown = this.#choices.get(cell.id);
    if (text === null) {
      shown?.node.remove();
      this.#choices.delete(cell.id);
      return;
    }
    const { row: { key: row, label: rowLabel }, column: { key: column, label } } = cell;
    const choices = shown ?? new BaseChoices(() => this.#choose(row, column, true), () => this.#choose(row, column, false));
    if (!shown) {
      this.#choices.set(cell.id, choices);
      this.#choicesHost.append(choices.node);
    }
    choices.show(`${rowLabel}, ${label}`, text, [`${rowLabel}, ${label}: `, t('field.state_now', { value: text })]);
  }

  // The shown text of a cell. A source column can have a format of the page. The editor and each event have the raw value.
  #text(cell) {
    const { key, type } = cell.column;
    return valueText(this.#shown(cell), (this.#rowsHost && this.#source.column(key)) || { type });
  }

  // Each value and each marker goes into a text node.
  #paint(cell) {
    if (cell.column.followUp) return;
    const change = this.#changes.get(cell.id);
    const input = this.#editing?.cell === cell ? this.#editing.input : null;
    const draft = input ? parse(cell.column, input.value) : null;
    if (input && this.#editing.types) this.#showType(draft);
    cell.td.dataset.state = change ? change.state : 'default';
    const saved = change?.state === 'error' ? 'refused'
      : change === this.#sent && canRetry(this.#action.wait) ? 'stalled' : change?.state ?? 'base';
    const local = draft?.reason ? 'invalid' : draft && draft.value !== this.#shown(cell) ? 'changed' : saved;
    const state = fieldState(local, this.#marks.get(cell.id));
    const observation = beginFieldObservation(this, cell.td.dataset.fieldState, state);
    const key = state === 'changed' ? 'grid.changed' : fieldStateKey[state];
    const marker = key ? t(key) : '';
    const next = this.#next.has(cell.id);
    const changed = next ? this.#next.get(cell.id) : this.#baseChanges.get(cell.id);
    const baseText = changed === '' ? t('common.no_value') : valueText(changed, { type: cell.column.type });
    const base = changed === undefined ? [] : [t('field.state_base_changed'), ' ', t('field.state_now', { value: baseText })];
    if (this.#choicesHost) this.#showChoices(cell, next && this.#sent?.id !== cell.id ? baseText : null);
    const reason = state === 'stalled' ? kitMessage(this.#action.message) : state === 'invalid' ? draft.reason : state === 'refused' ? change.reason : '';
    const choose = !input && state === 'changed' && change && this.#untyped(change) ? t('form.choose_type') : '';
    const source = this.#sources.of(cell.id, draft ? draft.value : this.#shown(cell));
    cell.bound?.paint(draft ? draft.value : this.#shown(cell));
    this.#describe(cell, state, [cell.bound?.text, source, marker, reason, choose, ...base]);
    cell.bound?.node.classList.add('marker');
    const markers = [cell.bound?.node, source ? el('span', { class: 'marker source', part: 'source' }, source) : null,
      marker ? el('span', { class: 'marker', part: 'changed' }, ...[marker, choose && '. ', choose].filter(Boolean)) : null,
      base.length ? el('span', { class: 'marker', part: 'base-changed' }, ...base) : null].filter(Boolean);
    if (input) {
      // Preserve the focused editor when a page mark or wait changes.
      for (const old of cell.td.querySelectorAll('.marker')) old.remove();
      cell.td.append(...markers);
      input.toggleAttribute('aria-invalid', state === 'invalid');
      if (state === 'invalid') input.setAttribute('aria-invalid', 'true');
    } else cell.td.replaceChildren(el('span', { part: 'value' }, this.#text(cell)), ...markers);
    observation?.(state);
  }

  // The group shows while the draft needs a type. The old value removes the type.
  #showType(draft) {
    const { types, input } = this.#editing;
    const open = draft.reason === undefined && this.#needsType(this.#editing, draft.value);
    if (!open && draft.reason === undefined) for (const radio of types.querySelectorAll('input')) radio.checked = false;
    if (types.hidden !== open) return;
    if (!open && types.contains(this.shadowRoot.activeElement)) input.focus();
    types.hidden = !open;
  }

  #describe(cell, state, texts) {
    cell.td.dataset.fieldState = state;
    const description = texts.filter((text) => text && text !== ' ').join(' ');
    if (description) cell.td.setAttribute('aria-description', description);
    else cell.td.removeAttribute('aria-description');
    const input = this.#editing?.cell === cell ? this.#editing.input : null;
    if (input && description) input.setAttribute('aria-description', description);
    else input?.removeAttribute('aria-description');
  }

  // words is a text or a list of texts.
  #say(words, state = '', reference = '') {
    this.#success = state === 'done' ? { words, reference } : null;
    this.#status.className = 'status ' + state;
    setText(this.#status, ...[words].flat());
    showReference(this.#reference, reference);
  }

  #sync() {
    if (this.fill) this.dataset.state = this.state(this.fill.data);
  }

  #updatePending(change = this.#sent) {
    const { key, wait, outcomeParts: message } = this.#action;
    this.#timer.watch(wait, this.#patience, () => this.hold({ key, wait: 'stalled' }));
    if (wait) this.dataset.wait = wait;
    else delete this.dataset.wait;
    if (!this.fill || !this.#pending) return;
    const { detail, retry, cancel, exits } = this.#pending;
    const active = this.shadowRoot.activeElement;
    const cell = change && this.#find(change.row, change.column);
    if (cell && this.#changes.get(cell.id) === change) this.#paint(cell);
    const name = cell ? `${cell.row.label}, ${cell.column.label}` : this.fill.data.label;
    const state = t('action.pending');
    const words = wait ? (message.length ? t('action.status', { state, message }) : state) : '';
    if (!showsText(detail, words)) setText(detail, words);
    detail.hidden = !wait;
    retry.hidden = !canRetry(wait);
    cancel.hidden = wait !== 'stalled' && wait !== 'queued';
    exits.hidden = retry.hidden && cancel.hidden;
    retry.setAttribute('aria-label', t('action.retry_name', { name }));
    cancel.setAttribute('aria-label', t('action.cancel_name', { name }));
    if ((active === retry || active === cancel) && active.hidden) {
      if (!cancel.hidden) cancel.focus();
      else if (cell) this.#focus(cell);
      else if (this.#current) this.#find(this.#current.row, this.#current.column)?.td.focus();
    }
  }

  // One cell has the Tab stop. The arrow keys, Home and End move it.
  #focus(cell) {
    const old = this.#current && this.#find(this.#current.row, this.#current.column);
    if (old) old.td.setAttribute('tabindex', '-1');
    cell.td.setAttribute('tabindex', '0');
    this.#current = { row: cell.row.key, column: cell.column.key };
    cell.td.focus();
    this.#reveal(cell.td);
  }

  // The fixed headers can cover a cell after the browser scrolls to it. Move the cell out from below them.
  #reveal(td) {
    const area = this.#scroll;
    const corner = area.querySelector('thead td').getBoundingClientRect();
    const box = td.getBoundingClientRect();
    if (box.left < corner.right) area.scrollLeft -= corner.right - box.left;
    if (box.top < corner.bottom) area.scrollTop -= corner.bottom - box.top;
  }

  #focused(event) {
    const cell = this.#cellOf(event.target);
    if (!cell || event.target !== cell.td) return;
    const old = this.#current && this.#find(this.#current.row, this.#current.column);
    if (old && old !== cell) old.td.setAttribute('tabindex', '-1');
    cell.td.setAttribute('tabindex', '0');
    this.#current = { row: cell.row.key, column: cell.column.key };
  }

  #key(event) {
    if (this.#editing && event.target === this.#editing.input) {
      this.#editorKey(event);
      return;
    }
    // The browser moves and selects in the edit type group. Enter and Escape do as they do in the input.
    if (this.#editing?.types?.contains(event.target)) {
      if (event.key === 'Enter' || event.key === 'Escape') this.#editorKey(event);
      return;
    }
    const cell = this.#cellOf(event.target);
    if (!cell || event.target !== cell.td) return;
    const row = this.#rows.indexOf(cell.row);
    const column = this.#columns.indexOf(cell.column);
    const last = [this.#rows.length - 1, this.#columns.length - 1];
    let next = null;
    const key = readingKey(event, cell.td);
    if (Object.hasOwn(MOVES, key)) next = [row + MOVES[key][0], column + MOVES[key][1]];
    else if (event.key === 'Home') next = [event.ctrlKey ? 0 : row, 0];
    else if (event.key === 'End') next = [event.ctrlKey ? last[0] : row, last[1]];
    if (next) {
      event.preventDefault();
      const target = this.#rows[Math.min(Math.max(next[0], 0), last[0])].cells[Math.min(Math.max(next[1], 0), last[1])];
      if (target !== cell) this.#focus(target);
      return;
    }
    // Enter or Space on a follow-up cell presses its button, for a key of the person only.
    if (cell.column.followUp) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        pressFollowUp(cell.button, event);
      }
      return;
    }
    // Enter opens the editor with the value. A typed character opens the editor with that character.
    const typed = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (event.key !== 'Enter' && !typed) return;
    event.preventDefault();
    this.#open(cell, typed ? event.key : undefined);
  }

  #editorKey(event) {
    const { cell, input } = this.#editing;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.#commit(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      const observation = beginUIObservation(this, 'interaction');
      this.#editing = null;
      this.#dropDraft(cell);
      this.#paint(cell);
      this.#say('');
      cell.td.focus();
      observation?.('canceled');
    } else if (cell.column.type === 'choice' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      // The arrow keys give the next or the previous choice.
      event.preventDefault();
      const choices = cell.column.choices;
      // The text of the editor gives the same choice here as it gives at the save.
      const index = choices.indexOf(parse(cell.column, input.value).value);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      input.value = choices[index < 0 ? (step > 0 ? 0 : choices.length - 1) : (index + step + choices.length) % choices.length];
      this.#edited();
      this.#paint(cell);
    }
  }

  // The token of an edit is the token that the cell had when the person opened the editor. A render gives the start of
  // an editor that stays open.
  #open(cell, text, edit = this.#startOf(cell)) {
    if (this.#editing || cell.column.followUp) return;
    if (!cell.editable) {
      const observation = beginUIObservation(this, 'interaction');
      this.#say(t('grid.read_only'));
      observation?.('blocked');
      return;
    }
    const input = el('input', { type: 'text', class: 'editor', part: 'editor', autocomplete: 'off',
      'aria-label': `${cell.row.label}, ${cell.column.label}`, 'aria-describedby': 'status' });
    input.maxLength = MAX_INPUT;
    input.value = text ?? String(this.#shown(cell));
    const types = this.#policy?.typed.includes(cell.column.key) ? this.#typeGroup() : null;
    this.#editing = { cell, input, types, ...edit };
    cell.td.replaceChildren(...[input, types].filter(Boolean));
    const chosen = types?.querySelector(`input[value="${edit.type}"]`);
    if (chosen) chosen.checked = true;
    input.addEventListener('input', () => {
      this.#edited();
      this.#paint(cell);
    });
    this.#paint(cell);
    this.#say(cell.column.type === 'choice' ? t('grid.choices', { choices: between(cell.column.choices, t('common.separator')) }) : '');
    input.focus();
    if (text === undefined) input.select();
  }

  // The start of an edit: the token and the value that the person sees now, with the type and the time of an edit that stays.
  #startOf(cell) {
    const change = this.#changes.get(cell.id);
    if (change && change !== this.#sent) return { start: change.start, old: change.old, type: change.edit, time: change.time };
    return { start: change?.start ?? this.#revision(cell), old: change ? change.value : this.#base(cell), type: change?.edit ?? null, time: change?.time ?? null };
  }

  #edited() {
    if (this.#editing) this.#editing.time = new Date().toISOString();
  }

  #typeGroup() {
    const group = editTypeGroup('edit-type', () => {
      this.#edited();
      this.#say('');
    });
    group.setAttribute('aria-describedby', 'status');
    // A press between the radios keeps the focus in the editor.
    group.addEventListener('mousedown', (event) => { if (event.target.localName !== 'input') event.preventDefault(); });
    return group;
  }

  #focusType() {
    const { types } = this.#editing;
    (types.querySelector('input:checked') ?? types.querySelector('input')).focus();
  }

  // True if a save of this value is an edit that needs a type.
  #needsType({ cell, old }, value) {
    if (!this.#policy?.typed.includes(cell.column.key)) return false;
    if (this.#next.has(cell.id)) return value !== this.#next.get(cell.id);
    const sent = this.#sent?.id === cell.id ? this.#sent : null;
    if (sent) return !(this.#changes.get(cell.id) === sent && value === sent.value);
    return value !== old && value !== this.#base(cell);
  }

  // The edits and the open editor of a cell start from this value.
  #setOld(id, value) {
    const change = this.#changes.get(id);
    if (change && change !== this.#sent) change.old = value;
    if (this.#editing?.cell.id === id) this.#editing.old = value;
  }

  // A newer edit of the cell started from the value of a request. The receipt tells which value the cell has.
  #settleOld(sent, ok) {
    const cell = this.#find(sent.row, sent.column);
    const change = this.#changes.get(sent.id);
    // A refused or canceled request stays in the list of changes, and an open editor of the cell is the newer edit.
    const edit = change && change !== sent ? change : (this.#editing && this.#editing.cell === cell ? this.#editing : null);
    if (!cell || !edit) return;
    if (ok) this.#setOld(sent.id, sent.value);
    else if (edit.old === sent.value && edit.value !== this.#base(cell)) this.#setOld(sent.id, this.#base(cell));
  }

  // Saves the value of the editor. With stay, a value that is not valid keeps the editor open and shows the
  // reason. Without stay, the focus left the editor: a value that is not valid is not saved.
  #commit(stay) {
    const editing = this.#editing;
    const { cell, input } = editing;
    const observation = beginUIObservation(this, 'validation');
    const result = parse(cell.column, input.value);
    const untyped = result.reason === undefined && this.#needsType(editing, result.value) && !editedType(editing);
    observation?.(result.reason === undefined && !untyped ? 'valid' : 'invalid');
    if (untyped && stay) {
      this.#paint(cell);
      this.#say(t('form.choose_type'), 'error');
      this.#focusType();
      return;
    }
    if (result.reason !== undefined && stay) {
      this.#paint(cell);
      this.#say(result.reason, 'error');
      return;
    }
    this.#editing = null;
    if (result.reason !== undefined) {
      this.#dropDraft(cell);
      this.#paint(cell);
      this.#say(t('grid.not_saved', { reason: result.reason }), 'error');
      return;
    }
    this.#say('');
    this.#save(editing, result.value);
    this.#paint(cell);
    if (untyped) this.#say([`${cell.row.label}, ${cell.column.label}. `, t('form.choose_type')]);
    if (stay) cell.td.focus();
    this.#flush();
    this.#sync();
  }

  // The newest token of the page for the cell, as the map of a request.
  #revision({ id, row: { key: row }, column: { key: column } }) {
    if (this.#tokens.has(id)) return this.#tokens.get(id);
    const token = this.#policy?.revisions[row]?.[column];
    return token === undefined ? {} : { [column]: token };
  }

  #save(editing, value) {
    const { cell, start, old, time } = editing;
    const type = this.#needsType(editing, value) ? editedType(editing) : null;
    const change = this.#changes.get(cell.id);
    const base = this.#base(cell);
    const next = this.#next.get(cell.id);
    // After an update, the new value ends the edit, and the old value of a saved change waits for the choice of the person.
    if (next !== undefined && (value === next || (!change && value === base))) {
      this.#changes.delete(cell.id);
      this.#dropDraft(cell);
      return;
    }
    // A save of the same value sends the change again after a rejection or a cancel.
    if (value === (change ? change.value : base) && change?.state !== 'error' && !change?.canceled && (type === null || change?.edit === type)) return;
    // A change back to the confirmed value needs no request. But while a request of this cell is pending,
    // its receipt can confirm a different value. Then the change stays until that receipt comes back.
    if ((value === base || (this.#policy?.typed.includes(cell.column.key) && value === old)) && next === undefined && this.#sent?.id !== cell.id) {
      this.#changes.delete(cell.id);
      this.#baseChanges.delete(cell.id);
      return;
    }
    this.#changes.set(cell.id, { id: cell.id, row: cell.row.key, column: cell.column.key, type: cell.column.type, value, start, old, edit: type, time, state: 'changed' });
  }

  #untyped(change) {
    return Boolean(this.#policy?.typed.includes(change.column)) && !change.edit;
  }

  // Sends the oldest change that has no request. One request is pending at a time.
  #flush() {
    if (!this.fill || this.#sent || this.#action.state !== 'default') return;
    // A view that is not current can hold the tool (docs/contracts/freshness.md). The changes stay, and no request goes out.
    const held = this.#action.tool ? heldReason(this, this.#action.tool) : null;
    if (held !== null) {
      const waiting = [...this.#changes.values()].filter((change) => change.state === 'changed' && !change.canceled && !this.#next.has(change.id) && !this.#untyped(change));
      if (waiting.length) this.#say(t('freshness.not_permitted', { reason: held }));
      // Each change gives one record, also when the view stays not current for a long time.
      for (const change of waiting) {
        if (change.blocked) continue;
        change.blocked = true;
        beginUIObservation(this, 'action')?.('blocked');
      }
      return;
    }
    for (const change of this.#changes.values()) {
      // A change below a new base value waits for the choice of the person.
      // A change of a typed column with no type waits for the type.
      if (change.state !== 'changed' || change.canceled || this.#next.has(change.id) || this.#untyped(change)) continue;
      const { row, column, value, start } = change;
      const typed = this.#policy.typed.includes(column);
      const edits = !this.#policy.typed.length ? undefined : !typed ? [] : [{ field: column, row, type: change.edit, old_value: change.old,
        time: change.time ?? new Date().toISOString(), ...(Object.hasOwn(start, column) ? { base_revision: start[column] } : {}), ...this.#bound.get(change.id)?.edit(change.old) }];
      const request = this.#action.start({ row, column, value }, false, edits, 'grid', typed ? {} : start);
      if (!request) return;
      change.state = 'pending';
      this.#sent = change;
      const cell = this.#find(change.row, change.column);
      if (cell) this.#paint(cell);
      this.#send(request);
      return;
    }
  }

  // A holder above changed its freshness state. A change that waited can go out now. A session change also
  // removes the state of a holder, but the reset of the person then drops the change, so nothing goes out.
  [FRESHNESS_CHANGED]() {
    if (sessionClearing()) return;
    this.#flush();
  }

  #send(request) {
    this.#sync();
    this.#updatePending();
    sendAction(this, new CustomEvent('mu-action', { bubbles: true, composed: true, detail: request }));
  }
}
