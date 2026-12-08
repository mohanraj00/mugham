// The follow-up control of a component row (mohanraj00/mugham#279). The page binds a follow-up in code with
// bindFollowUp(root, id, { label, template }), and a fill names it in data.follow_up as { followUp, label }. Each
// row then has a button. A press of the person sends the mu-follow-up event with { followUp, label, row, ref }. The
// thread, or the page, makes the message from the binding. The element sends the event only from a click or a key
// of the person: a script call such as button.click() sends nothing.
import { followUpBinding, refText, validateFollowUp } from '../actions/follow-up.js';
import { el } from './dom.js';
import { inReplay } from '../replay/mark.js';
import { GIVEN, discardResult, sendAction, sessionCurrent, sessionHolds, sessionToken } from '../session.js';

// The engine cuts a reference text to its own limit.
export { refText };

// A slot value of the engine: text, a finite number, true or false.
const isValue = (value) => typeof value === 'string' || typeof value === 'boolean'
  || (typeof value === 'number' && Number.isFinite(value));

// The nearest node at or above node that binds the id. The walk goes up through the parent nodes, and from a shadow
// root to its host, as the walk of a bound source does.
export function followUpRoot(node, id) {
  for (let at = node; at; at = at.parentNode ?? at.host ?? null) {
    if (followUpBinding(at, id)) return at;
  }
  return null;
}

// Check the follow-up reference of a fill for an element. columns gives the names of the row values. Returns
// { errors, slots }: slots are the template slots of the binding.
export function checkFollowUp(host, reference, columns) {
  // A replay has no binding. Its buttons show the stored label and are not active.
  if (inReplay(host)) return { errors: [], slots: [] };
  const root = followUpRoot(host, reference.followUp);
  if (!root) return { errors: ['data.follow_up.followUp: no follow-up has this id above this element'], slots: [] };
  const errors = validateFollowUp(root, reference).map((error) => 'data.follow_up.' + error);
  if (errors.length) return { errors, slots: [] };
  const { slots } = followUpBinding(root, reference.followUp);
  return { errors: slots.filter((slot) => !columns.includes(slot))
    .map((slot) => `data.follow_up: the template slot ${slot} is not a column of the rows`), slots };
}

// Send the follow-up of one row from the host element. The session of the press stays with the event.
export function sendFollowUp(host, reference, row, ref) {
  sendAction(host, new CustomEvent('mu-follow-up', { bubbles: true, composed: true,
    detail: { followUp: reference.followUp, label: reference.label, row: { ...row }, ref: { ...ref } } }));
}

// True if each slot of the row has a value, so the thread can make the message.
export const followUpReady = (slots, row) => slots.every((slot) => Object.hasOwn(row, slot) && isValue(row[slot]));

// The press of each button: the host, the reference, the row getter, the ref and the slots getter.
const presses = new WeakMap();

// Send the follow-up of a button for a click or a key of the person. A script call has isTrusted false and sends
// nothing. A row with no value for a slot sends nothing. The row values are read at the press. A row of an old
// session sends nothing and one follow-up discard (src/session.js).
export function pressFollowUp(button, event) {
  const press = presses.get(button);
  if (!press || !event.isTrusted || inReplay(press.host)) return false;
  if (!press.current(press.host, press.session)) {
    discardResult(press.host, press.session, 'follow-up');
    return false;
  }
  if (!button.isConnected) return false; // The read of the page cleared the row.
  const row = press.row();
  if (!followUpReady(press.slots(), row)) return false;
  sendFollowUp(press.host, press.reference, row, press.ref);
  return true;
}

// Mark a button as disabled if its row has no value for a slot.
export function markFollowUp(button) {
  const press = presses.get(button);
  if (!press) return;
  if (!inReplay(press.host) && followUpReady(press.slots(), press.row())) button.removeAttribute('aria-disabled');
  else button.setAttribute('aria-disabled', 'true');
}

// The button of one row. slots() gives the template slots of the binding after the element checked it. row is the
// row values, or a function that gives the current row values, for a row that a person can edit.
export function followUpButton(host, reference, slots, row, ref, rowLabel) {
  const button = el('button', { type: 'button', part: 'follow-up', 'aria-label': `${reference.label}: ${rowLabel}` }, reference.label);
  const fixed = typeof row === 'function' ? null : Object.freeze({ ...row });
  // A row of the fill has the session of the fill. A row of a source has the session of its open, which is the current one.
  const given = host.fill?.data.source ? null : host[GIVEN];
  presses.set(button, { host, reference, slots, row: fixed ? () => fixed : () => Object.freeze({ ...row() }),
    ref: Object.freeze({ ...ref }), session: given ?? sessionToken(host), current: given ? sessionHolds : sessionCurrent });
  markFollowUp(button);
  button.addEventListener('click', (event) => pressFollowUp(button, event));
  return button;
}
