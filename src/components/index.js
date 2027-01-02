// The catalog components: card, action button, editable form, form card, card grid, citation and excerpt.
import { MuElement } from '../primitives/base.js';
import { beginFieldObservation, beginUIObservation } from '../observation.js';
import { isLocalRefusal } from '../field-refusals.js';
import { COMPACT, DRAFT, FieldElement, REBASE } from '../primitives/fields.js';
import { APPROVAL_MARK_CSS, approvalMark, badgeLabel } from '../primitives/badge.js';
import { ReadMoreElement, READ_MORE_CSS } from '../primitives/read-more.js';
import { define as definePrimitives, FIELDS } from '../primitives/index.js';
import { ActionState, BINDING_KEYS, bindingErrors, canRetry, copyActionValue, isActionValue, isEditType } from '../actions/action.js';
import { APPROVAL_CONTROL, BLOCK_ACTION, PATIENCE, patienceOf, ReceiptTimer } from './pending.js';
import { fieldState, fieldStateKey, localFieldState, pageFieldState } from './field-state.js';
import { BaseChoices, CHOICES_CSS, updateEntries, updateError } from './mounted-update.js';
import { UpdateOrder } from '../update-order.js';
import { sourceLabel, ValueSources } from '../source-kinds.js';
import { FIELD_STATE_DESCRIPTION } from '../primitives/fields.js';
import { lineText, richLines } from '../primitives/rich-text-field-edit.js';
import { COMPACT_CONTROL_CSS, CONTROL_DISPLAY, EDGE, FLOATING_TOOLTIP_CSS, LIFT, authorLine, authorType, between, compactControls, controlIcon,
  textDisplayOf, textNodes, el, floatingTooltip, icon, heldFocus, inText, setDisclosure, setText, sheet } from '../render/dom.js';
import { ACTION_RESULT_CSS, REFERENCE_CSS, showReference } from './receipt.js';
import { sameRichTextValue } from '../render/rich-text.js';
import { sameTypedData } from '../offline/typed-value.js';
import { actorErrors, fillErrors } from '../render/validate.js';
import { BOUND_CONTEXT, BOUND_VALUES, REBIND, resolveBindings } from '../render/bind.js';
import { BOUND_CSS, BoundView, bindingAt, citationParts, rebindValues, shownData } from '../render/bound-view.js';
import TEXTS from '../locale/texts.json' with { type: 'json' };
import { kitMessage, t, valueText } from '../locale.js';
import { CONTRACTS, registeredTag } from '../render/registry.js';
import { MuTable } from './table.js';
import { PLACE_ERRORS } from '../render/source.js';
import { SourceView, cut } from '../render/source-view.js';
import { checkFollowUp, followUpButton, markFollowUp, refText } from '../render/follow-up-view.js';
export { MuTable } from './table.js';
import { MuDialog, MuDrawer } from './dialog.js';
export { MuDialog, MuDrawer } from './dialog.js';
import { MuMenu, MuTooltip, MuToast } from './popovers.js';
export { MuMenu, MuTooltip, MuToast } from './popovers.js';
import { MuAppShell, MuBreadcrumbs, MuPagination, MuSteps } from './navigation.js';
export { MuAppShell, MuBreadcrumbs, MuPagination, MuSteps } from './navigation.js';
import { MuRunSteps, MuPlan } from './run-steps.js';
export { MuRunSteps, MuPlan } from './run-steps.js';
import { MuProgress } from './progress.js';
export { MuProgress } from './progress.js';
import { MuEmptyState, MuSkeleton, MuBadge, MuAvatar } from './page-states.js';
export { MuEmptyState, MuSkeleton, MuBadge, MuAvatar } from './page-states.js';
import { MuAccordion, MuTabs } from './panels.js';
export { MuAccordion, MuTabs } from './panels.js';
import { MuStatus } from './status.js';
import { MuServiceStatus } from './service-status.js';
export { MuStatus } from './status.js';
export { MuServiceStatus } from './service-status.js';
import { MuImage } from './image.js';
export { MuImage } from './image.js';
import { MuChart } from './chart.js';
export { MuChart } from './chart.js';
import { MuRichText } from './rich-text.js';
export { MuRichText } from './rich-text.js';
import { MuDataGrid } from './data-grid.js';
export { MuDataGrid } from './data-grid.js';
import { MuUpload } from './upload.js';
import { MuComparison } from './comparison.js';
import { MuStepList } from './step-list.js';
import { MuDisclosureCard } from './disclosure-card.js';
import { onSessionChange, PERSON, sendAction, watchConnect } from '../session.js';
import { FRESHNESS, FRESHNESS_CHANGED, heldReason, NOT_CURRENT_EDGE, setFreshness, stateText } from '../render/freshness.js';
import { freshnessLine, freshnessSheet } from '../render/freshness-view.js';
export { MuUpload } from './upload.js';
export { MuComparison } from './comparison.js';
export { MuStepList } from './step-list.js';
export { MuDisclosureCard } from './disclosure-card.js';

const FIELD_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const boundError = (name) => `data.sections: the read-only field ${name} does not show the bound value`;
// The thread gives this context before it sets the fill. The bound actor still checks the author claim.
export const CARD_MESSAGE_ACTOR = Symbol('card message actor');
// A kit element with icon controls reads control-display again when it gets this call.
const UPDATE_CONTROL_DISPLAY = Symbol('update control display');
const COLLAPSE_CSS = sheet(`
  .collapse-controls { display: flex; flex-wrap: wrap; gap: var(--mu-space-2); margin-block: var(--mu-space-2) var(--mu-space-3); }
  .collapse-toggle, .collapse-controls button {
    font: var(--mu-type-body); min-height: var(--mu-size-control); min-width: var(--mu-size-control); padding: var(--mu-space-2) var(--mu-space-3);
    border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
    background: transparent; color: var(--mu-color-text); cursor: pointer;
  }
  .collapse-toggle { display: inline-flex; align-items: center; gap: var(--mu-space-2); flex: none; }
  /* The chevron points down on a collapsed card and up on an expanded card. */
  .collapse-toggle[aria-expanded="true"] .icon { transform: rotate(180deg); }
  .card-header { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--mu-space-2); }
  .card-header .title { min-width: 0; overflow-wrap: anywhere; }
  .card-body { display: flex; flex-direction: column; gap: var(--mu-space-2); }
  [hidden] { display: none !important; }
  @media (forced-colors: active) {
    .collapse-toggle, .collapse-controls button { color: ButtonText; border-color: ButtonText; background: ButtonFace; }
  }
`);
const CARD_CSS = sheet(`
  :host { display: block; }
  article, form {
    background: var(--mu-color-surface); color: var(--mu-color-text); font: var(--mu-type-body);
    border: 1px solid ${EDGE}; border-radius: var(--mu-radius-2); padding: var(--mu-space-4);
    box-shadow: ${LIFT}; display: flex; flex-direction: column; gap: var(--mu-space-2); height: 100%;
  }
  .title { font-weight: var(--mu-type-weight-strong); margin: 0; }
  article p { margin: 0; }
  .muted, dt { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
  dl { margin: 0; display: grid; grid-template-columns: max-content 1fr; gap: var(--mu-space-2) var(--mu-space-3); }
  dd { margin: 0; }
  .actions { display: flex; flex-wrap: wrap; gap: var(--mu-space-2); }
  /* The confirm step and the exits of an action go on a row of their own below the actions, at the start of the row. */
  ::slotted(mu-action-button:is([data-state="confirm"], [data-wait="queued"], [data-wait="stalled"], [data-wait="unresolved"]):not([hidden])) { display: contents; }
  .provenance p { margin: 0; overflow-wrap: anywhere; }
  .provenance button {
    font: var(--mu-type-caption); min-height: var(--mu-size-control); padding: 0 var(--mu-space-2); cursor: pointer;
    border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2); background: transparent; color: var(--mu-color-text);
  }
  @media (forced-colors: active) {
    article, form { border-color: CanvasText; } .muted, dt { color: CanvasText; }
    .provenance button { color: ButtonText; border-color: ButtonText; }
  }
`);
const ACTION_CSS = sheet(`
  :host { display: inline-flex; flex-direction: column; gap: var(--mu-space-1); max-inline-size: 100%; }
  button {
    font: var(--mu-type-body); min-height: var(--mu-size-control); min-width: var(--mu-size-control); padding: var(--mu-space-1) var(--mu-space-3);
    border-radius: var(--mu-radius-1); border: 1px solid var(--mu-color-accent);
    background: var(--mu-color-accent); color: var(--mu-color-on-accent); cursor: pointer;
  }
  /* A check (save, approve, accept) is a filled success control. A cross (reject, cancel, close) is a quiet control. */
  button[data-icon="check"] { background: var(--mu-color-success); border-color: var(--mu-color-success); color: var(--mu-color-on-success); }
  button:is([data-icon="cross"], [data-icon="retry"]) {
    background: transparent; color: var(--mu-color-text); border-color: color-mix(in srgb, var(--mu-color-border) 60%, transparent);
  }
  button .icon { inline-size: var(--mu-size-icon); block-size: var(--mu-size-icon); }
  .with-icon { display: inline-flex; align-items: center; justify-content: center; gap: var(--mu-space-2); }
  .icon-control { display: flex; align-items: flex-start; }
  button[data-control-display="icon"] {
    display: inline-flex; align-items: center; justify-content: center;
    inline-size: var(--mu-size-control); block-size: var(--mu-size-control); min-inline-size: var(--mu-size-control); min-block-size: var(--mu-size-control); padding: 0;
  }
  .submit-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-2) var(--mu-space-3); }
  .submit-row .status { min-height: 0; }
  .status { display: block; font: var(--mu-type-caption); color: var(--mu-color-text-muted); min-height: 1lh; overflow-wrap: anywhere; }
  .status.done { color: var(--mu-color-success); }
  .status.error { color: var(--mu-color-danger); }
  .result { display: flex; flex-direction: column; gap: var(--mu-space-1); }
  .copy { border-radius: var(--mu-radius-2); }
  .step { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-2); }
  /* In a card, the host of an action with a step has no box. These parts then go after all the actions of the card. */
  :host(mu-action-button:is([data-state="confirm"], [data-wait="queued"], [data-wait="stalled"], [data-wait="unresolved"])) :is(.confirm-area, .result, .muted) {
    order: 1; flex-basis: 100%;
  }
  .step p { flex-basis: 100%; min-inline-size: 0; margin: 0; overflow-wrap: anywhere; }
  .step button[part="cancel"] { background: transparent; color: var(--mu-color-accent); }
  .step button[part="cancel"][data-icon] { color: var(--mu-color-text); }
  @media (forced-colors: active) {
    button { background: ButtonFace; color: ButtonText; border-color: ButtonText; forced-color-adjust: none; }
    .step button[part="cancel"], button[data-icon] { background: ButtonFace; color: ButtonText; border-color: ButtonText; }
    .status, .status.done, .status.error { color: CanvasText; }
  }
`);

// The filled slots of a fill, as text (catalog/schema/README.md). The locator opens only after a person clicks
// the button. The element first sends a cancelable mu-open event, so that the application can open the locator.
export function provenance(slots, author) {
  const { authorship, citation } = slots ?? {};
  if (!authorship && !citation) return null;
  const parts = [];
  if (authorship) parts.push(el('p', { class: 'muted', part: 'authorship' }, ...(author ?? [authorLine(authorship)])));
  if (citation) {
    const cited = citationParts(citation);
    parts.push(...cited);
  }
  return el('div', { class: 'provenance', part: 'provenance' }, ...parts);
}

// A change or an end of the session of a holder removes its state: the statement of the page is about a result of the old
// session (docs/contracts/freshness.md).
const SESSION_WATCHED = new WeakSet();
function clearOnSession(holder) {
  if (SESSION_WATCHED.has(holder)) return;
  SESSION_WATCHED.add(holder);
  const clear = () => { holder.freshness = null; };
  onSessionChange(holder, () => { clear(); return null; }, clear);
}

// An accessible name with the freshness state of the view at its end.
const named = (name, held) => (held ? `${name}, ${stateText(held)}` : name);

function fullAuthor({ type, id, name }) {
  const values = { type: authorType(type), id };
  return name ? t('author.full', { ...values, name }) : t('author.short', values);
}

function cardAuthorLine({ type, id, name }, messageActor) {
  if (type === messageActor?.type && id === messageActor.id) {
    return [el('span', { 'aria-hidden': 'true' }, t('author.same')),
      el('span', { class: 'full-author' }, fullAuthor({ type, id, name: name ?? messageActor.name }))];
  }
  return name ? textNodes('author.full', { name: el('span', { class: 'author-name' }, name), type: authorType(type), id }) : [fullAuthor({ type, id })];
}

// The key of the text of each state. A pending action never shows as done.
const STATUS = { pending: 'action.pending', done: 'action.done', error: 'action.not_done' };

// Shared code for a component with one action. The application binds the tool with the action property
// and gives the receipt with receipt(). The element sends a mu-action event with the request.
class ActionElement extends MuElement {
  #action = new ActionState();
  #status = null;
  #control = null;
  // The area of the confirm step, and the step while it shows.
  #area = null;
  #asking = null;
  #reference = null;
  // The exits of a pending action that shows now: queued or stalled. The timer of a try with no receipt.
  #exit = '';
  #timer = new ReceiptTimer();
  #patience = PATIENCE;
  #blocked = false;
  // The reason of a view that is not current and holds the tool, or null (docs/contracts/freshness.md).
  #held = null;
  // The icon controls of the confirm step or the exits, while they show.
  #stepControls = null;

  [PERSON]() {
    this.#timer.clear();
    this.#asking = null;
    this.#compactStep(null);
    this.#action.renew();
  }

  // The state of the action can only be read. Only bind(), start() and receipt() change it.
  get action() {
    return this.#action;
  }

  set action(binding) {
    if (!BINDING_KEYS[this.constructor.component]?.includes('icon') && binding
      && (Object.hasOwn(binding, 'icon') || Object.hasOwn(binding, 'display'))) {
      throw new TypeError('action: only an action button or an editable form accepts icon and display');
    }
    const errors = this.#action.bind(binding);
    if (errors.length) throw new TypeError('action: ' + errors.join('; '));
    this.#close();
    this.rebound();
    this.#update();
  }

  receipt(value) {
    const local = isLocalRefusal(value);
    const observation = beginUIObservation(this, local ? 'action' : 'receipt');
    const accepted = this.#action.receipt(value);
    // A receipt confirms only the values of its request. If the data changed after the request, the
    // element does not show done. It asks for a new request.
    const done = accepted && this.#action.state === 'done';
    const stale = done && this.stale();
    if (stale) this.#action.reopen(TEXTS['action.saved_before_edit']);
    // The update can unbind a resolved approval when its proposal has changed.
    if (accepted) this.#update();
    if (local) {
      if (accepted) observation?.('blocked');
    } else observation?.(!accepted ? 'ignored' : stale ? 'stale' : done ? 'done' : 'refused');
    return accepted;
  }

  noReceipt(id) {
    if (this.#action.noReceipt(id)) this.#stall();
  }

  // Shows that the try got no receipt in its wait time.
  #stall() {
    const action = beginUIObservation(this, 'action');
    const receipt = beginUIObservation(this, 'receipt');
    this.#update();
    action?.('stalled');
    receipt?.('absent');
  }

  // The time in milliseconds that a try waits for its receipt. After that time the action is stalled, and the
  // element offers a retry and a cancel. The action stays pending, and a later receipt is still valid.
  get patience() {
    return this.#patience;
  }

  set patience(value) {
    this.#patience = patienceOf(value);
  }

  // Sets the detail of the pending action: { key, wait, tries, message }, where wait is sent, queued, stalled or unresolved
  // (docs/contracts/offline-queue.md). The offline queue calls it. The state stays pending.
  hold(update) {
    const waiting = this.#action.wait;
    const before = waiting + this.#action.message;
    if (!this.#action.hold(update)) return false;
    if (!canRetry(waiting) && canRetry(this.#action.wait)) this.#stall();
    // The same detail again changes nothing, so the status does not say its text a second time.
    else if (this.#action.wait + this.#action.message !== before) this.#update();
    return true;
  }

  // Cancels the pending action with this key, if it waits for a connection or got no receipt. The owner of the
  // request calls it, for example the offline queue. Returns true if the action is not pending now.
  cancel(key) {
    if (!key || key !== this.#action.key || !this.#action.cancel()) return false;
    const observation = beginUIObservation(this, 'action');
    this.canceled();
    this.#update();
    observation?.('canceled');
    return true;
  }

  // A subclass can forget the values of the canceled request.
  canceled() {}

  // The name of the data field that shows the label of the action.
  static labelField = 'label';

  // The application gives the label of the action. A fill cannot show a different meaning for the bound tool.
  check(data) {
    const label = this.#action.label;
    const field = this.constructor.labelField;
    if (label !== null && data[field] !== label) return [`data.${field}: the label is not the label of the application`];
    return [];
  }

  // A new binding can refuse a fill that the element shows now.
  rebound() {
    if (this.fill && this.check(shownData(this)).length) this.fill = this.fill;
  }

  // A subclass can change its controls after each change of the state.
  updated() {}

  // A subclass returns true if its data changed after the last request.
  stale() {
    return false;
  }

  // An edit after a receipt makes the data new. Then the action can start again. An edit also closes
  // the confirm step, because the person did not confirm the new data.
  reopen() {
    this.#close();
    if (this.#action.reopen()) this.#update();
  }

  state(data) {
    return data.disabled ? 'disabled' : this.#action.state;
  }

  // The label that a person sees. The label of a decision in an approval queue has a key.
  shownLabel(label) {
    const key = this[APPROVAL_CONTROL]?.label;
    return key ? t(key) : label;
  }

  // Returns the confirm area and the receipt text. Each subclass puts them in its shadow root.
  attach(control, status) {
    this.#control = control;
    this.#status = status;
    this.#asking = null;
    this.#reference = el('span', { class: 'reference-row' });
    this.#area = el('div', { class: 'confirm-area' });
    this.#exit = '';
    this.#update();
    return [this.#area, el('div', { class: 'result' }, status, this.#reference)];
  }

  // The started function runs only for an accepted request, before the element sends the event.
  // If the binding has a confirm step, the element shows it first and sends the action only after a person confirms.
  send(extra, started, edits, revisions) {
    if (this.dataset.state === 'refused' || !this.fill || this.#asking || this.#blocked) return;
    const state = this.#action.state;
    if (state !== 'default' && state !== 'error') return;
    // A view that is not current can hold the tool (docs/contracts/freshness.md). The kit sends no request.
    if (this.#heldNow() !== null) {
      beginUIObservation(this, 'action')?.('blocked');
      this.#update();
      return;
    }
    const confirm = this.#action.confirm;
    if (!confirm) {
      this.#start(extra, started, false, edits, revisions);
      return;
    }
    const icons = this.#stepIcons('confirm');
    const cancel = el('button', { type: 'button', part: 'cancel', 'data-icon': icons ? 'cross' : null,
      'aria-label': icons ? t('action.cancel') : null }, t('action.cancel'));
    const accept = el('button', { type: 'button', part: 'accept', 'data-icon': icons ? 'check' : null,
      'aria-label': icons ? confirm.label : null }, confirm.label);
    const nameControl = this[APPROVAL_CONTROL]?.nameControl;
    nameControl?.(cancel, t('action.cancel'));
    nameControl?.(accept, confirm.label);
    const step = el('div', { class: 'step', role: 'group', 'aria-label': confirm.message, part: 'confirm' },
      el('p', {}, confirm.message), cancel, accept);
    this.#compactStep(step, icons && [
      { button: cancel, label: t('action.cancel'), graphic: icon('cross') },
      { button: accept, label: confirm.label, graphic: icon('check') },
    ]);
    cancel.addEventListener('click', () => this.#close());
    accept.addEventListener('click', () => {
      this.#close(false);
      this.#start(extra, started, true, edits, revisions);
    });
    step.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.#close();
    });
    this.#asking = step;
    this.#area.replaceChildren(step);
    this.#update();
    cancel.focus();
  }

  // Closes the confirm step. If the focus was in the step, it goes back to the action control.
  #close(update = true) {
    if (!this.#asking) return;
    const focused = this.#asking.contains(this.shadowRoot?.activeElement);
    this.#asking = null;
    this.#compactStep(null);
    this.#area.replaceChildren();
    if (update) this.#update();
    if (focused) this.focusControl(this.#control);
  }

  // An update of the page closes the confirm step, because the person did not confirm the new data.
  endConfirm() {
    this.#close();
  }

  // The focus of a closed confirm step or of removed exits goes to the action control.
  focusControl(control) {
    control.focus();
  }

  #start(extra, started, confirmed, edits, revisions) {
    const fieldScope = ['editable-form', 'form-card'].includes(this.constructor.component) ? 'form' : undefined;
    const request = this.#action.start(extra, confirmed, edits, fieldScope, revisions);
    if (!request) {
      this.#update();
      return;
    }
    started?.(request);
    this.#update();
    sendAction(this, new CustomEvent('mu-action', { bubbles: true, composed: true, detail: request }));
  }

  // A new try of a stalled or unresolved action: the same key and a new id.
  #retry() {
    const request = this.#action.retry();
    if (!request) return;
    this.#update();
    sendAction(this, new CustomEvent('mu-action', { bubbles: true, composed: true, detail: request }));
  }

  // A listener that owns the request, for example the offline queue, cancels the action itself or prevents the
  // event. With no such listener, the element cancels the action.
  #cancel() {
    const key = this.#action.key;
    if (!key) return;
    const event = new CustomEvent('mu-action-cancel', { bubbles: true, composed: true, cancelable: true, detail: Object.freeze({ key }) });
    if (this.dispatchEvent(event)) this.cancel(key);
  }

  // The exits of a pending action: a cancel while it waits for a connection, a retry and a cancel after a try
  // with no receipt, and only a retry while the outcome is unknown. The group stays the same node while the detail stays the same, so the focus stays.
  #exits(wait) {
    const kind = wait === 'queued' || canRetry(wait) ? wait : '';
    if (kind === this.#exit) return;
    const focused = Boolean(this.#exit) && this.#area.contains(this.shadowRoot.activeElement);
    this.#exit = kind;
    if (this.#asking) return;
    if (!kind) {
      this.#compactStep(null);
      this.#area.replaceChildren();
      if (focused) this.focusControl(this.#control);
      return;
    }
    const name = this.shownLabel(this.fill.data[this.constructor.labelField]);
    const icons = this.#stepIcons('exit');
    const retry = canRetry(kind) ? el('button', { type: 'button', part: 'retry', 'aria-label': t('action.retry_name', { name }),
      'data-icon': icons ? 'retry' : null }, t('action.retry')) : null;
    // A cancel permits a new action with a new key. That is not safe while the outcome is unknown.
    const cancel = kind === 'unresolved' ? null : el('button', { type: 'button', part: 'cancel', 'aria-label': t('action.cancel_name', { name }),
      'data-icon': icons ? 'cross' : null }, t('action.cancel'));
    const nameControl = this[APPROVAL_CONTROL]?.nameControl;
    if (retry) nameControl?.(retry, t('action.retry_name', { name }));
    if (cancel) nameControl?.(cancel, t('action.cancel_name', { name }));
    retry?.addEventListener('click', () => this.#retry());
    cancel?.addEventListener('click', () => this.#cancel());
    const step = el('div', { class: 'step', role: 'group', 'aria-label': t('action.state_name', { state: t('action.pending'), name }), part: 'exit' }, retry, cancel);
    this.#compactStep(step, icons && [
      ...(retry ? [{ button: retry, label: t('action.retry'), graphic: icon('retry') }] : []),
      ...(cancel ? [{ button: cancel, label: t('action.cancel'), graphic: icon('cross') }] : []),
    ]);
    this.#area.replaceChildren(step);
    if (focused) (retry ?? cancel).focus();
  }

  // The confirm step and the exits follow the icon display of the binding (decision 0009, section 3). The confirm
  // step shows icons only for a check action. A check that confirms a rejection or a deletion is not clear.
  #stepIcons(kind) {
    const { icon: name, display } = this.#action;
    return display === 'icon' && Boolean(name) && (kind === 'exit' || name === 'check');
  }

  // One Escape closes the tooltip and the step, because the step also closes with Escape.
  #compactStep(step, controls) {
    this.#stepControls?.dismiss();
    this.#stepControls = step && controls
      ? compactControls(this, step, el('span', { part: 'tooltip', 'aria-hidden': 'true' }), controls, { passEscape: true })
      : null;
  }

  // A subclass calls this when control-display changes.
  refreshSteps() {
    this.#stepControls?.render();
  }

  dismissSteps() {
    this.#stepControls?.dismiss();
  }

  // The reason that a holder above holds the tool of the binding, or null. Only a new action waits: a pending action, its
  // exits and an open confirm step do not change.
  #heldNow() {
    const tool = this.#action.tool;
    return tool ? heldReason(this, tool) : null;
  }

  [FRESHNESS_CHANGED]() {
    this.#update();
  }

  // An element that connects in a view with a freshness state shows the hold at once.
  connectedCallback() {
    this.#update();
  }

  #update() {
    if (!this.fill || !this.#control) return;
    const state = this.#asking ? 'confirm' : this.#action.state;
    this.#held = state === 'default' || state === 'error' ? this.#heldNow() : null;
    this.dataset.state = state;
    // The detail of a pending action: sent, queued, stalled or unresolved. Each one but sent has an exit.
    const wait = this.#action.wait;
    if (wait) this.dataset.wait = wait;
    else delete this.dataset.wait;
    this.#exits(wait);
    this.#timer.watch(wait, this.#patience, () => this.hold({ key: this.#action.key, wait: 'stalled' }));
    this.#updateControl(state);
    const label = state === 'error' && this.#action.stopped ? t('action.stopped') : STATUS[state] ? t(STATUS[state]) : '';
    const message = state === 'confirm' ? [] : this.#action.outcomeParts;
    const shown = label && message.length ? [t('action.status', { state: label, message })] : label ? [label] : message;
    const held = this.#held === null ? [] : [t('freshness.not_permitted', { reason: this.#held })];
    const words = shown.length && held.length ? [...shown, ' ', ...held] : [...shown, ...held];
    if (this.#status) {
      this.#status.className = 'status ' + state;
      setText(this.#status, ...words);
    }
    showReference(this.#reference, state === 'confirm' ? '' : this.#action.reference, this[APPROVAL_CONTROL]?.nameControl);
    this.updated(state, words, message);
  }

  [BLOCK_ACTION](blocked) {
    this.#blocked = blocked;
    this.#updateControl(this.dataset.state);
  }

  #updateControl(state) {
    if (!this.#control) return;
    const blocked = this.#blocked || this.#held !== null;
    const enabled = !blocked && (state === 'default' || state === 'error');
    this.#control.dataset.state = blocked ? 'disabled' : state;
    this.#control.setAttribute('aria-disabled', enabled ? 'false' : 'true');
    // A pending action is busy until its receipt comes back. The control accepts no second press.
    if (state === 'pending') this.#control.setAttribute('aria-busy', 'true');
    else this.#control.removeAttribute('aria-busy');
  }
}

export class MuActionButton extends ActionElement {
  static component = 'action-button';
  static focus = true;
  static observedAttributes = [CONTROL_DISPLAY];
  static styles = [ACTION_CSS, REFERENCE_CSS, ACTION_RESULT_CSS, FLOATING_TOOLTIP_CSS];
  #graphic = null;
  #doneGraphic = null;
  #dismissTooltip = null;
  #button = null;
  #label = '';
  #iconDisplay = false;
  #iconOnly = null;

  connectedCallback() {
    super.connectedCallback();
    this[UPDATE_CONTROL_DISPLAY]();
  }

  disconnectedCallback() {
    this.#dismissTooltip?.();
    this.dismissSteps();
  }

  attributeChangedCallback() {
    this[UPDATE_CONTROL_DISPLAY]();
  }

  // In the icon display of the binding, control-display="text" on the element or an ancestor shows the label
  // next to the icon. The label is the accessible name in each display.
  [UPDATE_CONTROL_DISPLAY]() {
    this.refreshSteps();
    const button = this.#button;
    if (!button || !this.#iconDisplay) return;
    const iconOnly = !textDisplayOf(this);
    if (iconOnly === this.#iconOnly) return;
    this.#iconOnly = iconOnly;
    if (!iconOnly) this.#dismissTooltip?.();
    const graphic = this.dataset.state === 'done' ? this.#doneGraphic : this.#graphic;
    button.replaceChildren(graphic, ...(iconOnly ? [] : [this.#label]));
    button.setAttribute('data-control-display', iconOnly ? 'icon' : 'text');
    if (this[APPROVAL_CONTROL]) return;
    if (iconOnly) button.setAttribute('aria-label', this.#label);
    else button.removeAttribute('aria-label');
  }

  refuse(errors) {
    this.#dismissTooltip?.();
    this.#dismissTooltip = null;
    this.#button = null;
    super.refuse(errors);
  }

  // The application gives the description, icon and display of the bound action. The fill must agree with the binding.
  check(data) {
    const errors = super.check(data);
    if (errors.length) return errors;
    const { description, icon, display } = this.action;
    if (description === null) return [];
    if ((data.description ?? '') !== description) {
      return ['data.description: the description is not the description of the application'];
    }
    if (data.icon !== icon) return ['data.icon: the icon is not the icon of the application'];
    if (data.display !== display) return ['data.display: the display is not the display of the application'];
    return [];
  }

  render(data) {
    this.#dismissTooltip?.();
    this.#dismissTooltip = null;
    const approval = this[APPROVAL_CONTROL];
    const status = approval ? null : el('span', { class: 'status', role: 'status', 'aria-live': 'polite', part: 'status' });
    const display = data.icon ? data.display ?? 'text' : 'text';
    const iconDisplay = display === 'icon';
    this.#graphic = display === 'text' ? null : icon(data.icon);
    this.#doneGraphic = this.#graphic ? icon('check') : null;
    const label = this.shownLabel(data.label);
    this.#label = label;
    this.#iconDisplay = iconDisplay;
    this.#iconOnly = null;
    const button = el('button', { type: 'button', part: 'button', class: this.#graphic ? 'with-icon' : null,
      'data-icon': this.#graphic ? data.icon : null }, ...(iconDisplay ? [] : [this.#graphic, label]));
    this.#button = button;
    approval?.nameControl(button, label);
    // A click closes the tooltip, so that it does not cover the confirm step.
    button.addEventListener('click', () => {
      this.#dismissTooltip?.();
      this.send();
    });
    const control = iconDisplay ? this.#withTooltip(button, label) : button;
    this[UPDATE_CONTROL_DISPLAY]();
    return [approval?.title, control,
      data.description ? el('span', { class: 'muted' }, data.description) : null, ...this.attach(button, status)];
  }

  updated(state, words, outcome) {
    this[APPROVAL_CONTROL]?.changed(state, words, outcome);
    if (!this.#graphic) return;
    if (state === 'done') this.#graphic.replaceWith(this.#doneGraphic);
    else this.#doneGraphic.replaceWith(this.#graphic);
  }

  #withTooltip(button, label) {
    // The button already has this name. The tooltip gives the same text to a person who can see it.
    const tooltip = el('span', { part: 'tooltip', 'aria-hidden': 'true' }, label);
    const control = el('div', { class: 'icon-control' }, button);
    const layer = floatingTooltip(control, tooltip);
    const shown = { hover: false, focus: false };
    const show = (source, value) => {
      shown[source] = value;
      if (this.#iconOnly && (shown.hover || shown.focus)) layer.show(button);
      else layer.hide();
    };
    const dismiss = () => {
      shown.hover = false;
      show('focus', false);
    };
    this.#dismissTooltip = dismiss;
    control.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') show('hover', true);
    });
    control.addEventListener('pointerleave', () => show('hover', false));
    button.addEventListener('focus', () => show('focus', true));
    button.addEventListener('blur', () => show('focus', false));
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || tooltip.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    });
    return control;
  }
}

// Each text is a key.
const DECISIONS = Object.freeze({
  approve: { label: 'approval.approve', confirm: 'approval.confirm_approve', result: 'approval.approved', state: 'approved' },
  reject: { label: 'approval.reject', confirm: 'approval.confirm_reject', result: 'approval.rejected', state: 'rejected' },
});

// Two actors can have the same text in a locale, so compare their data.
const sameActor = (one, other) => ['type', 'id', 'name'].every((key) => one?.[key] === other?.[key]);

export class MuApprovalQueue extends MuElement {
  static component = 'approval-queue';
  static styles = [APPROVAL_MARK_CSS, sheet(`
    :host { display: block; min-inline-size: 0; color: var(--mu-color-text); font: var(--mu-type-body); overflow-wrap: anywhere; }
    p, ul { margin: 0; }
    [part="label"], [part="title"] { font-weight: var(--mu-type-weight-strong); }
    [part="authorship"], [part="state"], .bound-context { font: var(--mu-type-caption); }
    [part="authorship"] { margin-block-end: var(--mu-space-1); }
    ul { list-style: none; padding: 0; }
    li { border-block-start: 1px solid var(--mu-color-border); padding: var(--mu-space-2); }
    [part="state"] { margin-block: var(--mu-space-1); }
    [part="state"] > [data-badge] { display: inline-block; max-inline-size: 100%; box-sizing: border-box; }
    .decisions { display: flex; flex-wrap: wrap; align-items: start; gap: var(--mu-space-2); }
    [part="announcement"] {
      position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
    }
    @media (forced-colors: active) {
      li { border-color: CanvasText; }
    }
  `)];

  #view = null;
  #rows = new Map();

  // A decision in progress keeps a row that the page removed. After a session change, only the rows of the fill stay.
  [PERSON]() {
    for (const { actions } of this.#rows.values()) {
      for (const action of Object.values(actions)) {
        action[PERSON]();
        action.fill = action.fill;
      }
    }
    this.#view?.announcement.replaceChildren();
    if (this.fill) return;
    this.#rows.clear();
    this.#view = null;
  }

  // Bind only proposals that the application accepts. Each control uses a separate action binding.
  bind(id, decisions) {
    const entry = this.#rows.get(id);
    if (!this.fill || !entry || entry.bound) throw new TypeError('bind: give the id of an item with no binding');
    const bindings = Object.entries(DECISIONS).map(([kind, { label }]) => {
      const binding = { ...decisions?.[kind], label: TEXTS[label] };
      if (!binding.confirm) throw new TypeError('bind: give a confirm step for ' + TEXTS[label]);
      if (binding.icon !== undefined || binding.display !== undefined || binding.description !== undefined) {
        throw new TypeError('bind: the queue gives the text of the control');
      }
      const errors = bindingErrors(binding);
      if (errors.length) throw new TypeError('bind: ' + errors.join('; '));
      return [kind, binding];
    });
    for (const [kind, binding] of bindings) entry.actions[kind].action = binding;
    entry.bound = this.#snapshot(entry.proposal);
    entry.row.dataset.state = 'default';
    entry.state.replaceChildren(badgeLabel(t('approval.awaiting')));
  }

  // Each action checks the id and key of its own request.
  receipt(value) {
    for (const { actions } of this.#rows.values()) {
      const control = [actions.approve, actions.reject].find(({ action }) => action.matches(value));
      if (control) return control.receipt(value);
    }
    beginUIObservation(this, 'receipt')?.('ignored');
    return false;
  }

  state({ items }) {
    if (items.length || [...this.#rows.values()].some(({ row }) => row.dataset.state === 'pending')) return 'default';
    return 'empty';
  }

  refuse(errors) {
    // Keep decisions that were pending at the first refusal until the next valid fill.
    if (this.fill) {
      for (const [id, entry] of this.#rows) {
        if (entry.row.dataset.state === 'pending') continue;
        this.#remove(entry);
        this.#rows.delete(id);
      }
    }
    if (this.#rows.size === 0) this.#view = null;
    super.refuse(errors);
    const announcement = this.#view?.announcement;
    if (this.dataset.state === 'refused' && announcement && !announcement.parentNode) {
      this.shadowRoot.append(announcement);
    }
  }

  render({ label, items }) {
    this.#view ??= {
      label: el('p', { part: 'label' }),
      byline: el('p', { part: 'authorship' }),
      list: el('ul', { part: 'list', role: 'list' }),
      empty: el('p', { part: 'empty' }, t('approval.none')),
      announcement: el('div', { part: 'announcement', role: 'status', 'aria-live': 'polite' }),
    };
    const view = this.#view;
    setText(view.byline, fullAuthor(this.actor));
    if (view.label.textContent !== label) {
      view.label.textContent = label;
      view.list.setAttribute('aria-label', label);
    }
    const next = new Map();
    for (const item of items) {
      const entry = this.#rows.get(item.id) ?? this.#newItem();
      entry.proposal = { ...item, label };
      this.#showProposal(entry);
      next.set(item.id, entry);
    }
    for (const [id, entry] of this.#rows) {
      if (next.has(id)) continue;
      if (entry.row.dataset.state === 'pending') {
        entry.proposal = { ...entry.proposal, label };
        this.#showProposal(entry);
        next.set(id, entry);
      } else {
        this.#remove(entry);
      }
    }
    view.empty.hidden = next.size > 0;
    const active = this.shadowRoot.activeElement;
    let before = null;
    for (const { row } of [...next.values()].reverse()) {
      // Move other rows around the focused row to keep focus in its action.
      if ((!active || !row.contains(active)) && (row.parentNode !== view.list || row.nextElementSibling !== before)) {
        view.list.insertBefore(row, before);
      }
      before = row;
    }
    this.#rows = next;
    return view.list.parentNode === this.shadowRoot ? null : [view.label, view.byline, view.list, view.empty, view.announcement];
  }

  #snapshot({ label, title, summary }) {
    // Add each new proposal value that the queue shows to this snapshot.
    return { label, title, summary, actor: this.actor };
  }

  #showProposal(entry) {
    const { bound, context } = entry;
    const current = this.#snapshot(entry.proposal);
    if (entry.row.dataset.state === 'pending') {
      // The list header shows the current label and actor. Keep the bound context on this row.
      const words = [
        ...(bound.label !== current.label ? [bound.label] : []),
        ...(sameActor(bound.actor, current.actor) ? [] : [fullAuthor(bound.actor)]),
      ];
      setText(context, ...between(words, '. '));
      context.hidden = !words.length;
      return;
    }
    if (!context.hidden) {
      context.hidden = true;
      context.textContent = '';
    }
    const { title, summary } = current;
    if (bound && JSON.stringify(bound) !== JSON.stringify(current)) {
      this.#unbind(entry);
    }
    if (entry.title.textContent !== title) {
      entry.title.textContent = title;
      for (const name of entry.names) name.textContent = title;
    }
    if (entry.summary.textContent !== summary) entry.summary.textContent = summary;
  }

  #newItem() {
    const context = el('p', { class: 'bound-context' });
    context.hidden = true;
    const title = el('p', { part: 'title' });
    const summary = el('p', { part: 'summary' });
    const state = el('p', { part: 'state' }, badgeLabel(t('approval.unavailable')));
    const controls = el('div', { class: 'decisions' });
    const row = el('li', { part: 'item', 'data-state': 'disabled' }, context, title, summary, state, controls);
    const entry = { row, context, title, summary, state, actions: {}, views: {}, names: [], bound: null, proposal: null };
    for (const [kind, { label }] of Object.entries(DECISIONS)) {
      const child = document.createElement('mu-action-button');
      child.setAttribute('exportparts', 'button: action-button-button, accept: action-button-accept, cancel: action-button-cancel, confirm: action-button-confirm, copy: action-button-copy, copy-status: action-button-copy-status, exit: action-button-exit, reference: action-button-reference, retry: action-button-retry');
      const name = el('span', { id: 'proposal-title' });
      name.hidden = true;
      // The fill and the binding have the English label, because the offline queue stores it. The control shows the key.
      child[APPROVAL_CONTROL] = {
        title: name,
        label,
        // Start the name with the visible button label, then add the proposal title.
        nameControl(control, label) {
          control.id = 'decision-' + control.getAttribute('part');
          control.setAttribute('aria-label', label + ':');
          control.setAttribute('aria-labelledby', control.id + ' ' + name.id);
        },
        changed: (state, words, outcome) => this.#changed(entry, kind, state, words, outcome),
      };
      child.fill = { component: 'action-button', version: '1.0.0', data: { label: TEXTS[label] } };
      entry.actions[kind] = child;
      entry.names.push(name);
      controls.append(child);
    }
    return entry;
  }

  // words has the texts of the state with the outcome of the action, and outcome has only the texts of the outcome.
  #changed(entry, kind, state, words, outcome) {
    entry.views[kind] = { state, words };
    if (!entry.bound) return;
    const other = kind === 'approve' ? 'reject' : 'approve';
    // The button that the person did not use also reports a change, for example of the freshness. The row keeps its decision.
    if (['confirm', 'pending', 'done'].includes(entry.views[other]?.state)) return;
    entry.actions[other][BLOCK_ACTION](state === 'confirm' || state === 'pending' || state === 'done');
    if (state === 'default' && !words.length && entry.views[other].state === 'error') {
      ({ state, words } = entry.views[other]);
    }
    const { confirm, result } = DECISIONS[kind];
    if (state === 'confirm') words = [t(confirm)];
    if (state === 'done') words = [outcome.length ? t('action.status', { state: t(result), message: outcome }) : t(result)];
    if (!words.length) words = [t('approval.awaiting')];
    const mark = state === 'done' ? approvalMark({ state: DECISIONS[kind].state }, words)
      : badgeLabel(words, state === 'error' ? 'danger' : undefined);
    if (entry.row.dataset.state === state && entry.state.textContent === mark.textContent) return;
    const resolved = entry.row.dataset.state === 'pending' && state !== 'pending';
    entry.row.dataset.state = state;
    entry.state.replaceChildren(mark);
    const { announcement } = this.#view;
    // A receipt can come back in a refusal event listener, before refuse() puts the status back.
    if (this.dataset.state === 'refused' && !announcement.parentNode) this.shadowRoot.append(announcement);
    setText(announcement, `${entry.bound.title}: `, ...words);
    if (resolved) this.#showProposal(entry);
  }

  #unbind(entry) {
    if (!entry.bound) return;
    entry.bound = null;
    for (const action of Object.values(entry.actions)) {
      action.action = null;
      action[BLOCK_ACTION](false);
    }
    entry.row.dataset.state = 'disabled';
    entry.state.replaceChildren(badgeLabel(t('approval.unavailable')));
  }

  #remove(entry) {
    this.#unbind(entry);
    entry.row.remove();
  }
}

// The fields of a card that a follow-up template can name: each top-level text, number or date field.
const cardValueFields = () => Object.entries(CONTRACTS.card?.data ?? {})
  .filter(([, field]) => ['text', 'number', 'integer', 'date'].includes(field.type)).map(([name]) => name);

export class MuCard extends MuElement {
  static component = 'card';
  static observedAttributes = [CONTROL_DISPLAY];
  static styles = [CARD_CSS, COLLAPSE_CSS, COMPACT_CONTROL_CSS, FLOATING_TOOLTIP_CSS, freshnessSheet(), sheet(`
    .thread-card { background: var(--mu-color-surface-subtle); box-shadow: none; }
    :host([data-freshness]) article[part="card"] { border: ${NOT_CURRENT_EDGE}; }
    [part="facts"] { align-items: baseline; }
    [part="bound"] { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--mu-space-1); }
    [part="bound"] [part="provenance"] { flex-basis: 100%; }
    [part="unit"], [part="subject"], [part="source"], [part="model-mark"] { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    [part="model-mark"] { border: 1px dashed var(--mu-color-border); border-radius: var(--mu-radius-2);
      padding-inline: var(--mu-space-1); overflow-wrap: anywhere; }
    .author-name { color: var(--mu-color-text); }
    [part="follow-up"] { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    [part="follow-up"][aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }
    .full-author { position: absolute; width: 1px; height: 1px; overflow: hidden;
      clip-path: inset(50%); white-space: nowrap; }
    @media (forced-colors: none) {
      .thread-card { border-color: transparent; }
    }
    @media (forced-colors: active) {
      .author-name { color: CanvasText; }
    }
  `)];

  static [PLACE_ERRORS](data, place) {
    return data.follow_up ? checkFollowUp(place, data.follow_up, cardValueFields()).errors : [];
  }

  #collapsed = false;
  #keptCollapsed = null;
  // The freshness line and the article, for a change of the freshness state with no new render.
  // The line of the freshness state, and the element that it follows.
  #freshness = null;
  #anchor = null;
  #article = null;
  #hasRendered = false;
  #changed = false;
  #toggle = null;
  #toggleLabel;
  #controls;
  #body = null;
  #summary = null;
  #observer = new MutationObserver(() => this.#watchActions());
  // The template slots of the follow-up, after the check of the binding.
  #slots = [];

  constructor() {
    super();
    // Expand before the action event reaches application code. The request still needs its receipt.
    for (const name of ['mu-action', 'mu-upload']) this.addEventListener(name, () => this.#watchActions());
  }

  connectedCallback() {
    this[UPDATE_CONTROL_DISPLAY]();
    this.#watchActions();
    // A card gets its fill before it connects, so the follow-up binding above it is checked here.
    if (this.fill?.data.follow_up && this.dataset.state !== 'refused') {
      const errors = this.#followUpErrors(this.fill.data);
      if (errors.length) this.refuse(errors);
      else for (const button of this.shadowRoot.querySelectorAll('[part="follow-up"]')) markFollowUp(button);
    }
  }

  // A card is one row for its follow-up: the values are its top-level text, number and date fields.
  #followUpErrors(data) {
    const { errors, slots } = checkFollowUp(this, data.follow_up, cardValueFields());
    this.#slots = slots;
    return errors;
  }

  check(data) {
    return data.follow_up && this.isConnected ? this.#followUpErrors(data) : [];
  }

  disconnectedCallback() {
    this.#observer.disconnect();
    this.#controls?.dismiss();
  }

  refuse(errors) {
    this.#controls?.dismiss();
    this.#controls = null;
    super.refuse(errors);
  }

  attributeChangedCallback() {
    this[UPDATE_CONTROL_DISPLAY]();
  }

  [UPDATE_CONTROL_DISPLAY]() {
    this.#controls?.render();
    // The application puts its actions in the light DOM through the actions slot, so search both trees.
    for (const root of [this.shadowRoot, this]) {
      for (const control of root.querySelectorAll('mu-action-button, mu-editable-form')) control[UPDATE_CONTROL_DISPLAY]?.();
    }
  }

  get collapsed() {
    return this.fill !== null && this.#collapsed;
  }

  // The freshness state of the page (docs/contracts/freshness.md). A fill cannot set it, and a new fill keeps it.
  get freshness() {
    return this[FRESHNESS]?.record ?? null;
  }

  set freshness(value) {
    if (value !== null) clearOnSession(this);
    setFreshness(this, value, (held) => {
      // The anchor of the current render. The card can be off the page, for example in a replay before it shows.
      if (this.#anchor?.getRootNode() !== this.shadowRoot) return;
      this.#freshness?.remove();
      this.#freshness = freshnessLine(held, this);
      if (this.#freshness) this.#anchor.after(this.#freshness);
      this.#article.setAttribute('aria-label', named(this.fill.data.title, held));
    });
  }

  set collapsed(value) {
    if (typeof value !== 'boolean') throw new TypeError('collapsed: must be a boolean');
    if (!this.fill?.data.collapsible) return;
    this.#setCollapsed(value && !this.#mustStayOpen());
  }

  // Inspect light DOM and open shadow roots, including nested forms and offline pending markers.
  #actionRoots() {
    const roots = [this];
    for (let i = 0; i < roots.length; i += 1) {
      for (const node of roots[i].querySelectorAll('*')) if (node.shadowRoot) roots.push(node.shadowRoot);
    }
    return roots;
  }

  #mustStayOpen() {
    return this.#actionRoots().some((root) => [...root.querySelectorAll('*')].some((node) =>
      ['pending', 'error'].includes(node.action?.state) || ['pending', 'confirm', 'error'].includes(node.dataset?.state)));
  }

  #watchActions() {
    this.#observer.disconnect();
    if (!this.fill?.data.collapsible) return;
    if (this.isConnected) {
      for (const root of this.#actionRoots()) {
        this.#observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state'] });
      }
    }
    if (this.#mustStayOpen()) this.#setCollapsed(false);
  }

  #setCollapsed(value) {
    if (this.#collapsed === value) return;
    // Do not move focus when a grid button changes this card. Return only focus inside hidden content.
    const focused = value && (this.#body?.contains(this.shadowRoot.activeElement) || this.contains(document.activeElement));
    this.#collapsed = value;
    this.dataset.state = value ? 'collapsed' : 'expanded';
    this.#sync();
    if (focused) this.#toggle?.focus();
    this.#emit();
  }

  #sync() {
    if (!this.#toggle) return;
    setDisclosure(this.#toggle, this.#body, !this.#collapsed);
    const { title } = this.fill.data;
    this.#toggle.setAttribute('aria-label', this.#collapsed ? t('card.expand_name', { title }) : t('card.collapse_name', { title }));
    setText(this.#toggleLabel, this.#collapsed ? t('card.expand') : t('card.collapse'));
    this.#controls.refresh();
    if (this.#summary) this.#summary.hidden = !this.#collapsed;
  }

  #emit() {
    this.dispatchEvent(new CustomEvent('mu-collapse', { bubbles: true, composed: true, detail: { collapsed: this.#collapsed } }));
  }

  // New bound values do not change the collapsed state that the person selected.
  [REBIND](context) {
    this.#keptCollapsed = this.#collapsed;
    try {
      super[REBIND](context);
    } finally {
      this.#keptCollapsed = null;
    }
  }

  #startsCollapsed(data) {
    return Boolean(data.collapsible && (this.#keptCollapsed ?? data.collapsed) && !this.#mustStayOpen());
  }

  state(data) {
    return data.collapsible ? (this.#startsCollapsed(data) ? 'collapsed' : 'expanded') : 'default';
  }

  render(data) {
    this.#observer.disconnect();
    this.#controls?.dismiss();
    this.#controls = null;
    const before = this.#collapsed;
    this.#collapsed = this.#startsCollapsed(data);
    this.#toggle = null;
    this.#body = null;
    this.#summary = null;
    const date = data.date ? el('p', { class: 'muted' }) : null;
    const day = valueText(data.date, { type: 'date' });
    if (date) setText(date, ...(data.date_label === undefined ? [t('card.date', { date: day })] : typeof day === 'string' ? [`${data.date_label}: ${day}`] : [`${data.date_label}: `, day]));
    // In a surface or a mount with bound values, the kit gives the binding of each bound field. A bound fact shows
    // the full binding from the frozen copy of the page. Each other text of the fill is model text, with a caption.
    const bound = this[BOUND_VALUES];
    const marked = (text) => (bound ? [el('span', { part: 'model-mark' }, t('bound.model_text')), ' ', text] : [text]);
    const facts = (data.facts ?? []).length ? el('dl', { part: 'facts' }, ...data.facts.flatMap((item, index) => {
      const binding = bound?.get(`data.facts[${index}].data.value`);
      if (!binding) return [el('dt', {}, item.data.label), el('dd', {}, ...marked(item.data.value))];
      return [el('dt', {}, binding.label), el('dd', { part: 'bound' }, el('span', {}, binding.value),
        binding.unit ? el('span', { part: 'unit' }, binding.unit) : null,
        binding.subject ? el('span', { part: 'subject' }, binding.subject) : null,
        binding.source ? el('span', { part: 'source' }, sourceLabel(binding.source)) : null,
        binding.citation ? provenance({ citation: binding.citation }) : null)];
    })) : null;
    // The application puts action buttons in the actions slot. A fill cannot add one.
    const actions = el('div', { class: 'actions', part: 'actions' });
    const slot = document.createElement('slot');
    slot.name = 'actions';
    slot.addEventListener('slotchange', () => this.#watchActions());
    if (data.follow_up) {
      // The card is its own row, so the reference names the card title two times.
      const values = Object.fromEntries(cardValueFields().filter((name) => Object.hasOwn(data, name)).map((name) => [name, data[name]]));
      const title = refText(data.title);
      actions.append(followUpButton(this, data.follow_up, () => this.#slots, values, { component: title, row: title }, data.title));
    }
    actions.append(slot);
    const title = el('p', { class: 'title', part: 'title' }, data.title);
    const status = data.status ? el('p', { class: 'muted', part: 'status', role: 'status' }, ...marked(data.status)) : null;
    const messageActor = this[CARD_MESSAGE_ACTOR];
    const attribution = provenance(this.fill.slots, cardAuthorLine(this.fill.slots.authorship, messageActor));
    const content = [data.summary ? el('p', {}, ...marked(data.summary)) : null, date, facts];
    const freshness = freshnessLine(this[FRESHNESS], this);
    this.#freshness = freshness;
    this.#anchor = title;
    let parts = [title, freshness, status, ...content, attribution, actions];
    if (data.collapsible) {
      this.#body = el('div', { class: 'card-body', part: 'body', id: 'card-body' }, ...content, actions);
      this.#summary = data.collapsed_summary ? el('p', { part: 'collapsed-summary' }, ...marked(data.collapsed_summary)) : null;
      this.#toggle = el('button', { type: 'button', class: 'collapse-toggle', part: 'toggle', 'aria-controls': 'card-body' });
      this.#toggleLabel = el('span');
      const header = el('header', { class: 'card-header' }, title, this.#toggle);
      const tooltip = el('span', { part: 'tooltip', 'aria-hidden': 'true' });
      this.#controls = compactControls(this, header, tooltip, [{ button: this.#toggle, label: this.#toggleLabel,
        graphic: icon('chevron'), keepIcon: true }]);
      this.#toggle.addEventListener('click', () => { this.collapsed = !this.#collapsed; });
      this.#sync();
      parts = [header, freshness, status, this.#summary, attribution, this.#body];
      this.#anchor = header;
    }
    const article = el('article', { 'aria-label': named(data.title, this[FRESHNESS]), part: 'card', class: messageActor ? 'thread-card' : null }, ...parts);
    this.#article = article;
    this.#changed = this.#hasRendered && before !== this.#collapsed;
    this.#hasRendered = true;
    return [article];
  }

  rendered() {
    this.#watchActions();
    const changed = this.#changed;
    this.#changed = false;
    if (changed) this.#emit();
  }
}

export class MuCardGrid extends MuElement {
  static component = 'card-grid';
  static observedAttributes = [CONTROL_DISPLAY];
  static styles = [COLLAPSE_CSS, COMPACT_CONTROL_CSS, FLOATING_TOOLTIP_CSS, sheet(`
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--mu-space-4);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--mu-size-column-medium)), 1fr)); }
    .empty, .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    .view-controls { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-2); margin-block-end: var(--mu-space-3); }
    .view-controls:empty { display: none; }
    .view-control { display: inline-flex; align-items: center; gap: var(--mu-space-1); }
    .view-controls select, .view-controls button { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    .view-controls [aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }
    @media (forced-colors: active) { .empty, .muted { color: CanvasText; } }
  `)];

  #controls;
  // Instead of cards, a fill can name a source that the page bound in code (mohanraj00/mugham#278). Each row of the
  // view is a card: the first column gives the title, and each other column gives a fact.
  #source = new SourceView(this, CONTRACTS['card-grid']?.data.source?.operations ?? [], {
    show: (result) => this.#showSource(result),
    fail: (errors) => this.refuse(errors),
    label: (name) => this.#label(name),
    sortSelect: true,
    wait: () => this.#waitSource(),
  });
  #list = null;
  #empty = null;

  connectedCallback() {
    this.#controls?.render();
    if (this.fill?.data.source) this.#source.open(this.fill.data.source);
  }

  disconnectedCallback() {
    this.#controls?.dismiss();
    this.#source.suspend();
  }

  refuse(errors) {
    this.#controls?.dismiss();
    this.#controls = null;
    this.#source.close();
    this.#list = null;
    super.refuse(errors);
  }

  attributeChangedCallback() {
    this.#controls?.render();
    this.#update();
  }

  rendered() {
    this.#update();
    this.#source.open(this.fill?.data.source ?? null);
  }

  #update() {
    for (const card of this.shadowRoot.querySelectorAll('mu-card')) card[UPDATE_CONTROL_DISPLAY]?.();
  }

  // The collapse controls act on the cards of a fill. A grid with a source changes its cards with each view.
  check(data) {
    return data.source && data.collapse_controls ? ['data.collapse_controls: a card grid with a source has no collapse controls'] : [];
  }

  state(data) {
    if (data.source) return 'loading';
    return data.cards.length ? 'default' : 'empty';
  }

  #label(name) {
    const data = this.fill?.data;
    const index = data?.source?.columns.indexOf(name) ?? -1;
    return index < 0 ? name : data.labels[index];
  }

  #card(item, context) {
    const card = document.createElement('mu-card');
    if (context) card[BOUND_CONTEXT] = context;
    card[CARD_MESSAGE_ACTOR] = this[CARD_MESSAGE_ACTOR];
    card.setAttribute('exportparts', 'title: card-title, status: card-status, toggle: card-toggle, tooltip: card-tooltip');
    card.actor = this.actor;
    card.fill = this.fill.slots ? { ...item, slots: this.fill.slots } : item;
    return el('li', {}, card);
  }

  // Each card keeps its element and its state. The next update finds the grid by the bindings that it shows now.
  [REBIND](context) {
    this[BOUND_CONTEXT] = context;
    this[BOUND_VALUES] = resolveBindings(this.fill, CONTRACTS, context).bound;
    for (const card of this.#list?.querySelectorAll('mu-card') ?? []) if (card[BOUND_CONTEXT]) card[REBIND](context);
  }

  #renderSource(data) {
    this.#list = el('ul', { 'aria-label': data.label, part: 'list' });
    this.#empty = el('p', { class: 'empty', part: 'empty' }, t('table.none_filter'));
    this.#empty.hidden = true;
    return [this.#source.bar, this.#list, this.#empty, this.#source.status];
  }

  // Each row of the view is a card. A text that is longer than the field of the card is cut, with an ellipsis.
  #waitSource() {
    if (!this.#list) return;
    this.#list.replaceChildren();
    this.#list.hidden = true;
    this.#empty.hidden = true;
    this.dataset.state = 'loading';
  }

  #showSource(result) {
    if (!this.#list || !this.fill) return;
    const data = this.fill.data;
    const [title, ...names] = data.source.columns;
    const card = CONTRACTS.card.version;
    const fact = CONTRACTS.fact.version;
    this.#list.replaceChildren(...result.rows.map((row) => this.#card({ component: 'card', version: card, data: {
      title: cut(this.#source.text(title, row[title]) || t('common.no_value'), 120),
      ...(names.length ? { facts: names.map((name, index) => ({ component: 'fact', version: fact, data: {
        label: data.labels[index + 1], value: cut(this.#source.text(name, row[name]) || t('common.no_value'), 200) } })) } : {}),
    } })));
    this.#list.hidden = result.rows.length === 0;
    this.#empty.hidden = result.rows.length > 0;
    this.dataset.state = result.rows.length ? 'default' : 'empty';
    this.#update();
  }

  // An empty grid shows only the empty text, and no empty list.
  render(data) {
    this.#controls?.dismiss();
    this.#controls = null;
    this.#list = null;
    if (data.source) return this.#renderSource(data);
    if (data.cards.length === 0) return [el('p', { class: 'empty', part: 'empty' }, t('card.none'))];
    const list = el('ul', { 'aria-label': data.label, part: 'list' });
    this.#list = list;
    // A nested card takes the slots and the actor of the grid, so each card shows them. With bound values, it also takes
    // the context of the grid and the fill with the name of each binding. Thus it shows the full binding and the model
    // text caption. A card of a source row has no context, because the page gives its texts.
    for (const item of this.fill.data.cards) list.append(this.#card(item, this[BOUND_CONTEXT]));
    if (!data.collapse_controls) return [list];
    const controls = el('div', { class: 'collapse-controls', role: 'group', 'aria-label': t('card.controls', { label: data.label }) });
    const expand = el('button', { type: 'button', part: 'expand-all', 'aria-label': t('card.expand_all') });
    const collapse = el('button', { type: 'button', part: 'collapse-all', 'aria-label': t('card.collapse_all') });
    const setCollapsed = (value) => {
      for (const card of list.querySelectorAll('mu-card')) card.collapsed = value;
    };
    expand.addEventListener('click', () => setCollapsed(false));
    collapse.addEventListener('click', () => setCollapsed(true));
    controls.append(expand, collapse);
    const tooltip = el('span', { part: 'tooltip', 'aria-hidden': 'true' });
    this.#controls = compactControls(this, controls, tooltip, [
      { button: expand, label: t('card.expand_all'), graphic: controlIcon('expand-all') },
      { button: collapse, label: t('card.collapse_all'), graphic: controlIcon('collapse-all') },
    ]);
    return [controls, list];
  }
}

function fieldTag(name) {
  return registeredTag(name) ?? FIELDS[name]?.[0];
}

function fieldEnabled({ data, node }) {
  return !data.disabled && !node.disabled;
}

// The description of a field: its source kind and its state.
function describeField(node, text) {
  if (text) node.setAttribute('aria-description', text);
  else node.removeAttribute('aria-description');
  node[FIELD_STATE_DESCRIPTION]?.(text);
}

function sameFieldValue(first, second) {
  return first === second || sameRichTextValue(first, second) || sameTypedData(first, second) || (Array.isArray(first) && Array.isArray(second)
    && first.length === second.length && first.every((value, index) => value === second[index]));
}

// The application gives the kind of each quantity field and the fields that permit "I do not know" (catalog/README.md,
// "Typed values"). A fill must show the same kind and the same permission, so a model cannot change the currency of
// an amount or offer an answer that the page does not permit. Gives the first error, or ''.
const QUANTITY_KIND_KEYS = Object.freeze(['kind', 'currency', 'unit', 'decimals', 'minimum', 'maximum']);
function typedFieldError(fields, action, where) {
  const quantities = action.quantities ?? {};
  const unknown = action.unknown ?? {};
  const seen = new Set();
  for (const { component, data } of fields) {
    if (component === 'quantity-field') {
      const kind = Object.hasOwn(quantities, data.name) ? quantities[data.name] : null;
      if (!kind || QUANTITY_KIND_KEYS.some((key) => data[key] !== kind[key])) {
        return `${where}: the kind of the field ${data.name} is not the kind of the application`;
      }
      seen.add(data.name);
    }
    if (Boolean(data.unknown) !== Object.hasOwn(unknown, data.name)) {
      return `${where}: the answer I do not know of the field ${data.name} is not the rule of the application`;
    }
  }
  const extra = Object.keys(quantities).find((name) => !seen.has(name));
  return extra ? `${where}: the kind of the application for ${extra} needs a quantity field` : '';
}

// Each repeated group of a form agrees with the declaration of the page (catalog/README.md, "Repeated groups"):
// the item label, the limits, the fields of an item with their labels, their kinds and "I do not know". With bound
// items, each item of the fill has a bound ID (rule 9), because the form shows a position and not the ID.
function groupFieldError(fields, action, where) {
  const groups = action.groups ?? {};
  const seen = new Set();
  for (const { component, data } of fields) {
    if (component !== 'field-group') continue;
    const group = Object.hasOwn(groups, data.name) ? groups[data.name] : null;
    if (!group || data.item_label !== group.item_label || data.minimum !== group.minimum || data.maximum !== group.maximum) {
      return `${where}: the group ${data.name} is not the group of the application`;
    }
    if (data.fields.length !== Object.keys(group.fields).length
      || data.fields.some(({ data: field }) => !Object.hasOwn(group.fields, field.name) || field.label !== group.fields[field.name])) {
      return `${where}: the fields of the group ${data.name} are not the fields of the application`;
    }
    const kind = typedFieldError(data.fields, group, `${where}: the group ${data.name}`);
    if (kind) return kind;
    const unbound = group.items ? (data.items ?? []).find(({ data: item }) => !group.items.includes(item.id)) : null;
    if (unbound) return `${where}: the item ${unbound.data.id} of the group ${data.name} is not an item of the application`;
    seen.add(data.name);
  }
  const extra = Object.keys(groups).find((name) => !seen.has(name));
  return extra ? `${where}: the group of the application for ${extra} needs a field group` : '';
}

// The value of a field from the data of its fill. A typed field gives a typed value (src/primitives/typed-fields.js).
const fieldValueOf = (component, data) => FIELDS[component]?.[1].fillValue?.(data) ?? data.value ?? '';

// True for a value that gives no answer.
const emptyAnswer = (value) => value === '' || value === null || value === undefined || value.state === 'unanswered'
  || (Array.isArray(value) && value.length === 0);

// The answer of a question as one text. A formatted text and a group of fields have no short text.
function answerText(component, value, data, unknown) {
  if (emptyAnswer(value)) return t('question.none');
  const element = FIELDS[component]?.[1];
  if (element?.textOf) return element.textOf(value, data, unknown);
  if (typeof value === 'boolean') return value ? t('field.on') : t('field.off');
  if (['range-field', 'date-range-field'].includes(component) && Array.isArray(value)) return t('question.range', { low: value[0], high: value[1] });
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value.join(', ');
  if (typeof value === 'object') return t('question.answered');
  return String(value);
}

// The same field contract checks the base value that the page gives with a mark.
function fieldBaseData(field, element, value) {
  if (element.dataOf) return element.dataOf(field.data, value);
  if (field.component === 'field-group') {
    if (value?.kind !== 'group' || value.items.length < field.data.minimum || value.items.length > field.data.maximum) return null;
    const items = [];
    for (const item of value.items) {
      if (Object.keys(item.fields).length !== field.data.fields.length) return null;
      const fields = [];
      for (const member of field.data.fields) {
        if (!Object.hasOwn(item.fields, member.data.name)) return null;
        const data = fieldBaseData(member, FIELDS[member.component][1], item.fields[member.data.name]);
        if (!data) return null;
        fields.push({ ...member, data });
      }
      items.push({ component: 'group-item', version: CONTRACTS['group-item'].version, data: { id: item.id, fields } });
    }
    return { ...field.data, items };
  }
  const data = { ...field.data };
  if (value === '') delete data.value;
  else data.value = value;
  return data;
}

// A base value of the page as { value, data }, or null if the contract of the field does not accept it.
function baseOf(field, element, value) {
  if (!isActionValue(value)) return null;
  const copy = copyActionValue(value);
  const data = fieldBaseData(field, element, copy);
  return !data || fillErrors({ ...field, data }, CONTRACTS).length || element.rules?.(data)?.length ? null : { value: copy, data };
}

function markedBaseValue(field, element, value) {
  const base = baseOf(field, element, value);
  if (!base) throw new TypeError('mark: the base value is invalid');
  return base.value;
}

// The entries of an update { name: { value, revision } } for a form, as { errors, entries }. fieldOf(name) gives
// { fill, element, editable } of a field, or null. more(name, base) gives a further error or ''.
function readUpdate(values, fieldOf, more) {
  const given = updateEntries(values);
  if (!given) return { errors: ['the values must be an object'] };
  const errors = [];
  const entries = [];
  for (const [name, entry] of given) {
    const field = fieldOf(name);
    const problem = field ? updateError(entry, field.editable) : 'the form has no field with this name';
    const base = problem ? null : baseOf(field.fill, field.element, entry.value);
    const error = problem || (base ? more(name, base) : 'the value does not agree with the contract of the field');
    if (error) errors.push(`${name}: ${error}`);
    else entries.push({ name, ...base, source: entry.source, token: Object.hasOwn(entry, 'revision') ? { base_revision: entry.revision } : {} });
  }
  return { errors, entries };
}

function markedBaseText(field, element, value, unknown, unknownMembers = {}) {
  if (element.textOf) return element.textOf(value, field.data, unknown);
  if (field.component === 'rich-text-field') return (value && richLines(value).map(lineText).join('\n')) || t('question.none');
  if (field.component === 'field-group') {
    return value.items.map((item) => field.data.fields.map((member) => member.data.label + ': '
      + answerText(member.component, item.fields[member.data.name], member.data, unknownMembers[member.data.name] ?? unknown)).join(', ')).join('\n')
      || t('question.none');
  }
  return answerText(field.component, value, field.data, unknown);
}

// The state of a question for the thread: open, pending, answered or skipped. Null for a form with no question.
export const QUESTION_STATE = Symbol('state of a question');
// Moves the focus to the open question, or to the control that changes the answer.
export const FOCUS_QUESTION = Symbol('focus of a question');

export class MuEditableForm extends ActionElement {
  static component = 'editable-form';
  static labelField = 'submit_label';
  static styles = [CARD_CSS, ACTION_CSS, REFERENCE_CSS, ACTION_RESULT_CSS, FLOATING_TOOLTIP_CSS, CHOICES_CSS, BOUND_CSS, sheet(`
    :host { display: block; }
    form { display: flex; flex-direction: column; gap: var(--mu-space-3); }
    /* A single-line field takes the width of its value, not the width of the form. */
    :is(form, .question) > :is(mu-field, mu-select-field, mu-number-field, mu-date-field, mu-time-field, mu-date-time-field,
      mu-date-range-field, mu-choice-field, mu-multi-choice-field, mu-range-field, mu-quantity-field, mu-yes-no-field) {
      max-inline-size: var(--mu-size-field);
    }
    /* A compact form has a thin line between two questions in place of a box and a gap. */
    .question { padding-block: var(--mu-space-2); }
    .question + .question { border-block-start: 1px solid ${EDGE}; }
    .question > :is(mu-choice-field, mu-yes-no-field) { max-inline-size: none; }
    /* One question: the question with its controls, or one line with the answer. */
    .ask [part="answer"] { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-1) var(--mu-space-2); margin: 0; overflow-wrap: anywhere; }
    .ask [part="answer"] strong { font-weight: var(--mu-type-weight-strong); }
    .ask [part="answer-state"] { color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
    .ask [part="proposal"] { display: grid; gap: var(--mu-space-1); padding: var(--mu-space-2); border: 1px dashed var(--mu-color-border);
      border-radius: var(--mu-radius-1); overflow-wrap: anywhere; }
    .ask [part="proposal"] p { margin: 0; }
    .ask [part="proposal"] .by { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    .ask .buttons { display: flex; flex-wrap: wrap; gap: var(--mu-space-2); }
    .ask .quiet { background: transparent; color: var(--mu-color-text); border-color: var(--mu-color-border); }
    /* The message around the question has the frame. An empty status stays in the accessibility tree and takes no space. */
    form.ask { background: transparent; border: 0; padding: 0; box-shadow: none; }
    .ask .submit-row > .result { display: contents; }
    .ask .status:empty { position: absolute; }
    .ask [part="proposal"] p:not(.by) { font-weight: var(--mu-type-weight-strong); }
    .ask .about { margin: 0; font: var(--mu-type-caption); color: var(--mu-color-text-muted); overflow-wrap: anywhere; }
    .ask [part="proposal"][data-state="none"] { position: absolute; padding: 0; border: 0; }
    .ask [hidden] { display: none; }
    .ask .short { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
    .field-error { display: block; color: var(--mu-color-danger); overflow-wrap: anywhere; }
    .field-mark { font: var(--mu-type-caption); font-weight: var(--mu-type-weight-strong); white-space: pre-wrap; overflow-wrap: anywhere; }
    .field-mark[hidden], .source[hidden] { display: none; }
    .source { font: var(--mu-type-caption); color: var(--mu-color-text-muted); overflow-wrap: anywhere; }
    .field-announcement { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
    /* An empty confirm area and an empty error take no space, so the card ends below the save row.
       The empty error stays in the accessibility tree, because it is a live region. */
    .confirm-area:empty { display: none; }
    .field-error:empty { margin-block-start: calc(-1 * var(--mu-space-3)); }
    @media (forced-colors: active) { .field-error { color: CanvasText; } }
  `)];

  static observedAttributes = [CONTROL_DISPLAY];
  #fields = [];
  #sent = null;
  #sentValues = null;
  // The edit types of the request, to find a type that the person changed while the request was pending.
  #sentTypes = null;
  #fieldAnnouncement = null;
  #error = null;
  #controls = null;
  #submitButton = null;
  #submitLabel = '';
  #tooltip = null;
  // The nodes of a form that shows one question, or null.
  #question = null;
  // The value of the question in the fill, as the controls show it.
  #given = undefined;
  // The last answer with a good receipt, or the value that the binding states as saved. Undefined for none.
  #saved = undefined;
  // True after the person opens the question again, until the next request.
  #editing = false;
  #skipped = false;
  // The label and the text of the answer in the pending request, or null. A new fill can show a different value.
  #pending = null;
  // The proposed answer that the page gave: { value, actor, data }, or null.
  #proposal = null;
  #order = new UpdateOrder();
  #sources = new ValueSources(sameFieldValue);
  // The newest update of each pending field, by field name, until the receipt or the cancel.
  #held = new Map();

  [PERSON]() {
    super[PERSON]();
    this.#order.reset();
    this.#sources.bind([]);
    this.#held.clear();
  }

  connectedCallback() {
    super.connectedCallback();
    this[UPDATE_CONTROL_DISPLAY]();
  }

  disconnectedCallback() {
    this.#controls?.dismiss();
    this.dismissSteps();
  }

  attributeChangedCallback() {
    this[UPDATE_CONTROL_DISPLAY]();
  }

  refuse(errors) {
    this.#controls?.dismiss();
    this.#controls = null;
    this.#submitButton = null;
    this.#question = null;
    this.#proposal = null;
    this.#held.clear();
    super.refuse(errors);
  }

  [UPDATE_CONTROL_DISPLAY]() {
    this.#controls?.render();
    this.refreshSteps();
  }

  rebound() {
    this.#sentValues = null;
    this.#settle();
    this.#sources.bind(Object.entries(this.action.sources ?? {}));
    for (const field of this.#fields) {
      this.#sources.start(field.data.name, field.next ? field.next.value : field.baseValue);
      // The tokens of the new binding are newer than the tokens of each update.
      field.token = null;
      field.pageState = 'base';
      field.baseChanged = undefined;
      field.refusal = null;
    }
    super.rebound();
    this.#paintFields();
    this.#showSubmit();
    if (this.#question) this.#saved = this.#stated();
  }

  // The value of the fill, if the binding states that the API saved it. A fill alone cannot state it.
  #stated() {
    return this.action.saved && !emptyAnswer(this.#given) ? this.#given : undefined;
  }

  // The binding can ask for an icon display of the save control. The submit label stays the name of the button
  // and shows as its tooltip. A new binding changes the control in place, so the edits of the person stay.
  #showSubmit() {
    const submit = this.#submitButton;
    if (!submit) return;
    const { icon: name, display } = this.action;
    this.#controls?.dismiss();
    this.#controls = null;
    (this.#tooltip?.closest('.tooltip-fallback') ?? this.#tooltip)?.remove();
    this.#tooltip = null;
    for (const key of ['data-icon', 'data-control-display', 'aria-label']) submit.removeAttribute(key);
    const graphic = name && (display === 'icon' || display === 'both') ? icon(this.action.icon) : null;
    // The display both shows the icon and the label, the same as an action button.
    if (display !== 'icon' || !name) {
      if (display === 'both' && graphic) submit.setAttribute('data-icon', name);
      submit.replaceChildren(...(display === 'both' && graphic ? [graphic] : []), this.#submitLabel);
      return;
    }
    submit.setAttribute('data-icon', name);
    submit.setAttribute('aria-label', this.#submitLabel);
    this.#tooltip = el('span', { part: 'tooltip', 'aria-hidden': 'true' });
    this.#controls = compactControls(this, submit.parentElement, this.#tooltip,
      [{ button: submit, label: this.#submitLabel, graphic, keepIcon: true }]);
  }

  // A change of a value or of an edit type after the request makes the data new.
  stale() {
    const values = this.values();
    return Object.values(values).some((value) => !isActionValue(value)) || this.#snapshot(values) !== this.#sent;
  }

  #snapshot(values) {
    const types = this.#fields.filter(fieldEnabled).map(({ node }) => {
      if (Array.isArray(node.editState)) return node.editState.map((type) => (isEditType(type) ? type : null));
      const type = node.editType;
      return isEditType(type) ? type : null;
    });
    return JSON.stringify([values, types]);
  }

  // A form also needs a unique name for each field, so that the values have keys.
  check(data) {
    const errors = super.check(data);
    if (errors.length) return errors;
    // The application gives the title. The title names the target of the bound arguments, so a fill cannot
    // show one target while the request changes a different target.
    const title = this.action.title;
    if (title !== null && data.title !== title) return ['data.title: the title is not the title of the application'];
    // The application labels of the fields tell what the request does. A form with no field that a person can
    // edit sends no such value, because the form does not send a disabled field.
    if (data.question && data.fields.length !== 1) return ['data.fields: a question shows exactly one field'];
    if (!data.fields.some((item) => !item.data.disabled)) return ['data.fields: the form needs at least one field that a person can edit'];
    // A field can give a value or a range that do not agree. The form refuses the fill, as the field does.
    for (const [index, item] of data.fields.entries()) {
      if (CONTRACTS[item.component]?.field !== true) return [`data.fields[${index}].component: must be a field`];
      const tag = fieldTag(item.component);
      if (!tag) return [`data.fields[${index}].component: must be a field`];
      const element = FIELDS[item.component]?.[1] ?? globalThis.customElements?.get(tag);
      const errors = element?.rules?.(item.data);
      if (errors?.length) return [`data.fields[${index}].${errors[0]}`];
    }
    const names = data.fields.map((item) => item.data.name);
    if (!names.every((name) => typeof name === 'string' && FIELD_NAME.test(name))) return ['data.fields: each field needs a name'];
    if (new Set(names).size !== names.length) return ['data.fields: the field names must be unique'];
    // The application gives the names that a request can carry, and the label of each name.
    // A fill cannot add a different argument or show a different meaning for an argument.
    const editable = this.action.editable;
    if (!editable) return [];
    const other = names.find((name) => !Object.hasOwn(editable, name));
    if (other) return [`data.fields: the application does not accept the field ${other}`];
    const relabeled = data.fields.find((item) => item.data.label !== editable[item.data.name]);
    if (relabeled) return [`data.fields: the label of the field ${relabeled.data.name} is not the label of the application`];
    // The application uses the bound zone to read the local date and time. The fill must show the same zone.
    const timeZones = this.action.timeZones;
    const dateTimes = new Set();
    for (const { data: field } of data.fields) {
      if (!Object.hasOwn(field, 'time_zone')) continue;
      if (field.time_zone !== timeZones[field.name]) {
        return [`data.fields: the time zone of the field ${field.name} is not the time zone of the application`];
      }
      dateTimes.add(field.name);
    }
    const extraZone = Object.keys(timeZones).find((name) => !dateTimes.has(name));
    if (extraZone) return [`data.fields: the time zone of the application for ${extraZone} needs a date and time field`];
    // The application gives the typed names, so a fill cannot remove the type of an edit or add one.
    const typed = this.action.typed;
    const retyped = data.fields.find((item) => Boolean(item.data.typed) !== typed.includes(item.data.name));
    if (retyped) return [`data.fields: the edit type of the field ${retyped.data.name} is not the rule of the application`];
    const kind = typedFieldError(data.fields, this.action, 'data.fields') || groupFieldError(data.fields, this.action, 'data.fields');
    return kind ? [kind] : [];
  }

  // A person cannot edit a disabled field, so its value does not go in the request.
  values() {
    if (!this.fill) return {};
    return Object.fromEntries(this.#fields.filter(fieldEnabled).map(({ data, node }) => {
      const value = node.value;
      return [data.name, isActionValue(value) ? copyActionValue(value) : value];
    }));
  }

  #showError(message, node, method) {
    const field = this.#fields.find((item) => item.node === node);
    if (field) {
      field.reason = message;
      this.#paintField(field);
    }
    this.#error.textContent = '';
    if (method && typeof node[method] === 'function') node[method]();
    else {
      setText(this.#error, message);
      node?.focus();
    }
  }

  // The page marks a field of this form. The page cannot set a person's draft or a receipt state.
  mark(name, state, newValue) {
    pageFieldState(state);
    const field = this.fill && this.#fields.find((item) => item.data.name === name);
    if (!field || !fieldEnabled(field) || field.data.read_only) throw new TypeError('mark: the name must be an editable field');
    const before = field.description;
    if (state === 'base-changed') {
      if (sameFieldValue(field.baseValue, field.node.value)) throw new TypeError('mark: base-changed needs a draft');
      field.baseChanged = markedBaseValue(field.fill, field.node.constructor, newValue);
    } else if (newValue !== undefined) {
      throw new TypeError('mark: only base-changed takes a new value');
    } else {
      field.pageState = state;
      if (state === 'base') field.baseChanged = undefined;
    }
    const observation = state === 'base-changed' ? beginUIObservation(this, 'interaction') : undefined;
    this.#paintField(field);
    observation?.(state);
    if (field.description !== before) setText(this.#fieldAnnouncement, field.data.label, '. ',
      field.description || t('field.state_base'));
  }

  #paintField(field) {
    if (!this.fill) return;
    const { node, data, stateMarker, baseMarker, sourceMarker } = field;
    const value = node.value;
    const source = this.#sources.of(data.name, value);
    sourceMarker.hidden = !source;
    setText(sourceMarker, source);
    field.bound?.paint(value);
    const origin = [field.bound?.text, source].filter(Boolean).join(' ');
    if (!fieldEnabled(field) || data.read_only) {
      describeField(node, origin);
      return;
    }
    const draft = !sameFieldValue(value, field.baseValue);
    const pending = this.action.state === 'pending' && this.#sentValues && Object.hasOwn(this.#sentValues, data.name)
      && sameFieldValue(this.#sentValues[data.name], value);
    const invalid = field.reason || (field.touched && node.validationMessage);
    const local = localFieldState({ pending, stalled: canRetry(this.action.wait), invalid,
      refused: field.refusal !== null, draft });
    const pageState = this.#question && this.#proposal ? 'proposed' : field.pageState;
    const state = fieldState(local, pageState);
    const observation = beginFieldObservation(this, node.dataset.fieldState, state);
    const key = fieldStateKey[state];
    const label = key ? t(key) : '';
    const reason = state === 'invalid' ? invalid : state === 'stalled' ? kitMessage(this.action.message)
      : state === 'refused' ? field.refusal : '';
    const changed = field.next ? field.next.value : field.baseChanged;
    const baseText = changed === undefined ? '' : markedBaseText(field.fill, node.constructor, changed,
      node.unknownLabel || t('field.unknown'), node.unknownLabels);
    const base = changed === undefined ? '' : t('field.state_now', { value: baseText });
    const baseLabel = base ? t('field.state_base_changed') : '';
    const description = [label, reason, baseLabel, base].filter(Boolean).join(' ');
    node.dataset.fieldState = state;
    field.description = description;
    const described = [origin, description].filter(Boolean).join(' ');
    describeField(node, described);
    stateMarker.hidden = !label || Boolean(this.#question && state === 'pending');
    setText(stateMarker, label, ...(reason ? [': ', reason] : []));
    baseMarker.hidden = !baseLabel;
    setText(baseMarker, baseLabel, baseLabel ? ' ' : '', base);
    if (field.next && !this.#waits(data.name)) field.choices.show(data.label, baseText);
    else field.choices.hide();
    if (this.#question) {
      const change = this.#question.change;
      const ids = ['question-answer', 'question-state'];
      if (label) ids.push('question-field-state');
      if (baseLabel) ids.push('question-base-changed');
      change.setAttribute('aria-describedby', ids.join(' '));
      if (source) ids.push('question-source');
      if (described) change.setAttribute('aria-description', described);
      else change.removeAttribute('aria-description');
    }
    observation?.(state);
  }

  #paintFields() {
    for (const field of this.#fields) this.#paintField(field);
  }

  // True while the request with the value of the field waits for its receipt.
  #waits(name) {
    return this.action.state === 'pending' && this.#sentValues !== null && Object.hasOwn(this.#sentValues, name);
  }

  // New values of the page for a mounted form, as { name: { value, revision } }, with the edits of the person kept
  // (catalog/README.md, "Updates of a mounted form"). Returns the errors.
  update(values, sequence) {
    return this.#order.run(this, sequence, () => {
      if (!this.fill) return { errors: ['the form has no fill'] };
      const fields = new Map(this.#fields.map((field) => [field.data.name, field]));
      const read = readUpdate(values, (name) => {
        const field = fields.get(name);
        return field ? { fill: field.fill, element: field.node.constructor, editable: fieldEnabled(field) && !field.data.read_only } : null;
      }, (name, { value }) => {
        // As in a fill, each item of a group with bound items has a bound ID. A request with a different ID cannot go out.
        const groups = this.action.groups ?? {};
        const bound = Object.hasOwn(groups, name) ? groups[name].items : null;
        const unbound = bound ? value.items.find(({ id }) => !bound.includes(id)) : null;
        return unbound ? `the item ${unbound.id} is not an item of the application` : '';
      });
      if (read.errors.length) return read;
      // A control can change the value when it shows it, for example CRLF to LF in a text area. The base is the shown value.
      for (const entry of read.entries) {
        const { value } = this.#make({ ...fields.get(entry.name).shown, data: entry.data });
        if (isActionValue(value)) entry.value = copyActionValue(value);
      }
      return read;
    }, (entries) => this.#apply(entries));
  }

  #apply(entries) {
    const now = [];
    for (const entry of entries) {
      if (this.#waits(entry.name)) this.#held.set(entry.name, entry);
      else now.push(entry);
    }
    const changed = now.filter((entry) => this.#rebase(entry));
    if (changed.length) this.endConfirm();
    if (this.#question) this.#showQuestion();
    else this.#paintFields();
    this.#announceNext(changed);
    return now.length < entries.length;
  }

  // New bound values are an update of the fields that show them. The edits of the person stay.
  [REBIND](context) {
    const next = rebindValues(this, context);
    this.#apply(this.#fields.flatMap((field, index) => {
      const binding = next.get(`data.fields[${index}].data.value`);
      if (!field.bound || field.bound.binding === binding) return [];
      field.bound.rebind(binding);
      const { value } = field.bound;
      return [{ name: field.data.name, value, data: { ...field.data, value }, token: sameFieldValue(value, field.baseValue) ? field.token : {} }];
    }));
  }

  // Tells each field that got the two choices.
  #announceNext(entries) {
    const open = this.#fields.filter((field) => field.next && entries.some(({ name }) => name === field.data.name));
    if (open.length) setText(this.#fieldAnnouncement, ...open.flatMap((field) => [field.data.label, '. ', field.description, ' ']));
  }

  // The updates that waited for the receipt. sent has the values that the receipt confirmed, or is null.
  #settle(sent = null) {
    if (!this.#held.size) return;
    const observation = beginUIObservation(this, 'update');
    const entries = [...this.#held.values()];
    this.#held.clear();
    for (const entry of entries) {
      this.#rebase(entry);
      // The kit cannot know if this value is older than the value that the receipt confirmed.
      if (sent && !sameFieldValue(sent[entry.name], entry.value)) this.#fieldOf(entry.name).pageState = 'stale';
    }
    this.#paintFields();
    this.#announceNext(entries);
    observation?.('applied');
  }

  #fieldOf(name) {
    return this.#fields.find((field) => field.data.name === name);
  }

  // Gives one field its new value and token. Returns true if the person sees a change.
  #rebase({ name, value, data, token, source }) {
    const field = this.#fieldOf(name);
    this.#sources.set(name, value, source);
    const current = field.node.value;
    const draft = field.start !== null || !sameFieldValue(field.baseValue, current);
    field.token = token;
    field.pageState = 'base';
    field.baseChanged = undefined;
    if (!draft || sameFieldValue(value, current)) return this.#adopt(field, { value, data });
    const before = field.next;
    if (sameFieldValue(value, field.baseValue)) {
      // A good receipt can leave an earlier old value, for example after a change of only the edit type. The update gives the newer one.
      if (data.typed && !sameFieldValue(value, field.initial)) {
        field.node[REBASE]?.(value);
        field.initial = value;
      }
      field.start = this.#revision(field);
      field.next = null;
      return before !== null;
    }
    field.next = { value, data };
    return !before || !sameFieldValue(before.value, value);
  }

  // The field shows the new value with no edit. Returns true if the shown value changed.
  #adopt(field, { value, data }) {
    const { node } = field;
    const same = sameFieldValue(node.value, value);
    if (!same || field.start !== null) {
      field.refusal = null;
      field.reason = '';
      field.touched = false;
    }
    if (same && node[REBASE]) node[REBASE](value);
    else {
      const back = heldFocus(node);
      node.fill = { ...field.shown, data };
      back?.();
    }
    this.#start(field, value);
    field.start = null;
    return !same;
  }

  // The next edit of the field, or its edit that stays, starts from this value.
  #start(field, value) {
    field.baseValue = value;
    field.bound?.base(value);
    if (field.data.typed) field.initial = value;
    field.next = null;
    field.baseChanged = undefined;
    if (!this.#question) return;
    this.#given = emptyAnswer(value) ? undefined : value;
    this.#saved = this.#saved === undefined ? this.#stated() : this.#given;
    if (this.#given !== undefined) this.#skipped = false;
  }

  // The choice of the person after the base value of a draft changed.
  #choose(field, keep) {
    const { next, node } = field;
    if (!next || this.#waits(field.data.name)) return;
    if (keep) {
      node[REBASE]?.(next.value);
      this.#start(field, next.value);
      field.start = this.#revision(field);
      field.refusal = null;
      field.reason = '';
    } else {
      this.#adopt(field, next);
      this.#editing = false;
    }
    this.#error.textContent = '';
    this.reopen();
    if (this.#question) this.#showQuestion();
    else this.#paintFields();
    if (this.#question) this[FOCUS_QUESTION]();
    else node.focus();
  }

  // The element of one field of the fill.
  #make(given) {
    const node = document.createElement(fieldTag(given.component));
    const { name } = given.data;
    node.actor = this.actor;
    // The page gives the text of the answer "I do not know".
    const { unknown, groups } = this.action;
    if (unknown && Object.hasOwn(unknown, name)) node.unknownLabel = unknown[name];
    if (groups && Object.hasOwn(groups, name)) node.unknownLabels = groups[name].unknown;
    if (this.fill.data.compact || this.fill.data.question) node[COMPACT] = true;
    node.fill = given;
    return node;
  }

  receipt(value) {
    const sent = this.#sentValues;
    const accepted = super.receipt(value);
    if (!accepted) return false;
    this.#sentValues = null;
    if (sent) for (const field of this.#fields) {
      if (!Object.hasOwn(sent, field.data.name)) continue;
      const acknowledged = sent[field.data.name];
      const current = sameFieldValue(field.node.value, acknowledged);
      if (this.action.state === 'error') {
        if (current) field.refusal = this.action.refusalOf(field.data.name);
      } else {
        field.baseValue = acknowledged;
        field.bound?.base(acknowledged);
        this.#sources.fill(field.data.name, acknowledged);
        // The same value with a new edit type is still an edit, and the next request sends it.
        if (!current || JSON.stringify(field.node.editState ?? field.node.editType) === this.#sentTypes.get(field)) this.#acknowledge(field, acknowledged);
        if (current) {
          field.start = null;
          field.pageState = 'base';
          field.baseChanged = undefined;
          field.next = null;
          field.refusal = null;
          field.reason = '';
          field.touched = false;
        }
      }
    }
    this.#settle(this.action.state === 'error' ? null : sent);
    this.#paintFields();
    // Without a field list, the focus stays where it is.
    if (this.action.fieldRefusals) this.#fields.find((field) => field.refusal !== null)?.node.focus();
    return true;
  }

  canceled() {
    this.#sentValues = null;
    this.#settle();
  }

  // The value of a good receipt is the old value of the next typed edit. A group with a new item that the binding does not
  // list keeps its earlier value, because no edit can change an item that the application does not bind.
  #acknowledge(field, value) {
    if (!field.data.typed) return;
    const bound = this.action.groups?.[field.data.name]?.items;
    if (bound && !value.items.every(({ id }) => bound.includes(id))) return;
    field.initial = value;
    field.node[REBASE]?.(value);
  }

  // A proposed answer to the question: { value, actor }, or null. Only page code gives it. The element shows it in its own
  // box with the name of its actor, and it never shows as the answer of the person. A direct answer, a new fill and a
  // request remove it. Throws a TypeError for a proposal that is not valid.
  get proposal() {
    return this.#proposal ? { value: copyActionValue(this.#proposal.value), actor: { ...this.#proposal.actor } } : null;
  }

  set proposal(given) {
    if (given === null) {
      this.#proposal = null;
      this.#showQuestion();
      return;
    }
    if (!this.#question || !this.fill) throw new TypeError('proposal: the form shows no question');
    if (typeof given !== 'object' || Array.isArray(given)) throw new TypeError('proposal: must be an object or null');
    const { value, actor } = given;
    if (actor === null || actorErrors(actor).length) throw new TypeError('proposal: the actor ' + (actorErrors(actor)[0] ?? 'must be an object'));
    if (actor.type === 'human') throw new TypeError('proposal: the actor must be an agent or a system');
    if (!isActionValue(value) || emptyAnswer(value)) throw new TypeError('proposal: the value is not an answer');
    const [{ component, data: field, fill: { version } }] = this.#fields;
    const element = FIELDS[component]?.[1];
    // The person must read the whole answer before the confirmation. A formatted text has no short text to show.
    if (!element || !(element.prototype instanceof FieldElement) || component === 'rich-text-field') throw new TypeError(`proposal: a question with ${component} takes no proposal`);
    const copy = copyActionValue(value);
    const data = element.dataOf ? element.dataOf(field, copy) : { ...field, value: copy };
    if (!data) throw new TypeError('proposal: the value does not agree with the kind of the field');
    const errors = [...fillErrors({ component, version, data }, CONTRACTS), ...element.rules(data)];
    if (errors.length) throw new TypeError(`proposal: ${errors[0]}`);
    // A text control removes these characters, so the request would not have the text that the person confirmed.
    if ((component === 'field' && /[\r\n]/.test(copy)) || (component === 'long-text-field' && copy.includes('\r'))) {
      throw new TypeError('proposal: the value has a line break that the field cannot keep');
    }
    // The person already sent an answer, so a late proposal shows nothing.
    if (this.dataset.state === 'pending') return;
    this.#proposal = Object.freeze({ value: copy, data, actor: Object.freeze({ type: actor.type, id: actor.id,
      ...(Object.hasOwn(actor, 'name') ? { name: actor.name } : {}) }) });
    this.#showQuestion();
  }

  get [QUESTION_STATE]() {
    if (!this.#question || !this.fill) return null;
    if (this.dataset.state === 'pending') return 'pending';
    if (this.#question.line.hidden) return 'open';
    return this.#skipped ? 'skipped' : 'answered';
  }

  [FOCUS_QUESTION]() {
    if (!this.#question) return;
    if (this.#question.line.hidden) this.#fields[0].node.focus();
    else this.#question.change.focus();
  }

  focusControl(control) {
    if (this.#question && !this.#question.line.hidden) this.#question.change.focus();
    else super.focusControl(control);
  }

  // The line shows after a request, after a good receipt and after a skip. An open question shows its controls.
  updated(state, words, message) {
    if (!this.#question) {
      this.#paintFields();
      return;
    }
    if (state === 'pending') {
      this.#editing = false;
      this.#skipped = false;
      this.#proposal = null;
    } else this.#pending = null;
    if (state === 'done') this.#saved = this.values()[this.#fields[0].data.name];
    // The line says that the answer is saved, so the same state shows only to a screen reader.
    this.#question.status.classList.toggle('short', state === 'done' && !message.length);
    this.#showQuestion();
  }

  // True if the controls show the last saved answer.
  #unchanged() {
    return this.#saved !== undefined && sameFieldValue(this.#saved, this.values()[this.#fields[0].data.name]);
  }

  #answerText(value) {
    const { component } = this.fill.data.fields[0];
    const { data, node } = this.#fields[0];
    // The same words for "I do not know" as in the control.
    return answerText(component, value, data, typeof node.unknownLabel === 'string' && node.unknownLabel ? node.unknownLabel : t('field.unknown'));
  }

  #showQuestion() {
    const parts = this.#question;
    if (!parts || !this.fill) return;
    const state = this.dataset.state;
    const proposal = this.#proposal;
    const saved = !proposal && !this.#editing && state !== 'confirm' && state !== 'error' && this.#unchanged();
    const skipped = !proposal && this.#skipped && state === 'default';
    const line = state === 'pending' || saved || skipped;
    const active = this.shadowRoot.activeElement;
    const { data: { label: shown, name } } = this.#fields[0];
    const pending = state === 'pending' ? this.#pending : null;
    const label = pending ? pending.label : shown;
    setText(parts.name, label);
    setText(parts.answer, skipped ? t('question.none') : pending ? pending.text : line ? this.#answerText(this.values()[name]) : '');
    setText(parts.state, saved && state !== 'pending' ? t('question.saved') : '');
    setText(parts.change, skipped ? t('question.answer') : t('question.change'));
    parts.change.setAttribute('aria-label', skipped ? t('question.answer_name', { label }) : t('question.change_name', { label }));
    parts.change.setAttribute('aria-disabled', state === 'pending' ? 'true' : 'false');
    parts.line.hidden = !line;
    for (const node of parts.open) node.hidden = line;
    // A skip says that the question has no answer, so an answer that the API saved has no skip.
    parts.skip.hidden = line || this.#saved !== undefined;
    parts.proposal.dataset.state = proposal ? 'shown' : 'none';
    parts.choices.hidden = !proposal;
    setText(parts.by, proposal ? t('question.proposed', { name: proposal.actor.name ?? proposal.actor.id, type: t(`author.${proposal.actor.type}`) }) : '');
    setText(parts.value, proposal ? this.#answerText(proposal.value) : '');
    // The control with the focus can go. Then the focus moves to the control that takes its place.
    if (active && [parts.line, parts.skip, parts.choices, ...parts.open].some((node) => node.hidden && node.contains(active))) this[FOCUS_QUESTION]();
    this.#paintFields();
  }

  #edited(event) {
    if (!this.#question) return;
    this.#proposal = null;
    this.#skipped = false;
    this.#editing = true;
    this.#showQuestion();
    const { tap } = this.#question;
    this.#question.tap = false;
    // One tap on a choice is an answer. A key only moves the selection, and a removed answer sends nothing.
    const { component, data } = this.#fields[0];
    if (!tap || !['yes-no-field', 'choice-field'].includes(component) || data.typed || this.action.confirm) return;
    if (event.detail?.field !== 'value' || emptyAnswer(event.detail.value)) return;
    this.#submit();
  }

  #useProposal() {
    const proposal = this.#proposal;
    if (!proposal) return;
    const [{ node }] = this.#fields;
    this.#proposal = null;
    this.#question.tap = false;
    node[DRAFT](proposal.data);
    this.#markStart(this.#fields[0]);
    node.focus();
    this.#submit();
  }

  #skip() {
    // A skip closes the reason of a refused request, because the person leaves the question.
    this.reopen();
    this.#error.textContent = '';
    this.#proposal = null;
    this.#editing = false;
    this.#skipped = true;
    this.#showQuestion();
    this.#tell('mu-question-skip');
  }

  #tell(type) {
    this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail: Object.freeze({ name: this.#fields[0].data.name }) }));
  }

  // The parts of one question: the question with its controls, and the line with the answer.
  #askParts(data, status, result, submit, row) {
    const [{ node, data: field }] = this.#fields;
    const name = el('span', {}, field.label);
    const answer = el('strong', { id: 'question-answer' });
    const state = el('span', { id: 'question-state', part: 'answer-state' });
    // The focus comes to this button after an answer or a skip, so its description tells the answer.
    const change = el('button', { type: 'button', class: 'quiet', part: 'change', 'aria-describedby': 'question-answer question-state' });
    const line = el('p', { part: 'answer' }, name, ' ', answer, ' ', state, ' ', change);
    line.hidden = true;
    const by = el('p', { class: 'by', role: 'status' });
    const value = el('p', {});
    const use = el('button', { type: 'button', part: 'proposal-use' }, t('question.use'));
    const refuse = el('button', { type: 'button', class: 'quiet', part: 'proposal-refuse' }, t('question.refuse'));
    const choices = el('div', { class: 'buttons' }, use, refuse);
    const proposal = el('div', { part: 'proposal', 'data-state': 'none' }, by, value, choices);
    const skip = el('button', { type: 'button', class: 'quiet', part: 'skip' }, t('question.skip'));
    const all = el('button', { type: 'button', class: 'quiet', part: 'show-form' }, t('question.show_form'));
    const about = el('p', { class: 'about' }, data.title);
    this.#question = { line, name, answer, state, change, by, value, choices, proposal, skip, status, tap: false, held: null,
      open: [about, node, proposal, submit, all] };
    change.addEventListener('click', () => {
      if (change.getAttribute('aria-disabled') === 'true') return;
      this.#editing = true;
      this.#skipped = false;
      this.#showQuestion();
    });
    use.addEventListener('click', () => this.#useProposal());
    refuse.addEventListener('click', () => {
      this.proposal = null;
      this[FOCUS_QUESTION]();
    });
    skip.addEventListener('click', () => this.#skip());
    all.addEventListener('click', () => this.#tell('mu-question-form'));
    node.addEventListener('pointerdown', () => {
      if (!this.#question) return;
      this.#question.tap = true;
      this.#question.held = node.shadowRoot.querySelector('input[type="radio"]:checked');
    });
    // A tap on the choice that is already on gives no change event, and it is also an answer.
    node.addEventListener('click', (event) => {
      if (!this.#question?.tap || !this.#question.held || event.composedPath()[0] !== this.#question.held) return;
      this.#edited({ detail: { field: 'value', value: node.value } });
    });
    node.addEventListener('keydown', () => { if (this.#question) this.#question.tap = false; });
    // The row holds the save button and its tooltip.
    row.prepend(line);
    row.append(skip, all, result);
    const { bound, sourceMarker, stateMarker, baseMarker, choices: baseChoices } = this.#fields[0];
    sourceMarker.id = 'question-source';
    stateMarker.id = 'question-field-state';
    baseMarker.id = 'question-base-changed';
    return [about, node, bound?.node, stateMarker, baseMarker, sourceMarker, baseChoices.node, proposal, row].filter(Boolean);
  }

  #submit() {
    if (!this.fill) return;
    // The old value again is an edit only after the person selects it over the new base value.
    const open = this.#fields.find((field) => field.next && !this.#waits(field.data.name)
      && (sameFieldValue(field.baseValue, field.node.value) || (field.data.typed && sameFieldValue(field.initial, field.node.value))));
    if (open) {
      const observation = beginUIObservation(this, 'validation');
      this.#showError(t('field.need_choice'), open.choices);
      observation?.('invalid');
      return;
    }
    if (this.#question && this.dataset.state !== 'pending') {
      // The person keeps the saved answer, so there is no request.
      if (this.#unchanged()) {
        this.#editing = false;
        this.#proposal = null;
        this.#showQuestion();
        return;
      }
      const [{ node, data }] = this.#fields;
      if (this.#saved === undefined && emptyAnswer(this.values()[data.name])) {
        const observation = beginUIObservation(this, 'validation');
        this.#showError(t('field.need_answer'), node);
        observation?.('invalid');
        return;
      }
    }
    if (!['default', 'error'].includes(this.action.state)) return;
    const observation = beginUIObservation(this, 'validation');
    const checked = this.#checked();
    observation?.(checked ? 'valid' : 'invalid');
    if (!checked) return;
    const { values, sent, edits, revisions } = checked;
    this.#error.textContent = '';
    const snapshot = this.#snapshot(values);
    this.send(values, () => {
      this.#sent = snapshot;
      this.#sentValues = values;
      this.#sentTypes = new Map(this.#fields.map((field) => [field, JSON.stringify(field.node.editState ?? field.node.editType)]));
      for (const field of sent) {
        field.refusal = null;
        field.reason = '';
      }
      if (this.#fields.length === 1) this.#pending = { label: this.#fields[0].data.label, text: this.#answerText(values[this.#fields[0].data.name]) };
    }, edits, revisions);
  }

  // The token of an edit is the token that the field had at its first change. The value of the fill, of the last good receipt
  // or of the last update ends the edit. If an update changed the base value, the old value waits for the choice of the person.
  #markStart(field) {
    if (field.next && sameFieldValue(field.next.value, field.node.value)) this.#adopt(field, field.next);
    else if (!field.next && sameFieldValue(field.baseValue, field.node.value)) field.start = null;
    else field.start ??= this.#revision(field);
  }

  // The newest token of the page for the field, as { base_revision }, or an empty object.
  #revision({ token, data: { name } }) {
    if (token) return token;
    const { revisions } = this.action;
    return revisions && Object.hasOwn(revisions, name) ? { base_revision: revisions[name] } : {};
  }

  // The values, the fields, the edits and the revision tokens of a request, or null. With null, the form shows what is wrong.
  #checked() {
    const values = this.values();
    if (!Object.keys(values).length) {
      this.#showError(t('form.need_field'));
      return null;
    }
    const edits = this.action.typed.length ? [] : undefined;
    const sent = this.#fields.filter(({ data }) => Object.hasOwn(values, data.name));
    // Each value must be valid before a field asks for an edit type, so the first wrong value takes the focus.
    for (const { node, data } of sent) {
      const message = node.validationMessage;
      if (typeof message === 'string' && message) {
        this.#showError(message, node, 'reportValidity');
        return null;
      }
      if (typeof message !== 'string' || !isActionValue(values[data.name])) {
        this.#showError(t('form.bad_value', { label: data.label }), node);
        return null;
      }
    }
    const revisions = {};
    for (const field of sent) {
      const { node, data, initial, editedAt } = field;
      const value = values[data.name];
      const token = field.start ?? this.#revision(field);
      if (!data.typed) {
        if (token.base_revision !== undefined && !sameFieldValue(field.baseValue, value)) revisions[data.name] = token.base_revision;
        continue;
      }
      if (sameFieldValue(initial, value)) continue;
      // A repeated group gives its own edits. A changed field of a saved item needs its edit type.
      if (typeof node.groupEdits === 'function') {
        if (node.needType()) {
          field.reason = t('form.choose_type');
          this.#paintField(field);
          setText(this.#error, field.reason);
          return null;
        }
        edits.push(...node.groupEdits().map((edit) => ({ ...edit, ...token })));
        continue;
      }
      if (initial === undefined) {
        this.#showError(t('form.bad_initial', { label: data.label }), node);
        return null;
      }
      const type = node.editType;
      if (!isEditType(type)) {
        this.#showError(t('form.choose_type'), node, 'needType');
        return null;
      }
      edits.push({ field: data.name, type, old_value: initial, time: editedAt ?? new Date().toISOString(), ...token, ...field.bound?.edit(initial) });
    }
    return { values, sent, edits, revisions };
  }

  render(data) {
    this.#sent = null;
    this.#sentValues = null;
    this.#held.clear();
    this.#fields = data.fields.map((item, index) => {
      const found = bindingAt(this, `data.fields[${index}].data.value`);
      const declared = CONTRACTS[item.component].slots ?? {};
      const slots = Object.fromEntries(Object.entries(this.fill.slots ?? {}).filter(([key]) => Object.hasOwn(declared, key)));
      const shown = Object.keys(slots).length ? { ...item, slots } : item;
      const node = this.#make(shown);
      const value = node.value;
      // shown is the fill of the element. token is the token of the last update, or null for the token of the binding. next
      // is the new base value that waits for the choice of the person: { value, data }, or null.
      const field = { node, fill: item, shown, bound: found && new BoundView(found, item.component), token: null, next: null, choices: new BaseChoices(() => this.#choose(field, true), () => this.#choose(field, false)), component: item.component, data: item.data, initial: undefined, editedAt: null, start: null,
        baseValue: isActionValue(value) ? copyActionValue(value) : value, pageState: 'base', baseChanged: undefined,
        refusal: null, touched: false, reason: '', description: '',
        stateMarker: el('span', { class: 'field-mark', part: 'field-state' }),
        baseMarker: el('span', { class: 'field-mark', part: 'base-changed' }),
        sourceMarker: el('span', { class: 'source', part: 'source' }) };
      field.stateMarker.hidden = field.baseMarker.hidden = field.sourceMarker.hidden = true;
      this.#sources.fill(item.data.name, field.baseValue);
      node.dataset.fieldState = 'base';
      if (item.data.typed) {
        const value = node.value;
        field.initial = isActionValue(value) ? copyActionValue(value) : undefined;
        node.addEventListener('mu-edit', () => { field.editedAt = new Date().toISOString(); });
      }
      return field;
    });
    this.#error = el('span', { class: 'field-error', role: 'status', part: 'reason' });
    this.#fieldAnnouncement = el('span', { class: 'field-announcement', role: 'status' });
    const status = el('span', { class: 'status', role: 'status', 'aria-live': 'polite', part: 'status' });
    const submit = el('button', { type: 'submit', part: 'button' }, data.submit_label);
    const row = el('div', { class: 'submit-row' }, submit);
    this.#submitButton = submit;
    this.#submitLabel = data.submit_label;
    this.#tooltip = null;
    this.#showSubmit();
    this.#question = null;
    this.#proposal = null;
    this.#editing = false;
    this.#skipped = false;
    this.#saved = undefined;
    const [area, result] = this.attach(submit, status);
    if (data.question) {
      // A control can start with a value of its own, for example a toggle. Only a value in the fill is an answer.
      const [item] = data.fields;
      const given = item.component === 'field-group' ? item.data.items : fieldValueOf(item.component, item.data);
      this.#given = emptyAnswer(given) ? undefined : this.values()[item.data.name];
      this.#saved = this.#stated();
    } else row.append(result);
    const form = el('form', { 'aria-label': data.title, part: 'form', class: data.question ? 'ask' : null },
      ...(data.question ? [provenance(this.fill.slots), ...this.#askParts(data, status, result, submit, row), area, this.#error] : [
        el('p', { class: 'title' }, data.title), provenance(this.fill.slots),
        ...(data.compact ? [el('div', {}, ...this.#fields.map(({ node, bound, sourceMarker, stateMarker, baseMarker, choices }) =>
          el('div', { class: 'question' }, node, bound?.node ?? null, stateMarker, baseMarker, sourceMarker, choices.node)))]
          : this.#fields.flatMap(({ node, bound, sourceMarker, stateMarker, baseMarker, choices }) => [node, bound?.node, stateMarker, baseMarker, sourceMarker, choices.node].filter(Boolean))),
        row, area, this.#error]), this.#fieldAnnouncement);
    // An edit after done makes the values new, so the form can save again.
    form.addEventListener('mu-edit', (event) => {
      this.#error.textContent = '';
      const field = this.#fields.find(({ node }) => event.target === node);
      if (field) {
        field.touched = true;
        field.reason = '';
        field.refusal = null;
        this.#markStart(field);
        if (sameFieldValue(field.node.value, field.baseValue)) field.baseChanged = undefined;
      }
      this.reopen();
      this.#edited(event);
      this.#paintFields();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.#submit();
    });
    // Each input is in the shadow root of its field, so the browser does not connect it to this form.
    // Thus Enter in a single-line text, number or date field submits the form here, as it does in a plain form.
    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!this.#fields.some(({ node }) => node === event.target) || !event.target.constructor.submitOnEnter) return;
      event.preventDefault();
      form.requestSubmit(submit);
    });
    // A new fill has new values. A receipt from before the fill does not confirm them, so the form can save again.
    this.reopen();
    this.#showQuestion();
    return [form];
  }

  rendered() {
    const index = this.#fields.findIndex(({ node }) => node.dataset.state === 'refused');
    if (index !== -1) this.refuse([`data.fields[${index}]: the field refused its fill`]);
  }
}

// A long form as labels and values (catalog/form-card.json). A person reads the form first. A click or Enter
// on a value opens the editor of that field. Save keeps the new value, and Cancel or Escape restores the old value.
// The card sends the changed fields as one action, and it shows done only after the receipt.
export class MuFormCard extends ActionElement {
  static component = 'form-card';
  static labelField = 'submit_label';
  static styles = [CARD_CSS, ACTION_CSS, REFERENCE_CSS, ACTION_RESULT_CSS, CHOICES_CSS, BOUND_CSS, sheet(`
    :host { display: block; container-type: inline-size; }
    form { gap: var(--mu-space-3); }
    .section { display: flex; flex-direction: column; gap: var(--mu-space-2);
      border-top: 1px solid ${EDGE}; padding-top: var(--mu-space-3); }
    .section-title { margin: 0; font-weight: var(--mu-type-weight-strong); }
    .lines { display: flex; flex-direction: column; gap: var(--mu-space-3); }
    .line { display: grid; grid-template-columns: minmax(6rem, 1fr) 2fr; gap: var(--mu-space-1) var(--mu-space-3); align-items: start; }
    .line dt { font: var(--mu-type-body); color: var(--mu-color-text); padding-top: var(--mu-space-2); }
    .number { color: var(--mu-color-text-muted); margin-inline-end: var(--mu-space-1); }
    .line dd { display: flex; flex-direction: column; align-items: flex-start; gap: var(--mu-space-1); min-width: 0; }
    .line dd > span[part="value"] { padding-top: var(--mu-space-2); overflow-wrap: anywhere; white-space: pre-wrap; }
    button[part="value"] {
      background: transparent; color: var(--mu-color-text); border-color: var(--mu-color-border);
      text-align: start; width: 100%; overflow-wrap: anywhere; white-space: pre-wrap;
    }
    button.secondary { background: transparent; color: var(--mu-color-accent); }
    .changed { font: var(--mu-type-caption); font-weight: var(--mu-type-weight-strong); }
    .field-announcement { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
    .hint { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    .error { font: var(--mu-type-caption); color: var(--mu-color-danger); }
    .editor { display: flex; flex-direction: column; gap: var(--mu-space-2); width: 100%; }
    .editor > * { width: 100%; }
    .editor .actions > * { width: auto; }
    @container (max-width: 28rem) { .line { grid-template-columns: 1fr; } .line dt { padding-top: 0; } }
    @media (forced-colors: active) {
      .section { border-color: CanvasText; } .line dt, .number, .hint, .error { color: CanvasText; }
      button[part="value"], button.secondary { background: ButtonFace; color: ButtonText; border-color: ButtonText; }
    }
  `)];

  // Each line by its field name: the field fill, the read-only flag, the row, the value area and the open editor.
  #lines = new Map();
  // The values that the application confirmed: the values of the fill, the computed values and the values of a done receipt.
  #base = Object.create(null);
  // The changes that a person saved and the card did not send yet, by field name: { value, type, time, start }.
  #changes = new Map();
  // The values of the pending request, and the changes when it started.
  #pending = null;
  #sent = null;
  #note = null;
  #fieldAnnouncement = null;
  #order = new UpdateOrder();
  #sources = new ValueSources(sameFieldValue);
  // The newest update of each pending line, by field name, until the receipt or the cancel.
  #held = new Map();

  [PERSON]() {
    super[PERSON]();
    this.#order.reset();
    this.#sources.bind([]);
    this.#held.clear();
  }

  refuse(errors) {
    this.#held.clear();
    super.refuse(errors);
  }

  // A change after the request makes the data new. The card opens no editor while a request is pending.
  stale() {
    return this.#snapshot() !== this.#sent;
  }

  #snapshot() {
    return JSON.stringify([...this.#changes]);
  }

  // The rules of a form, for all lines of all sections. The application gives the title, the editable names,
  // their labels and the typed names. A read-only line shows a value that the application computes.
  check(data) {
    const errors = super.check(data);
    if (errors.length) return errors;
    const title = this.action.title;
    if (title !== null && data.title !== title) return ['data.title: the title is not the title of the application'];
    const lines = data.sections.flatMap((item, at) => item.data.lines.map((entry, place) => ({ line: entry.data,
      path: `data.sections[${at}].data.lines[${place}].data.field.` })));
    for (const { line, path } of lines) {
      if (Object.hasOwn(line.field.data, 'disabled')) return [path + 'data.disabled: a form card uses read_only'];
      const rules = FIELDS[line.field.component][1].rules(line.field.data);
      if (rules.length) return [path + rules[0]];
    }
    const names = lines.map(({ line }) => line.field.data.name);
    if (!names.every((name) => typeof name === 'string' && FIELD_NAME.test(name))) return ['data.sections: each field needs a name'];
    if (new Set(names).size !== names.length) return ['data.sections: the field names must be unique'];
    const open = lines.map(({ line }) => line).filter((line) => !line.read_only);
    if (!open.length) return ['data.sections: the card needs at least one field that a person can edit'];
    const computed = lines.find(({ line }) => line.read_only && line.field.data.typed);
    if (computed) return [`data.sections: the read-only field ${computed.line.field.data.name} cannot have an edit type`];
    // A render shows the values of the fill, so the bound rule checks them.
    const conflict = this.#unbound(lines.filter(({ line }) => line.read_only)
      .map(({ line }) => [line.field.data.name, line.field.data.value ?? '']));
    if (conflict) return [boundError(conflict)];
    const editable = this.action.editable;
    if (!editable) return [];
    const other = open.find((line) => !Object.hasOwn(editable, line.field.data.name));
    if (other) return [`data.sections: the application does not accept the field ${other.field.data.name}`];
    const relabeled = open.find((line) => line.field.data.label !== editable[line.field.data.name]);
    if (relabeled) return [`data.sections: the label of the field ${relabeled.field.data.name} is not the label of the application`];
    const typed = this.action.typed;
    const retyped = open.find((line) => Boolean(line.field.data.typed) !== typed.includes(line.field.data.name));
    if (retyped) return [`data.sections: the edit type of the field ${retyped.field.data.name} is not the rule of the application`];
    const kind = typedFieldError(open.map((line) => line.field), this.action, 'data.sections');
    return kind ? [kind] : [];
  }

  // The rule of the bound values: the request sends the bound arguments, so a read-only line with the name of a
  // bound argument shows that value. Each render, each computed value, each binding and each send uses this
  // function. It gives the name of the first line that shows a different value, or null.
  #unbound(shown) {
    const bound = this.action.arguments ?? {};
    const found = shown.find(([name, value]) => Object.hasOwn(bound, name) && value !== bound[name]);
    return found ? found[0] : null;
  }

  // The values that the read-only lines show now: the value of the fill or the newest computed value.
  #shown() {
    return [...this.#lines].filter(([, line]) => line.readOnly).map(([name]) => [name, this.#base[name]]);
  }

  // A new binding can give a bound value that a shown value does not agree with. Then the card refuses its fill.
  rebound() {
    const conflict = this.fill ? this.#unbound(this.#shown()) : null;
    this.#pending = null;
    if (!conflict) this.#settle();
    this.#sources.bind(Object.entries(this.action.sources ?? {}));
    if (conflict) this.refuse([boundError(conflict)]);
    else {
      for (const [name, line] of this.#lines) {
        this.#sources.start(name, line.next ? line.next.value : this.#base[name]);
        // The tokens of the new binding are newer than the tokens of each update.
        line.token = null;
        line.pageState = 'base';
        line.baseChanged = undefined;
        line.refusal = null;
        this.#paintFieldState(name);
      }
      super.rebound();
    }
  }

  // A receipt of a done request makes the sent values the confirmed values. Their changed markers go.
  receipt(value) {
    const sent = this.#pending;
    const accepted = super.receipt(value);
    if (!accepted) return false;
    this.#pending = null;
    if (sent) {
      for (const [name, item] of Object.entries(sent)) {
        const line = this.#lines.get(name);
        if (!line) continue;
        if (this.action.state === 'done') {
          this.#base[name] = item;
          line.bound?.base(item);
          this.#sources.fill(name, item);
          if (sameFieldValue(this.#changes.get(name)?.value, item)) this.#changes.delete(name);
          line.pageState = 'base';
          line.baseChanged = undefined;
          if (!this.#changes.has(name)) line.next = null;
          line.refusal = null;
        } else if (this.action.state === 'error') {
          line.refusal = this.action.refusalOf(name);
        }
      }
    }
    this.#settle(this.action.state === 'error' ? null : sent);
    for (const [name, line] of this.#lines) if (!line.editor) this.#show(name);
    if (this.action.fieldRefusals) {
      const first = [...this.#lines.values()].find((line) => line.refusal !== null);
      (first?.editor?.node ?? first?.value)?.focus();
    }
    return true;
  }

  // A canceled request confirms no value. The changes stay, so a person can send them again.
  canceled() {
    this.#pending = null;
    this.#settle();
    for (const [name, line] of this.#lines) if (!line.editor) this.#show(name);
  }

  // A page marks only an editable field of the current form. The new base must agree with its field contract.
  mark(name, state, newValue) {
    pageFieldState(state);
    const line = this.fill && this.#lines.get(name);
    if (!line || line.readOnly) throw new TypeError('mark: the name must be an editable field');
    const before = line.description;
    if (state === 'base-changed') {
      if ((!this.#changes.has(name) && !line.editor?.node.changed) || !isActionValue(newValue)) {
        throw new TypeError('mark: base-changed needs a draft and a valid base value');
      }
      const element = FIELDS[line.field.component][1];
      line.baseChanged = markedBaseValue(line.field, element, newValue);
    } else if (newValue !== undefined) {
      throw new TypeError('mark: only base-changed takes a new value');
    } else {
      line.pageState = state;
      if (state === 'base') line.baseChanged = undefined;
    }
    const observation = state === 'base-changed' ? beginUIObservation(this, 'interaction') : undefined;
    this.#paintFieldState(name);
    observation?.(state);
    if (line.description !== before) setText(this.#fieldAnnouncement, line.field.data.label, '. ',
      line.description || t('field.state_base'));
  }

  // True while the request with the value of the line waits for its receipt.
  #waits(name) {
    return this.action.state === 'pending' && this.#pending !== null && Object.hasOwn(this.#pending, name);
  }

  // New values of the page for a mounted card, as { name: { value, revision } }, with the edits of the person kept
  // (catalog/README.md, "Updates of a mounted form"). Returns the errors.
  update(values, sequence) {
    return this.#order.run(this, sequence, () => (this.fill ? readUpdate(values, (name) => {
      const line = this.#lines.get(name);
      return line ? { fill: line.field, element: FIELDS[line.field.component][1], editable: !line.readOnly } : null;
    }, (name, { value }) => (this.#lines.get(name).readOnly && this.#unbound([[name, value]]) ? 'the value is not the bound value' : ''))
      : { errors: ['the form has no fill'] }), (entries) => this.#apply(entries));
  }

  #apply(entries) {
    const now = [];
    for (const entry of entries) {
      if (this.#waits(entry.name)) this.#held.set(entry.name, entry);
      else now.push(entry);
    }
    const changed = now.filter((entry) => this.#rebase(entry));
    if (changed.length) this.endConfirm();
    for (const { name } of now) this.#paintFieldState(name);
    this.#announceNext(changed);
    return now.length < entries.length;
  }

  // New bound values are an update of the lines that show them. The edits of the person stay.
  [REBIND](context) {
    const next = rebindValues(this, context);
    this.#apply([...this.#lines].flatMap(([name, line]) => {
      const binding = next.get(line.path);
      if (!line.bound || line.bound.binding === binding) return [];
      line.bound.rebind(binding);
      const { value } = line.bound;
      return [{ name, value, data: { ...line.field.data, value }, token: sameFieldValue(value, this.#base[name]) ? line.token : {} }];
    }));
  }

  // Tells each line that got the two choices.
  #announceNext(entries) {
    const open = entries.map(({ name }) => this.#lines.get(name)).filter((line) => line.next);
    if (open.length) setText(this.#fieldAnnouncement, ...open.flatMap((line) => [line.field.data.label, '. ', line.description, ' ']));
  }

  // The updates that waited for the receipt. sent has the values that the receipt confirmed, or is null.
  #settle(sent = null) {
    if (!this.#held.size) return;
    const observation = beginUIObservation(this, 'update');
    const entries = [...this.#held.values()];
    this.#held.clear();
    for (const entry of entries) {
      this.#rebase(entry);
      // The kit cannot know if this value is older than the value that the receipt confirmed.
      if (sent && !sameFieldValue(sent[entry.name], entry.value)) this.#lines.get(entry.name).pageState = 'stale';
      this.#paintFieldState(entry.name);
    }
    this.#announceNext(entries);
    observation?.('applied');
  }

  // The newest token of the page for the line, as { base_revision }, or an empty object.
  #revision(name) {
    const { token } = this.#lines.get(name);
    const { revisions } = this.action;
    return token ?? (revisions && Object.hasOwn(revisions, name) ? { base_revision: revisions[name] } : {});
  }

  // Gives one line its new value and token. Returns true if the person sees a change.
  #rebase({ name, value, data, token, source }) {
    const line = this.#lines.get(name);
    this.#sources.set(name, value, source);
    const { editor } = line;
    const change = this.#changes.get(name);
    const typing = Boolean(editor?.node.changed);
    line.token = token;
    line.pageState = 'base';
    line.baseChanged = undefined;
    const start = this.#revision(name);
    if (!change && !typing) {
      const same = sameFieldValue(this.#base[name], value);
      this.#setBase(name, value);
      // This value is newer than a value that waited for the choice of the person.
      line.next = null;
      if (same) {
        if (editor) editor.start = start;
        return false;
      }
      line.refusal = null;
      if (editor) this.#fillEditor(line, data, start);
      else this.#show(name, this.shadowRoot.activeElement === line.value);
      return true;
    }
    if (typing ? !change && sameFieldValue(editor.node.value, value) : sameFieldValue(change.value, value)) {
      // The text of the person is the new value, so there is no edit.
      this.#changes.delete(name);
      this.#setBase(name, value);
      line.next = null;
      line.refusal = null;
      if (editor) {
        editor.node[REBASE](value);
        editor.start = start;
      } else this.#show(name, this.#lineHasFocus(line));
      return true;
    }
    const before = line.next;
    if (sameFieldValue(this.#base[name], value)) {
      this.#restart(name, start);
      line.next = null;
      return before !== null;
    }
    line.next = { value, data };
    return !before || !sameFieldValue(before.value, value);
  }

  #setBase(name, value) {
    this.#base[name] = value;
    this.#lines.get(name).bound?.base(value);
  }

  #lineHasFocus(line) {
    const active = this.shadowRoot.activeElement;
    return active !== null && line.slot.contains(active);
  }

  // The edit of the line stays and starts from this token.
  #restart(name, start) {
    const change = this.#changes.get(name);
    if (change) this.#changes.set(name, { ...change, start });
    const { editor } = this.#lines.get(name);
    if (editor) editor.start = start;
  }

  // An open editor shows the new value. The editor and its focus stay.
  #fillEditor(line, data, start) {
    const { editor } = line;
    const back = heldFocus(editor.node);
    editor.node.fill = { ...line.field, data };
    editor.start = start;
    editor.checked = false;
    editor.typeReason = '';
    back?.();
  }

  // The choice of the person after the base value of a draft changed.
  #choose(name, keep) {
    const line = this.#lines.get(name);
    const { next, editor } = line;
    if (!next || this.#busy()) return;
    this.#setBase(name, next.value);
    line.next = null;
    line.refusal = null;
    this.#note.replaceChildren();
    if (keep) {
      // The editor of a saved change compares with that change.
      if (editor && !this.#changes.has(name)) editor.node[REBASE](next.value);
      this.#restart(name, this.#revision(name));
    } else {
      this.#changes.delete(name);
      if (editor) this.#fillEditor(line, next.data, this.#revision(name));
    }
    this.reopen();
    if (editor) {
      this.#paintFieldState(name);
      editor.node.focus();
    } else this.#show(name, true);
  }

  // The application gives new computed values of read-only fields, as { name: value }. The card checks each
  // value against the contract of its field and shows the values only if all of them are valid. Returns the errors.
  computed(values) {
    if (!this.fill) return ['the card has no fill'];
    if (values === null || typeof values !== 'object' || Array.isArray(values)) return ['the values must be an object'];
    const errors = [];
    const next = [];
    for (const [name, value] of Object.entries(values)) {
      const line = this.#lines.get(name);
      if (!line) {
        errors.push(`${name}: the card has no field with this name`);
        continue;
      }
      if (!line.readOnly) {
        errors.push(`${name}: the field is not read-only`);
        continue;
      }
      if (this.#unbound([[name, value]])) {
        errors.push(`${name}: the value is not the bound value`);
        continue;
      }
      const element = FIELDS[line.field.component][1];
      const data = element.dataOf ? element.dataOf(line.field.data, value) : { ...line.field.data, value };
      if (!data) {
        errors.push(`${name}: the value does not agree with the kind of the field`);
        continue;
      }
      const problems = [...fillErrors({ ...line.field, data }, CONTRACTS), ...element.rules(data)];
      if (problems.length) errors.push(`${name}: ${problems[0]}`);
      else next.push([name, value]);
    }
    if (errors.length) return errors;
    for (const [name, value] of next) {
      this.#setBase(name, value);
      this.#show(name);
    }
    return [];
  }

  // The card opens no editor while a request is pending or while a person decides on the confirm step.
  updated(state) {
    for (const [name, line] of this.#lines) {
      if (!line.readOnly && line.value) {
        line.value.setAttribute('aria-disabled', this.#busy(state) ? 'true' : 'false');
        this.#paintFieldState(name);
      }
    }
  }

  #busy(state = this.dataset.state) {
    return state === 'pending' || state === 'confirm';
  }

  // The value of a line as text. An empty value shows an empty marker. A typed value shows its display text.
  #text(value, name) {
    const line = this.#lines.get(name);
    const element = line ? FIELDS[line.field.component][1] : null;
    if (element?.textOf) {
      const unknown = this.action.unknown;
      return element.textOf(value, line.field.data, unknown && Object.hasOwn(unknown, name) ? unknown[name] : t('field.unknown'));
    }
    return value === '' ? t('common.no_value') : String(value);
  }

  // True for a value that shows the empty marker or "Not answered".
  #empty(value) {
    return value === '' || value?.state === 'unanswered';
  }

  // The closed field state is separate from the draft marker that earlier forms show.
  #paintFieldState(name) {
    const line = this.#lines.get(name);
    const editor = line.editor;
    const shown = editor ? editor.node.value ?? '' : this.#changes.has(name) ? this.#changes.get(name).value : this.#base[name];
    const kind = this.#sources.of(name, shown);
    line.slot.querySelector('.kind')?.remove();
    if (kind) (editor?.node ?? line.value).after(el('span', { class: 'hint kind', part: 'source' }, kind));
    line.bound?.paint(shown);
    if (line.bound) (editor?.node ?? line.value).after(line.bound.node);
    const source = [line.bound?.text, kind].filter(Boolean).join(' ');
    if (line.readOnly) {
      if (source) line.value.setAttribute('aria-description', source);
      else line.value.removeAttribute('aria-description');
      return;
    }
    const draft = this.#changes.has(name) || Boolean(editor?.node.changed);
    const invalid = editor && (editor.node.changed || editor.checked)
      ? editor.node.validationMessage || editor.typeReason : '';
    const pending = this.action.state === 'pending' && this.#pending && Object.hasOwn(this.#pending, name);
    const local = localFieldState({ pending, stalled: canRetry(this.action.wait), invalid,
      refused: line.refusal !== null && !editor?.node.changed, draft });
    const state = fieldState(local, line.pageState);
    const observation = beginFieldObservation(this, line.row.dataset.fieldState, state);
    const key = fieldStateKey[state];
    const label = key ? t(key) : '';
    const reason = state === 'invalid' ? invalid : state === 'stalled' ? kitMessage(this.action.message)
      : state === 'refused' ? line.refusal : '';
    const changed = line.next ? line.next.value : line.baseChanged;
    const baseText = changed === undefined ? '' : this.#text(changed, name);
    const base = changed === undefined ? '' : t('field.state_now', { value: baseText });
    const baseLabel = base ? t('field.state_base_changed') : '';
    const description = [label, reason, baseLabel, base].filter(Boolean).join(' ');
    line.row.dataset.fieldState = state;
    line.description = description;
    const target = editor?.node ?? line.value;
    if (target) describeField(target, [source, description].filter(Boolean).join(' '));
    line.slot.querySelector('[part="field-state"]')?.remove();
    line.slot.querySelector('[part="base-changed"]')?.remove();
    // The choices stay in their place, so a button of them keeps the focus.
    const choices = line.choices.node;
    if (!line.next || this.#busy()) line.choices.hide();
    else {
      if (choices.parentNode !== line.slot) line.slot.append(choices);
      line.choices.show(line.field.data.label, baseText);
    }
    const place = choices.parentNode === line.slot ? choices : null;
    if (label && (state !== 'changed' || editor)) {
      line.slot.insertBefore(el('span', { class: 'changed', part: 'field-state' }, label, ...(reason ? [': ', reason] : [])), place);
    }
    if (baseLabel) line.slot.insertBefore(el('span', { class: 'changed', part: 'base-changed' }, baseLabel, ' ', base), place);
    observation?.(state);
  }

  // The person closes the editor of a line and keeps no edit of it.
  #closeEditor(name) {
    const observation = beginUIObservation(this, 'interaction');
    this.#show(name, true);
    observation?.('canceled');
  }

  // The read state of a line: the value, a changed marker as text, and the help text.
  #show(name, focus = false) {
    const line = this.#lines.get(name);
    line.editor = null;
    // With no edit, or with an edit that is equal to the new base value, the line shows the new base value.
    if (line.next && (!this.#changes.has(name) || sameFieldValue(this.#changes.get(name).value, line.next.value))) {
      this.#changes.delete(name);
      this.#setBase(name, line.next.value);
      line.next = null;
      line.refusal = null;
    }
    const change = this.#changes.get(name);
    if (!change) line.baseChanged = undefined;
    const current = change ? change.value : this.#base[name];
    const text = this.#text(current, name);
    const shown = this.#empty(current) ? 'muted' : '';
    let value;
    const parts = [];
    if (line.readOnly) {
      value = el('span', { part: 'value', class: shown }, text);
      parts.push(value, el('span', { class: 'hint', part: 'read-only' }, t('form.read_only')));
    } else {
      const { label } = line.field.data;
      value = el('button', { type: 'button', part: 'value', class: shown,
        'aria-label': change ? t('form.edit_changed', { label, value: text, state: inText(t('form.changed')) })
          : t('form.edit_value', { label, value: text }) }, text);
      value.setAttribute('aria-disabled', this.#busy() ? 'true' : 'false');
      value.addEventListener('click', () => this.#open(name));
      parts.push(value);
      if (change) parts.push(el('span', { class: 'changed', part: 'changed' }, t('form.changed')));
    }
    if (line.field.data.explanation) parts.push(el('span', { class: 'hint' }, line.field.data.explanation));
    if (line.field.data.hint) parts.push(el('span', { class: 'hint' }, line.field.data.hint));
    line.value = value;
    line.slot.replaceChildren(...parts);
    this.#paintFieldState(name);
    if (focus) value.focus();
  }

  // The editor of a line: the element of its field contract, with the current value, and Save and Cancel.
  #open(name) {
    const line = this.#lines.get(name);
    if (this.dataset.state === 'refused' || line.readOnly || line.editor) return;
    if (this.#busy()) {
      beginUIObservation(this, 'interaction')?.('blocked');
      return;
    }
    const change = this.#changes.get(name);
    const current = change ? change.value : this.#base[name];
    const element = FIELDS[line.field.component][1];
    const data = { ...line.field.data };
    delete data.value;
    const node = document.createElement(FIELDS[line.field.component][0]);
    const unknown = this.action.unknown;
    if (unknown && Object.hasOwn(unknown, name)) node.unknownLabel = unknown[name];
    const shown = element.dataOf ? element.dataOf(line.field.data, current) : current === '' ? data : { ...data, value: current };
    node.fill = { ...line.field, data: shown ?? data };
    const reason = el('span', { class: 'error', part: 'reason' });
    const save = el('button', { type: 'button', part: 'save' }, t('form.save'));
    const cancel = el('button', { type: 'button', part: 'cancel', class: 'secondary' }, t('action.cancel'));
    const editor = el('div', { role: 'group', 'aria-label': t('form.edit', { label: line.field.data.label }), part: 'editor', class: 'editor' },
      node, el('div', { class: 'actions' }, save, cancel), reason);
    save.addEventListener('click', () => this.#save(name));
    cancel.addEventListener('click', () => this.#closeEditor(name));
    editor.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.#closeEditor(name);
        return;
      }
      if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target !== node || !node.constructor.submitOnEnter) return;
      event.preventDefault();
      this.#save(name);
    });
    // The token of an edit is the token that the field had when the person first opened the editor.
    const start = change?.start ?? this.#revision(name);
    line.editor = { node, reason, checked: false, typeReason: '', start };
    node.addEventListener('mu-edit', () => {
      if (line.editor?.node !== node) return;
      line.editor.typeReason = '';
      this.#paintFieldState(name);
    });
    line.slot.replaceChildren(editor);
    this.#paintFieldState(name);
    node.focus();
  }

  // Save keeps a valid value. A typed field that changed needs an edit type first. The old value again is no change.
  #save(name) {
    const line = this.#lines.get(name);
    const { node } = line.editor;
    line.editor.checked = true;
    const observation = beginUIObservation(this, 'validation');
    if (node.needValue()) {
      this.#paintFieldState(name);
      observation?.('invalid');
      return;
    }
    const value = node.value ?? '';
    // After an update, the old value again is an edit that waits for the choice of the person, and the new value ends the edit.
    if (line.next ? !this.#changes.has(name) && !node.changed || sameFieldValue(value, line.next.value)
      : sameFieldValue(value, this.#base[name])) this.#changes.delete(name);
    else if (node.changed) {
      if (node.needType()) {
        line.editor.typeReason = t('form.choose_type');
        this.#paintFieldState(name);
        observation?.('invalid');
        return;
      }
      this.#changes.set(name, { value, type: node.editType, time: node.editedAt, start: line.editor.start });
    }
    observation?.('valid');
    if (node.changed) {
      line.refusal = null;
      if (!this.#changes.has(name)) line.baseChanged = undefined;
    }
    this.#note.replaceChildren();
    // An edit after a receipt makes the data new, so the card can send again.
    this.reopen();
    this.#show(name, true);
  }

  // The edits of the typed fields that changed, without the new value and the actor. The action path adds them.
  #edits() {
    return [...this.#changes].filter(([name]) => this.#lines.get(name).field.data.typed)
      .map(([name, change]) => ({ field: name, type: change.type, old_value: this.#base[name], time: change.time, ...change.start, ...this.#lines.get(name).bound?.edit(this.#base[name]) }));
  }

  render(data) {
    this.#lines = new Map();
    this.#base = Object.create(null);
    this.#changes = new Map();
    this.#pending = null;
    this.#sent = null;
    this.#held.clear();
    const sections = data.sections.map((item, at) => el('div', { role: 'group', 'aria-label': item.data.title, part: 'section', class: 'section' },
      el('p', { class: 'section-title' }, item.data.title),
      el('dl', { class: 'lines', part: 'lines' }, ...item.data.lines.map((entry, place) => this.#line(entry.data, `data.sections[${at}].data.lines[${place}].data.field.data.value`)))));
    const status = el('span', { class: 'status', role: 'status', 'aria-live': 'polite', part: 'status' });
    this.#note = el('span', { class: 'hint', part: 'note', 'aria-live': 'polite' });
    this.#fieldAnnouncement = el('span', { class: 'field-announcement', role: 'status' });
    const submit = el('button', { type: 'submit', part: 'button' }, data.submit_label);
    const form = el('form', { 'aria-label': data.title, part: 'form' },
      el('p', { class: 'title' }, data.title), provenance(this.fill.slots), ...sections, el('div', {}, submit), this.#note, this.#fieldAnnouncement, ...this.attach(submit, status));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (this.dataset.state === 'refused' || !this.fill) return;
      if (this.action.state !== 'default' && this.action.state !== 'error') return;
      // A value in an open editor is not saved. The first open editor tells why and takes the focus.
      const open = [...this.#lines.values()].find((line) => line.editor);
      if (open) {
        const observation = beginUIObservation(this, 'validation');
        setText(open.editor.reason, t('form.open_editor'));
        open.editor.node.focus();
        observation?.('invalid');
        return;
      }
      const choice = [...this.#changes].find(([name, { value }]) => this.#lines.get(name).next && sameFieldValue(value, this.#base[name]));
      if (choice) {
        const observation = beginUIObservation(this, 'validation');
        setText(this.#note, t('field.need_choice'));
        this.#lines.get(choice[0]).choices.focus();
        observation?.('invalid');
        return;
      }
      if (!this.#changes.size) {
        const observation = beginUIObservation(this, 'validation');
        setText(this.#note, t('form.no_changes'));
        observation?.('invalid');
        return;
      }
      // The card never sends while a read-only line shows a value that is not the bound value.
      const conflict = this.#unbound(this.#shown());
      if (conflict) {
        this.refuse([boundError(conflict)]);
        return;
      }
      const values = Object.fromEntries([...this.#changes].map(([name, change]) => [name, change.value]));
      const snapshot = this.#snapshot();
      const edits = this.action.typed?.length ? this.#edits() : undefined;
      const revisions = Object.fromEntries([...this.#changes].filter(([name, { start }]) => !this.#lines.get(name).field.data.typed
        && start.base_revision !== undefined).map(([name, { start }]) => [name, start.base_revision]));
      // Keep the values only for an accepted request. A refused submit does not change them.
      this.send(values, () => {
        this.#sent = snapshot;
        this.#pending = values;
        for (const name of Object.keys(values)) this.#lines.get(name).refusal = null;
      }, edits, revisions);
    });
    // A new fill has new values. A receipt from before the fill does not confirm them, so the card can send again.
    this.reopen();
    return [form];
  }

  #line(data, path) {
    const name = data.field.data.name;
    this.#base[name] = fieldValueOf(data.field.component, data.field.data);
    this.#sources.fill(name, this.#base[name]);
    const slot = el('dd', {});
    const found = bindingAt(this, path);
    const row = el('div', { class: 'line', part: 'line' },
      el('dt', {}, data.line ? el('span', { class: 'number', part: 'line-number' }, data.line) : null,
        el('span', { part: 'label' }, data.field.data.label)),
      slot);
    row.dataset.name = name;
    this.#lines.set(name, { field: data.field, path, bound: found && new BoundView(found, data.field.component), readOnly: Boolean(data.read_only), row, slot, value: null, editor: null,
      pageState: 'base', baseChanged: undefined, refusal: null, description: '', token: null, next: null,
      choices: new BaseChoices(() => this.#choose(name, true), () => this.#choose(name, false)) });
    this.#show(name);
    return row;
  }
}

// The citation of a claim (catalog/citation.json). The source and the locator come from the citation slot, so the
// locator rule of the slot applies. The validator refuses a missing or bad locator, and the refusal tells why.
export class MuCitation extends MuElement {
  static component = 'citation';
  static styles = [freshnessSheet(), sheet(`
    :host { display: block; }
    :host([data-freshness]) figure { border-inline-start: ${NOT_CURRENT_EDGE}; }
    figure {
      margin: 0; color: var(--mu-color-text); font: var(--mu-type-body); padding: var(--mu-space-2) var(--mu-space-3);
      border-inline-start: 3px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
      display: flex; flex-direction: column; gap: var(--mu-space-1);
    }
    blockquote { margin: 0; overflow-wrap: anywhere; }
    .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    .provenance { display: flex; flex-direction: column; gap: var(--mu-space-1); }
    .provenance p { margin: 0; overflow-wrap: anywhere; }
    .provenance button {
      align-self: start; font: var(--mu-type-caption); min-height: var(--mu-size-control); padding: 0 var(--mu-space-2); cursor: pointer;
      border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2); background: transparent; color: var(--mu-color-text);
    }
    @media (forced-colors: active) {
      figure { border-color: CanvasText; } .muted { color: CanvasText; }
      .provenance button { color: ButtonText; border-color: ButtonText; }
    }
  `)];

  // The freshness state of the page (docs/contracts/freshness.md). A fill cannot set it, and a new fill keeps it.
  get freshness() {
    return this[FRESHNESS]?.record ?? null;
  }

  set freshness(value) {
    if (value !== null) clearOnSession(this);
    setFreshness(this, value, (held) => {
      const figure = this.shadowRoot?.querySelector('[part="citation"]');
      if (!figure) return;
      figure.querySelector('[part="freshness"]')?.remove();
      figure.setAttribute('aria-label', named(t('source.citation'), held));
      const line = this.#freshnessLine(held);
      if (line) figure.prepend(line);
    });
  }

  // The old locator stays in the provenance. A new locator shows with its own Open button.
  #freshnessLine(held) {
    return freshnessLine(held, this, { locatorLabel: 'freshness.new_locator' });
  }

  state() {
    return this.fill.slots?.citation ? 'default' : 'empty';
  }

  refusal(errors) {
    if (errors[0] === 'slots.citation: missing key locator') return t('source.no_address');
    if (errors[0].startsWith('slots.citation.locator:')) return t('source.bad_address');
    return super.refusal();
  }

  render(data) {
    const quote = data.quote ? el('blockquote', { part: 'quote' }, data.quote) : null;
    // The authorship slot is required, so the author always shows. With no citation slot, the text tells it.
    const empty = this.fill.slots.citation ? null : el('p', { class: 'muted', part: 'empty' }, t('source.none'));
    return [el('figure', { role: 'group', 'aria-label': named(t('source.citation'), this[FRESHNESS]), part: 'citation' },
      this.#freshnessLine(this[FRESHNESS]), quote, empty, provenance(this.fill.slots))];
  }
}

// A passage of a source document with a marked span (catalog/excerpt.json). The passage is document text, so it
// shows only as text nodes. The span starts at span_start and stops before span_end. Both count code points, the
// same as each text limit of the kit. The source and the locator come from the required citation slot.
export class MuExcerpt extends ReadMoreElement {
  static component = 'excerpt';
  static styles = [READ_MORE_CSS, sheet(`
    :host { display: block; }
    figure {
      margin: 0; color: var(--mu-color-text); font: var(--mu-type-body); padding: var(--mu-space-2) var(--mu-space-3);
      border-inline-start: 3px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
      display: flex; flex-direction: column; gap: var(--mu-space-1);
    }
    blockquote { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
    mark {
      background: transparent; color: inherit; font-weight: var(--mu-type-weight-strong);
      text-decoration: underline 2px var(--mu-color-accent); text-underline-offset: 0.2em;
    }
    .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    .span { margin: 0; overflow-wrap: anywhere; }
    .provenance { display: flex; flex-direction: column; gap: var(--mu-space-1); }
    .provenance p { margin: 0; overflow-wrap: anywhere; }
    .provenance button {
      align-self: start; font: var(--mu-type-caption); min-height: var(--mu-size-control); padding: 0 var(--mu-space-2); cursor: pointer;
      border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2); background: transparent; color: var(--mu-color-text);
    }
    @media (forced-colors: active) {
      figure { border-color: CanvasText; } .muted { color: CanvasText; }
      mark { background: Mark; color: MarkText; text-decoration-color: MarkText; forced-color-adjust: none; }
      .provenance button { color: ButtonText; border-color: ButtonText; }
    }
  `)];

  // The contract format cannot compare two fields, so the element checks the span against the passage.
  check(data) {
    if (data.span_start >= data.span_end) return ['data.span_start: must be less than span_end'];
    if (data.span_end > [...data.passage].length) return ['data.span_end: outside the passage'];
    return [];
  }

  refusal(errors) {
    const [error] = errors;
    if (error === 'data.span_end: outside the passage') return t('source.mark_outside');
    if (error === 'data.span_start: must be less than span_end') return t('source.mark_empty');
    if (error === 'slots.citation: a required slot is missing') return t('source.no_source');
    if (error === 'slots.citation: missing key locator') return t('source.no_address');
    if (error.startsWith('slots.citation.locator:')) return t('source.bad_address');
    return super.refusal();
  }

  render(data) {
    const points = [...data.passage];
    const span = points.slice(data.span_start, data.span_end).join('');
    const passage = el('blockquote', { part: 'passage' }, points.slice(0, data.span_start).join(''),
      el('mark', { part: 'mark' }, span), points.slice(data.span_end).join(''));
    // The span shows again as text, so that the mark does not depend on its style only.
    const marked = el('p', { class: 'span muted', part: 'span' }, t('source.marked', { text: span }));
    return [el('figure', { role: 'group', 'aria-label': t('source.excerpt'), part: 'excerpt' },
      ...this.readMore(passage, data.clamp), marked, provenance(this.fill.slots))];
  }
}

// The key of each state of an offline data source. The state shows as text, so it does not depend on color.
const SOURCE_STATES = Object.freeze({ ready: 'source.ready', stale: 'source.stale', empty: 'source.empty', error: 'source.error' });

// The state of an offline data source of the application (docs/contracts/data-source.md). The application fills
// it from a result of read in src/offline/source.js. The thread does not show it.
export class MuSourceStatus extends MuElement {
  static component = 'source-status';
  static styles = [sheet(`
    :host { display: block; }
    .status {
      color: var(--mu-color-text); font: var(--mu-type-body); padding: var(--mu-space-1) var(--mu-space-2);
      border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
      display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--mu-space-1) var(--mu-space-2);
    }
    .status[data-state="error"] { border-color: var(--mu-color-danger); }
    p { margin: 0; overflow-wrap: anywhere; }
    .state { font-weight: var(--mu-type-weight-strong); }
    .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    @media (forced-colors: active) { .status, .status[data-state="error"] { border-color: CanvasText; } .muted { color: CanvasText; } }
  `)];

  // The contract format cannot make one field depend on another, so the element checks the time and the reason.
  check(data) {
    if ((data.state === 'ready' || data.state === 'stale') && !data.checked) return [`data.checked: a ${data.state} source needs the time of its last read`];
    if (data.state === 'error' && !data.reason) return ['data.reason: a source with an error needs a reason'];
    return [];
  }

  state(data) {
    return { ready: 'default', stale: 'default', empty: 'empty', error: 'error' }[data.state];
  }

  render(data) {
    const time = data.checked ? el('p', { class: 'muted', part: 'checked' },
      data.state === 'stale' ? t('source.last_checked', { time: data.checked }) : t('source.checked', { time: data.checked })) : null;
    const empty = data.state === 'empty' ? el('p', { part: 'empty' }, t('source.no_records')) : null;
    const reason = data.reason ? el('p', { part: 'reason' }, kitMessage(data.reason, 'source')) : null;
    return [el('div', { class: 'status', role: 'status', 'aria-label': data.label, part: 'source', 'data-state': data.state },
      el('p', { class: 'muted', part: 'label' }, data.label), el('p', { class: 'state', part: 'state' }, t(SOURCE_STATES[data.state])),
      empty, reason, time)];
  }
}

// The key of each state of an action in the offline queue, and of its note. No state shows as done.
const QUEUE_STATES = Object.freeze({ queued: 'action.pending', sent: 'action.pending', stalled: 'action.pending',
  unresolved: 'action.pending', stopped: 'action.stopped', rejected: 'action.not_done', unreadable: 'queue.unreadable' });
const QUEUE_NOTES = Object.freeze({ queued: 'action.waiting', stalled: 'action.no_receipt', rejected: 'queue.rejected' });
// The actions of the offline queue of the application (docs/contracts/offline-queue.md). The application fills it
// with queueFill in src/offline/queue.js after each change of its queue. The thread does not show it. A button
// sends a mu-queue-step event, and the queue does the step.
export class MuActionQueue extends MuElement {
  static component = 'action-queue';
  // The steps that a person can do for each state, with the keys of the word and the name of each button.
  static #steps = Object.freeze({
    queued: [[{ part: 'cancel' }, 'action.cancel', 'action.cancel_name']],
    sent: [],
    stalled: [[{ part: 'retry' }, 'action.retry', 'action.retry_name'], [{ part: 'cancel' }, 'action.cancel', 'action.cancel_name']],
    unresolved: [[{ part: 'retry' }, 'action.retry', 'action.retry_name']],
    stopped: [[{ part: 'dismiss' }, 'queue.dismiss', 'queue.dismiss_name']],
    rejected: [[{ part: 'dismiss' }, 'queue.dismiss', 'queue.dismiss_name']],
    unreadable: [[{ part: 'dismiss' }, 'queue.dismiss', 'queue.dismiss_name']],
  });
  static styles = [sheet(`
    :host { display: block; }
    .queue {
      color: var(--mu-color-text); font: var(--mu-type-body); padding: var(--mu-space-2) var(--mu-space-3);
      border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
      display: flex; flex-direction: column; gap: var(--mu-space-2);
    }
    p, ul { margin: 0; padding: 0; }
    ul { list-style: none; display: flex; flex-direction: column; gap: var(--mu-space-2); }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-1) var(--mu-space-2); overflow-wrap: anywhere; }
    .name { font-weight: var(--mu-type-weight-strong); }
    .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    li:is([data-state="rejected"], [data-state="stopped"], [data-state="unreadable"]) .state { color: var(--mu-color-danger); }
    button {
      font: var(--mu-type-body); min-height: var(--mu-size-control); min-width: var(--mu-size-control); padding: var(--mu-space-1) var(--mu-space-3);
      border-radius: var(--mu-radius-2); border: 1px solid var(--mu-color-accent); background: transparent;
      color: var(--mu-color-accent); cursor: pointer;
    }
    @media (forced-colors: active) {
      .queue { border-color: CanvasText; }
      .muted, li:is([data-state="rejected"], [data-state="stopped"], [data-state="unreadable"]) .state { color: CanvasText; }
      button { background: ButtonFace; color: ButtonText; border-color: ButtonText; forced-color-adjust: none; }
    }
  `)];

  // The step that had the focus before a new fill, as [key, step].
  #focused = null;

  // Each action has a different key, so a step names one action.
  check(data) {
    if (data.recovery?.some((item) => item.data.state !== 'unreadable')) {
      return ['data.recovery: each entry must be unreadable'];
    }
    const keys = [...data.actions, ...(data.recovery ?? [])].map((item) => item.data.key);
    return new Set(keys).size === keys.length ? [] : ['data.actions: two actions have the same key'];
  }

  state(data) {
    const states = [...data.actions, ...(data.recovery ?? [])].map((item) => item.data.state);
    if (states.some((state) => ['rejected', 'stopped', 'unreadable'].includes(state))) return 'error';
    return states.length ? 'pending' : 'empty';
  }

  render(data) {
    // The nodes of the fill before this one are still in the shadow root.
    const active = this.shadowRoot.activeElement;
    this.#focused = active?.dataset.step ? [active.dataset.key, active.dataset.step] : null;
    const entries = [...data.actions, ...(data.recovery ?? [])];
    const rejected = entries.filter((item) => ['rejected', 'stopped'].includes(item.data.state)).length;
    const unreadable = entries.filter((item) => item.data.state === 'unreadable').length;
    const waiting = entries.length - rejected - unreadable;
    const counts = [[waiting, 'queue.count_pending'], [rejected, 'queue.count_not_done'], [unreadable, 'queue.count_unreadable']]
      .filter(([count]) => count).map(([count, key]) => t(key, { count }));
    const summary = counts.length ? t('queue.summary', { counts: between(counts, t('common.separator')) }) : t('queue.none');
    const items = entries.map(({ data: action }) => {
      // The queue writes English texts into the fill. A person sees them in the locale.
      const label = action.state === 'unreadable' ? kitMessage(action.label, 'entry') : kitMessage(action.label, 'label');
      const state = t(QUEUE_STATES[action.state]);
      const note = action.message !== undefined ? kitMessage(action.message) : QUEUE_NOTES[action.state] && t(QUEUE_NOTES[action.state]);
      const buttons = MuActionQueue.#steps[action.state].map(([attributes, word, name]) => {
        const step = attributes.part;
        const button = el('button', { type: 'button', ...attributes, 'aria-label': t(name, { name: label }) }, t(word));
        button.dataset.key = action.key;
        button.dataset.step = step;
        button.addEventListener('click', () => this.dispatchEvent(new CustomEvent('mu-queue-step',
          { bubbles: true, composed: true, detail: Object.freeze({ key: action.key, step }) })));
        return button;
      });
      return el('li', { part: 'action', 'data-state': action.state },
        el('span', { class: 'name', part: 'name' }, label),
        el('span', { class: 'state', part: 'state' }, note ? t('action.status', { state, message: note }) : state),
        action.queued ? el('span', { class: 'muted', part: 'queued' }, t('queue.queued', { time: action.queued })) : null, ...buttons);
    });
    return [el('div', { class: 'queue', role: 'group', 'aria-label': data.label, part: 'queue' },
      el('p', { class: 'muted', part: 'label' }, data.label),
      el('p', { part: 'summary', role: 'status', tabindex: '-1' }, summary),
      items.length ? el('ul', { part: 'actions', 'aria-label': t('queue.actions') }, ...items) : null)];
  }

  // A new fill makes new nodes. The focus goes back to the same step, or to the summary if the step is not there now.
  rendered() {
    const focused = this.#focused;
    this.#focused = null;
    if (!focused || !this.fill) return;
    const same = [...this.shadowRoot.querySelectorAll('button')].find((button) => button.dataset.key === focused[0] && button.dataset.step === focused[1]);
    (same ?? this.shadowRoot.querySelector('[part="summary"]'))?.focus();
  }
}

// The keys of each kind of change and of its count. The kind shows as text, so it does not depend on color.
const KINDS = Object.freeze({ added: 'diff.added', removed: 'diff.removed', changed: 'diff.changed', unchanged: 'diff.unchanged' });
const KIND_COUNTS = Object.freeze({ added: 'diff.count_added', removed: 'diff.count_removed', changed: 'diff.count_changed', unchanged: 'diff.count_unchanged' });
// A diff with more changes than this starts with each part closed.
const OPEN_LIMIT = 20;

function counts(changes) {
  const found = changes.map((item) => item.data.change);
  const words = Object.keys(KINDS).map((kind) => [kind, found.filter((value) => value === kind).length])
    .filter(([, count]) => count > 0).map(([kind, count]) => t(KIND_COUNTS[kind], { count }));
  return words.length ? between(words, t('common.separator')) : [t('diff.no_changes')];
}

export class MuDiff extends MuElement {
  static component = 'diff';
  static styles = [sheet(`
    :host { display: block; }
    .diff {
      color: var(--mu-color-text); font: var(--mu-type-body); padding: var(--mu-space-2) var(--mu-space-3);
      border: 1px solid ${EDGE}; border-radius: var(--mu-radius-2);
      display: flex; flex-direction: column; gap: var(--mu-space-2);
    }
    p { margin: 0; overflow-wrap: anywhere; }
    .title { font-weight: var(--mu-type-weight-strong); }
    .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    details[data-state] { border-block-start: 1px solid ${EDGE}; padding-block-start: var(--mu-space-2); }
    summary[part="summary"] { cursor: pointer; min-height: var(--mu-size-control); display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-1) var(--mu-space-2); }
    summary[part="summary"] .name { font-weight: var(--mu-type-weight-strong); }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--mu-space-2); }
    li { display: flex; flex-direction: column; gap: var(--mu-space-1); padding-inline-start: var(--mu-space-2);
      border-inline-start: 3px solid var(--mu-color-border); }
    li[data-state="added"] { border-inline-start-color: var(--mu-color-accent); }
    li[data-state="removed"] { border-inline-start-color: var(--mu-color-danger); }
    li[data-state="changed"] { border-inline-start-style: double; }
    .kind { font: var(--mu-type-caption); font-weight: var(--mu-type-weight-strong); }
    .head { display: flex; flex-wrap: wrap; gap: var(--mu-space-1) var(--mu-space-2); align-items: baseline; }
    .value { white-space: pre-wrap; }
    del { text-decoration: line-through; }
    ins { text-decoration: underline; }
    .provenance { display: flex; flex-direction: column; gap: var(--mu-space-1); }
    @media (forced-colors: active) {
      .diff, details[data-state], li, li[data-state] { border-color: CanvasText; } .muted { color: CanvasText; }
    }
  `)];

  // The contract format cannot compare two fields, so the element checks the values of each change.
  check(data) {
    for (const [p, part] of data.parts.entries()) {
      for (const [c, item] of part.data.changes.entries()) {
        const { change, before, after } = item.data;
        const at = `data.parts[${p}].data.changes[${c}]`;
        const has = [before !== undefined, after !== undefined];
        if (change === 'added' && (has[0] || !has[1])) return [`${at}: added needs after and no before`];
        if (change === 'removed' && (!has[0] || has[1])) return [`${at}: removed needs before and no after`];
        if (change === 'changed' && !(has[0] && has[1] && before !== after)) return [`${at}: changed needs a before and a different after`];
        if (change === 'unchanged' && !(has[0] && has[1] && before === after)) return [`${at}: unchanged needs the same before and after`];
      }
    }
    return [];
  }

  state(data) {
    return data.parts.some((part) => part.data.changes.length) ? 'default' : 'empty';
  }

  render(data) {
    const before = data.before_label ?? t('diff.before');
    const after = data.after_label ?? t('diff.after');
    const all = data.parts.flatMap((part) => part.data.changes);
    const head = [el('p', { class: 'title', part: 'title' }, data.title),
      el('p', { class: 'muted', part: 'versions' }, t('diff.versions', { before, after }))];
    if (!all.length) {
      head.push(el('p', { class: 'muted', part: 'empty' }, t('diff.none')));
      return [el('div', { class: 'diff', role: 'group', 'aria-label': data.title, part: 'diff' }, ...head, provenance(this.fill.slots))];
    }
    head.push(el('p', { class: 'muted', part: 'counts' }, t('diff.total', { counts: counts(all) })));
    const parts = data.parts.map((part) => this.#part(part.data, before, after, all.length <= OPEN_LIMIT));
    return [el('div', { class: 'diff', role: 'group', 'aria-label': data.title, part: 'diff' }, ...head, ...parts, provenance(this.fill.slots))];
  }

  // A part is a details element, so Enter and Space on its summary open and close it.
  #part(data, before, after, open) {
    const summary = el('summary', { part: 'summary' }, el('span', { class: 'name' }, data.title),
      el('span', { class: 'muted', part: 'counts' }, ...counts(data.changes)));
    const node = el('details', { part: 'part', 'data-state': data.changes.length ? 'default' : 'empty' }, summary);
    // A part with no difference starts closed.
    node.open = open && data.changes.some((item) => item.data.change !== 'unchanged');
    if (!data.changes.length) {
      node.append(el('p', { class: 'muted', part: 'empty' }, t('diff.none_part')));
      return node;
    }
    const list = el('ul', { part: 'changes' });
    for (const { data: item } of data.changes) list.append(this.#change(item, before, after));
    node.append(list);
    return node;
  }

  #change(item, before, after) {
    const shown = (value) => (value === '' ? el('span', { class: 'muted' }, t('common.no_value')) : value);
    const row = el('li', { part: 'change', 'data-state': item.change },
      el('p', { class: 'head' }, el('span', { class: 'kind', part: 'kind' }, t(KINDS[item.change])),
        el('span', { part: 'label' }, item.label)));
    if (item.change === 'unchanged') {
      row.append(el('p', { class: 'value', part: 'value' }, shown(item.before)));
      return row;
    }
    if (item.before !== undefined) {
      row.append(el('p', { class: 'value' }, el('span', { class: 'muted', part: 'version' }, before, ': '),
        el('del', { part: 'before' }, shown(item.before))));
    }
    if (item.after !== undefined) {
      row.append(el('p', { class: 'value' }, el('span', { class: 'muted', part: 'version' }, after, ': '),
        el('ins', { part: 'after' }, shown(item.after))));
    }
    return row;
  }
}

export function define(registry = customElements) {
  definePrimitives(registry);
  for (const [name, element] of [['mu-action-button', MuActionButton], ['mu-card', MuCard],
    ['mu-card-grid', MuCardGrid], ['mu-editable-form', MuEditableForm], ['mu-form-card', MuFormCard], ['mu-citation', MuCitation], ['mu-comparison', MuComparison], ['mu-diff', MuDiff],
    ['mu-dialog', MuDialog], ['mu-drawer', MuDrawer],
    ['mu-menu', MuMenu], ['mu-tooltip', MuTooltip], ['mu-toast', MuToast],
    ['mu-tabs', MuTabs], ['mu-accordion', MuAccordion],
    ['mu-app-shell', MuAppShell], ['mu-breadcrumbs', MuBreadcrumbs], ['mu-pagination', MuPagination],
    ['mu-steps', MuSteps], ['mu-progress', MuProgress],
    ['mu-run-steps', MuRunSteps], ['mu-plan', MuPlan], ['mu-approval-queue', MuApprovalQueue],
    ['mu-empty-state', MuEmptyState], ['mu-skeleton', MuSkeleton], ['mu-badge', MuBadge], ['mu-avatar', MuAvatar],
    ['mu-service-status', MuServiceStatus],
    ['mu-excerpt', MuExcerpt], ['mu-table', MuTable], ['mu-status', MuStatus], ['mu-source-status', MuSourceStatus], ['mu-action-queue', MuActionQueue], ['mu-image', MuImage], ['mu-chart', MuChart],
    ['mu-rich-text', MuRichText], ['mu-data-grid', MuDataGrid], ['mu-upload', MuUpload], ['mu-step-list', MuStepList],
    ['mu-disclosure-card', MuDisclosureCard]]) {
    if (!registry.get(name)) registry.define(name, watchConnect(element));
  }
}

// An application builds its own element on MuElement and registers it with its contract.
export { MuElement } from '../primitives/base.js';
export { register } from '../render/registry.js';
