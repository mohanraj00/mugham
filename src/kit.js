import FILL_SCHEMA from '../catalog/schema/fill.schema.json' with { type: 'json' };
import CONTRACT_SCHEMA from '../catalog/schema/contract.schema.json' with { type: 'json' };
import { deliverReceipt, refuseAction } from './actions/action.js';
import { withUIObservationParent } from './observation.js';
import { UpdateOrder } from './update-order.js';
export { observeUI } from './observation.js';
import { formatWords } from './format.js';
import { BRAND, CONTRACTS, registeredTag } from './render/registry.js';
import { actorErrors, fillDiagnostics, fillErrors, versionKey } from './render/validate.js';
import { BOUND_CONTEXT, BOUND_VALUES, REBIND, boundDiagnostics, contextOf, fieldBinding, resolveBindings, valuesOf } from './render/bind.js';
import { correctionText, diagnostic, errorTexts } from './render/diagnostics.js';
import { arrangeErrors, declarationErrors, operationOf, stable } from './render/arrange.js';
import { briefText } from './render/brief.js';
import { LAYOUT_PARTS, areaErrors, composeDiagnostics, fillsIn } from './render/compose.js';
import { placeFreshness } from './render/freshness.js';
import { WIDTH_COLUMNS, fillRuleErrors } from './render/rules.js';
import { keepTree } from './replay/mark.js';
import { PLACE_ERRORS, SOURCE_LIMITS, sourceAt } from './render/source.js';
import { discardResult, onSessionChange, sessionAccepts, sessionGiven, sessionOfEvent, sessionSame, sessionShows, sessionStays, sessionToken } from './session.js';

function contractOf(name) {
  const contract = typeof name === 'string' ? CONTRACTS[name] : undefined;
  if (!contract) throw new TypeError(`component: no contract has the name ${String(name)}`);
  return contract;
}

// The contract of a component that a model can fill. The schema helpers and mount() also serve model output.
function modelContractOf(name) {
  const contract = contractOf(name);
  if (contract.page_only) throw new TypeError(`component: only page code can fill ${name}. Create its element and set its fill`);
  return contract;
}

function actorOf(actor) {
  return { type: actor.type, id: actor.id, ...(Object.hasOwn(actor, 'name') ? { name: actor.name } : {}) };
}

function buildFill(name, data, { version, slots } = {}, actor = null) {
  const contract = contractOf(name);
  if (actor && contract.slots?.authorship) slots = { ...slots, authorship: actorOf(actor) };
  return { component: name, version: version === undefined ? contract.version : version, data,
    ...(slots === undefined ? {} : { slots }) };
}

export function fill(name, data, options) {
  return buildFill(name, data, options);
}

export function createKit({ actor } = {}) {
  if (actor == null) throw new TypeError('actor: a trusted actor is necessary');
  const errors = actorErrors(actor);
  if (errors.length) throw new TypeError('actor: ' + errors.join('; '));
  const bound = actorOf(actor);
  return {
    fill,
    outer: (name, data, options) => buildFill(name, data, options, bound),
    mount: (name, data, options) => mount(name, data, { ...options, actor: bound }),
  };
}

// values and bound give the values that the page bound for this fill (docs/contracts/tree.md, "The meaning of a bound
// value"). The element keeps a frozen copy of them, and it checks each later fill against that copy too.
export function mount(name, data, { values, bound, ...options } = {}) {
  modelContractOf(name);
  const context = contextOf(values, bound, CONTRACTS, 'mount');
  const element = mountFill(name, data, options, context);
  if (context) {
    const order = new UpdateOrder();
    // New bound values for this element (docs/contracts/tree.md, "The update of a bound value"). Returns the errors.
    element.updateValues = (given, sequence) => order.run(element, sequence, () => readValues(element[BOUND_CONTEXT].values, given, [element]), ({ shown }) => showValues(shown));
  }
  return element;
}

// The checks of new bound values against each bound map and each element that shows one. Returns { errors, entries }. entries has
// the new values, and shown with the new context of each element and if the element shows a changed value. It changes nothing.
function readValues(current, given, elements, maps = []) {
  let values;
  try {
    values = valuesOf(given, 'values');
  } catch (error) {
    return { errors: [error.message] };
  }
  const names = Object.keys(values);
  const missing = names.filter((name) => !Object.hasOwn(current, name));
  if (missing.length) return { errors: missing.map((name) => `values.${name}: no value has this binding name`) };
  const next = Object.freeze(Object.assign(Object.create(null), current, values));
  const errors = [];
  const shown = [];
  const contexts = new Map();
  const contextFor = (bound) => {
    if (!contexts.has(bound)) {
      contextOf(next, bound, CONTRACTS, 'values');
      // The context keeps the object of each binding that did not change, so the next update finds the elements that show it.
      contexts.set(bound, Object.freeze({ values: next, bound }));
    }
    return contexts.get(bound);
  };
  try {
    for (const bound of maps) contextFor(bound);
    for (const element of elements) {
      const before = element[BOUND_CONTEXT];
      const context = contextFor(before.bound);
      const old = new Set(names.map((name) => before.values[name]));
      const shows = element.fill !== null && [...element[BOUND_VALUES]?.values() ?? []].some((binding) => old.has(binding));
      if (shows) {
        const found = boundDiagnostics(element.fill, CONTRACTS, context);
        errors.push(...(found.errors.length ? errorTexts(found.errors) : element.check(found.fill.data)).map((error) => `${element.fill.component}: ${error}`));
        // A form and a grid keep their fields and the edits of the person, so a label that the person read stays.
        const shownLabels = element[BOUND_VALUES];
        for (const [path, { label }] of typeof element.update === 'function' ? found.bound : []) {
          if (shownLabels.get(path)?.label !== label) errors.push(`${element.fill.component}: ${path}: the label of a bound value in a mounted form does not change`);
        }
        if (hasBusy(element)) errors.push(`${element.fill.component}: the element has a pending action or an open confirm step`);
      }
      shown.push({ element, context, shows });
    }
  } catch (error) {
    return { errors: [error.message] };
  }
  return { errors, entries: { values: next, shown } };
}

function showValues(shown) {
  for (const { element, context, shows } of shown) {
    if (shows) element[REBIND](context);
    else element[BOUND_CONTEXT] = context;
  }
  return false;
}

function mountFill(name, data, { actor = null, parent, slot, action, ...options }, context) {
  const value = buildFill(name, data, options, actor);
  const tag = registeredTag(name) ?? `mu-${name}`;
  if (globalThis.customElements?.get(tag)?.component !== name) {
    throw new TypeError(`mount: no defined element for ${name}`);
  }
  const element = document.createElement(tag);
  element.actor = actor;
  if (slot !== undefined) element.slot = slot;
  if (action !== undefined) {
    if (!('action' in element)) throw new TypeError(`mount: ${name} does not support an action binding`);
    element.action = action;
  }
  if (context) element[BOUND_CONTEXT] = context;
  withUIObservationParent(element, parent, () => { element.fill = value; });
  parent?.append(element);
  return element;
}

const handled = new WeakSet();

export function onAction(root, handler) {
  return connectActions(root, handler, () => true);
}

// takes(event) tells if the handler can have the action. If no handler takes it, the element shows that nothing was sent.
function connectActions(root, handler, takes) {
  const listen = (event) => {
    const element = event.composedPath?.()?.[0] ?? event.target;
    const request = event.detail;
    if (typeof element?.receipt !== 'function' || typeof request?.id !== 'string'
      || typeof request.tool !== 'string' || handled.has(event)) return;
    if (!takes(event)) {
      queueMicrotask(() => { if (!handled.has(event)) refuseAction(element, request); });
      return;
    }
    handled.add(event);

    const { id, tool, arguments: args } = request;
    return deliverReceipt(element, request, () => handler(tool, args, id, request, element));
  };
  root.addEventListener('mu-action', listen);
  return () => root.removeEventListener('mu-action', listen);
}

// Connects the action elements below root to an offline queue (docs/contracts/offline-queue.md). Each action goes
// through the queue, online and offline. The queue gives the pending detail and the receipt to the element.
// Returns a function that removes the listeners. A session change or a sign-out (src/session.js) closes the queue
// and removes the listeners, so the queue of the old principal sends nothing more. Its records stay in the store.
// The queue has one principal, so it takes an action or a step only from an element of its own session.
export function queueActions(root, queue) {
  const given = sessionGiven(root);
  // A root can move with no kit element below it, so the queue asks before each send. If read does not agree, it only waits.
  const stays = () => sessionSame(root, given) && (sessionShows(root) || null);
  const takes = (event) => sessionSame(root, given) && sessionOfEvent(event) === sessionToken(root).binding;
  const stopActions = connectActions(root, (tool, args, id, request, element) => queue.perform(request, element), takes);
  const stopSteps = queue.listen(root, takes, stays);
  let stopped = false;
  let stopSession = null;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    stopActions();
    stopSteps();
    stopSession?.();
  };
  stopSession = onSessionChange(root, () => {
    stop();
    queue.close();
  });
  return stop;
}

// With values, the check reads each bound value of the fill, as mount does with the same values and bound.
export function validateFill(value, options) {
  return errorTexts(checkFill(value, options));
}

export function checkFill(value, { values, bound } = {}) {
  const context = contextOf(values, bound, CONTRACTS, 'fill check');
  return context ? boundDiagnostics(value, CONTRACTS, context).errors : fillDiagnostics(value, CONTRACTS);
}

export function correction(errors, options) {
  return correctionText(errors, options);
}

// Check a fill and the composition rules of docs/contracts/composition.md. width is the declared width of the part
// of the page that shows the fill: narrow, medium or wide. Returns the fill errors first. With no fill error, it
// returns the rule errors. Each rule error ends with "(rule <code>)".
export function validateComposition(value, { width, values, bound } = {}) {
  if (width !== undefined && !Object.hasOwn(WIDTH_COLUMNS, width)) {
    throw new TypeError('validateComposition: width must be narrow, medium or wide');
  }
  const context = contextOf(values, bound, CONTRACTS, 'validateComposition');
  if (context) {
    const { errors, fill: shown } = boundDiagnostics(value, CONTRACTS, context);
    return errors.length ? errorTexts(errors) : fillRuleErrors(shown, '', width);
  }
  const errors = fillErrors(value, CONTRACTS);
  return errors.length ? errors : fillRuleErrors(value, '', width);
}

// A copy of a valid surface declaration, so that a later change of the page object does not change the bounds.
function declarationOf(declaration) {
  const errors = [...declarationErrors(declaration, CONTRACTS), ...areaErrors(declaration, CONTRACTS)];
  if (declaration?.actor != null) errors.push(...actorErrors(declaration.actor).map((error) => 'actor: ' + error));
  if (errors.length) throw new TypeError('surface: ' + errors.join('; '));
  const values = declaration.values === undefined ? undefined : valuesOf(declaration.values, 'surface: values');
  const place = ({ name, allow, width, bound }, path, more) => {
    const context = contextOf(values, bound, CONTRACTS, 'surface', `surface: ${path}.bound`);
    return Object.freeze({ name, allow: Object.freeze([...allow]), ...more, ...(width === undefined ? {} : { width }),
      ...(context ? { bound: context.bound } : {}) });
  };
  const lists = (object) => Object.freeze(Object.fromEntries(Object.entries(object ?? {})
    .map(([key, list]) => [key, Object.freeze([...list])])));
  return Object.freeze({
    regions: (declaration.regions ?? []).map((region, index) => place(region, `regions[${index}]`, { max: region.max })),
    compose: (declaration.compose ?? []).map((area, index) => place(area, `compose[${index}]`,
      { children: lists(area.children), max_depth: area.max_depth, max_nodes: area.max_nodes })),
    fixed: Object.freeze([...(declaration.fixed ?? [])]),
    sources: lists(declaration.sources),
    ...(values === undefined ? {} : { values }),
    actions: Object.freeze(Object.fromEntries(Object.entries(declaration.actions ?? {})
      .map(([id, binding]) => [id, structuredClone(binding)]))),
    ...(declaration.actor == null ? {} : { actor: actorOf(declaration.actor) }),
  });
}

// Check an arrange fill against a surface declaration { regions, actions, actor, values }. docs/contracts/tree.md gives
// the rules. Returns a list of errors with paths, or an empty list. An invalid declaration causes a TypeError.
export function validateArrange(value, declaration) {
  return arrangeErrors(value, declarationOf(declaration), CONTRACTS);
}

// Check a compose fill { compose, root } against a surface declaration with compose areas. docs/contracts/tree.md,
// "Compose", gives the rules. Returns a list of errors { path, code, message }, as checkFill does, or an empty list. An
// invalid declaration causes a TypeError.
export function validateCompose(value, declaration) {
  return composeDiagnostics(value, declarationOf(declaration), CONTRACTS);
}

// The surface and the arrange item that made each element of a region: { owner, key }. The key is the item as
// a stable text.
const arranged = new WeakMap();
// The newest surface over each root and over each region element. Only that surface can arrange a region.
const newest = new WeakMap();
// The default content of the page in each region element: the nodes that no arrange fill made.
const defaults = new WeakMap();
// The tree that a compose fill made in each area element: { owner, nodes }. nodes maps the path of each node to its
// { element, key }.
const trees = new WeakMap();
const BUSY = new Set(['pending', 'confirm']);

// The reuse key of an arrange item: the item as a stable text, with the version of each fill as its version key.
// The walk follows the contract of each fill, as the fill check does. Thus only a fill gets a version key, and a
// data field with the name version keeps its text. Two items that the version rule finds equal have one key, and a
// kept action keeps its state. The item passed the fill check, so each value has the shape of its field.
function itemKey(item) {
  const keyedValue = (value, field) => {
    if (field?.type === 'component') return keyedFill(value);
    if (field?.type === 'list' && Array.isArray(value)) return value.map((each) => keyedValue(each, field.items));
    if (field?.type === 'record') return keyedData(value, field.fields);
    return value;
  };
  const keyedData = (data, fields) => (data !== null && typeof data === 'object' && !Array.isArray(data)
    ? Object.fromEntries(Object.entries(data).map(([key, value]) => [key, keyedValue(value, fields?.[key])])) : data);
  const keyedFill = (fill) => ({ ...fill,
    ...(typeof fill.version === 'string' ? { version: versionKey(fill.version) } : {}),
    data: keyedData(fill.data, CONTRACTS[fill.component]?.data) });
  return stable(keyedFill(item));
}

// Returns true for an element of the kit with a fill: its render, not page markup, gives its data-state.
const isKitElement = (element) => element.constructor?.[BRAND] === true && element.fill != null;

// Returns true if node, or an element below it at any depth, is busy: an action that is pending or that waits
// for a confirm step. Only a control that the kit made counts: an element of the kit with a fill, or an element
// in the shadow root of such an element, for example a decision row of an approval queue. Thus a data-state in
// page markup does not count. The walk also goes into the open shadow root of each element. It does not go into an
// element of kept.
function hasBusy(node, kept = []) {
  if (node.nodeType !== 1) return false;
  const roots = [[node, false]];
  while (roots.length) {
    const [root, inKit] = roots.pop();
    const elements = root === node ? [node, ...node.querySelectorAll('*')] : [...root.querySelectorAll('*')];
    for (const element of elements) {
      if (kept.some((each) => each.contains(element))) continue;
      const kit = isKitElement(element);
      if ((kit || inKit) && BUSY.has(element.dataset?.state)) return true;
      if (element.shadowRoot) roots.push([element.shadowRoot, kit]);
    }
  }
  return false;
}

// The service operation of an action element, as a stable text of its tool and its bound arguments, or null if
// the element has no bound action.
function elementOperation(element) {
  const action = element.action;
  if (action === null || typeof action !== 'object' || typeof action.tool !== 'string') return null;
  return operationOf(action.tool, action.arguments);
}

// The operations of the bound action elements below root that stay on the page after a fill of place: each
// element outside place, and each element in kept, the nodes of place that the fill keeps. A kept node with its own
// binding is the element of its item, so it does not count. The walk does not go into an action element, because
// its controls belong to its own action.
function stayingOperations(root, place, kept) {
  const found = new Set();
  const walk = (node) => {
    if (node === place) {
      for (const child of kept) if (elementOperation(child) === null) walk(child);
      return;
    }
    const operation = elementOperation(node);
    if (operation !== null) {
      found.add(operation);
      return;
    }
    for (const child of node.children) walk(child);
    if (node.shadowRoot) for (const child of node.shadowRoot.children) walk(child);
  };
  for (const child of root.children) walk(child);
  if (root.shadowRoot) for (const child of root.shadowRoot.children) walk(child);
  return found;
}

// Put nodes in parent in their order, and remove each other child. A node that is already in its place does not move,
// so it keeps its open confirm step. Returns false, with no further change, when stays gives false.
function placeNodes(parent, nodes, stays) {
  for (const node of [...parent.childNodes]) if (!nodes.includes(node)) node.remove();
  let next = parent.firstChild;
  for (const node of nodes) {
    if (!stays()) return false;
    if (node === next) next = next.nextSibling;
    else parent.insertBefore(node, next);
  }
  return true;
}

// The nodes that placeNodes takes off the page and puts in parent again, or puts in parent for the first time.
function movedNodes(parent, nodes) {
  const left = [...parent.childNodes].filter((node) => nodes.includes(node));
  return nodes.filter((node) => {
    const index = left.indexOf(node);
    if (index >= 0) left.splice(index, 1);
    return index !== 0;
  });
}

// Returns true if the tree moves a kept element that is busy. A move takes the element off the page for a moment, and
// this can end its open step. moved is true if the element of the entry, or an element above it, moves.
function movesBusy({ element, children }, moved) {
  if (!children) return moved && Boolean(element) && hasBusy(element);
  const list = moved || !element ? null : movedNodes(element, children.map((child) => child.element));
  return children.some((child) => movesBusy(child, !list || list.includes(child.element)));
}

// The nodes of a checked tree, each parent before its children: { path, item, children, slot, key }. item is the node
// without its children, and children is null for a leaf. slot is the name of the tab that shows the node.
function treeEntries(root) {
  const entries = [];
  const walk = ({ children, ...item }, path, slot) => {
    const entry = { path, item, children: null, slot, key: itemKey(item) };
    entries.push(entry);
    if (LAYOUT_PARTS.includes(item.component)) {
      entry.children = children.map((child, index) => walk(child, `${path}.children[${index}]`,
        item.component === 'tabs' ? item.data.tabs[index].name : ''));
    }
    return entry;
  };
  walk(root, 'root', '');
  return entries;
}

// An error text of an element as an error of the node at path.
function elementDiagnostic(path, error) {
  const [field, ...detail] = error.split(': ');
  return diagnostic(field ? `${path}.${field}` : path, 'not-allowed-value', detail.join(': '));
}

// The errors of one node for the sources and the follow-ups that the page bound at or above place, at each depth of its
// fill. An element reads these bindings only when it connects, and a refusal there would leave a part of the tree.
function placeDiagnostics(item, path, place) {
  return fillsIn(item, CONTRACTS, path).flatMap(({ component, data, path: at, sources }) => {
    const found = sources.map(([value, to, operations]) => sourceAt(place, value, operations, to));
    const errors = found.flatMap((each) => each.errors);
    if (errors.length) return errors;
    const type = globalThis.customElements?.get(registeredTag(component) ?? `mu-${component}`);
    return (type?.[PLACE_ERRORS]?.(data, place, found[0]?.declared ?? null) ?? []).map((error) => elementDiagnostic(at, error));
  });
}

// Find the one element of each fixed region. A tree replaces the content of an area, so no fixed region is in a region
// or an area, and no region or area is in a fixed region.
function fixedPlaces(root, names, places) {
  const all = [...root.querySelectorAll('[data-mu-fixed]')];
  return new Map(names.map((name) => {
    const found = all.filter((each) => each.dataset.muFixed === name);
    if (found.length !== 1) throw new TypeError(`surface: the fixed region ${name} must have exactly one element`);
    for (const [other, place] of places) {
      if (place.contains(found[0])) throw new TypeError(`surface: ${other} holds the fixed region ${name}`);
      if (found[0].contains(place)) throw new TypeError(`surface: the fixed region ${name} holds ${other}`);
    }
    return [name, found[0]];
  }));
}

// Declare the regions of a surface below root. Each region is the element with the attribute data-mu-region and
// the name of the region. Its children are the default content of the page. surface.arrange(value) checks an
// arrange fill. With no error, it puts the items in the region in their order. With an error, the region keeps
// its earlier content. Returns the list of errors.
// A compose area is also an element with data-mu-region. surface.compose(value) checks a compose tree and shows it in
// its area. A fixed region is the element with data-mu-fixed and its name. No tree changes it.
export function surface(root, declaration) {
  if (typeof root?.querySelectorAll !== 'function') throw new TypeError('surface: root must be an element');
  const bounds = declarationOf(declaration);
  const places = new Map();
  for (const [kind, { name }] of [...bounds.regions.map((each) => ['region', each]), ...bounds.compose.map((each) => ['area', each])]) {
    const found = [...root.querySelectorAll('[data-mu-region]')].filter((each) => each.dataset.muRegion === name);
    if (found.length !== 1) throw new TypeError(`surface: the ${kind} ${name} must have exactly one element`);
    places.set(name, found[0]);
  }
  // A fill of a region removes its earlier content. Thus a region element cannot hold another region element,
  // because a fill of the outer region would remove the inner region from the page.
  for (const [name, place] of places) {
    const inner = place.querySelector('[data-mu-region]');
    if (inner) throw new TypeError(`surface: the region ${name} holds the region ${String(inner.dataset.muRegion).slice(0, 40)}`);
  }
  const fixed = fixedPlaces(root, bounds.fixed, places);
  // The identity of this surface. A second surface() over the same root can bind an action id again with a
  // different binding or actor. Thus an arrange fill keeps only the elements that this surface made.
  const owner = {};
  // A later surface over the same root or over the same region element replaces this surface.
  newest.set(root, owner);
  // The bound values belong to the session of each region now.
  const given = new Map([...places].map(([name, place]) => [name, sessionGiven(place)]));
  for (const place of places.values()) {
    newest.set(place, owner);
    const known = defaults.has(place);
    // With no arranged item in the region, its children now are the default content.
    if (!known || ![...place.childNodes].some((node) => arranged.has(node))) {
      defaults.set(place, [...place.childNodes].filter((node) => !arranged.has(node)));
    }
    if (known) continue;
    // A session change or a sign-out puts the default content of the page back in each region that the session governs,
    // also in a region of an earlier surface. A region can have a nearer session than root.
    const clear = () => place.replaceChildren();
    onSessionChange(place, () => {
      const kept = defaults.get(place);
      if (place.childNodes.length === kept.length && kept.every((node, index) => place.childNodes[index] === node)) return null;
      clear();
      return () => place.replaceChildren(...kept);
    }, clear);
  }
  // The reason why this surface cannot change the place with the name now, as { code, detail }, or null. kind is region
  // or area. The code late-result is for a result of an older surface or session, and page-state can end later.
  const blocked = (name, kind, work) => {
    const place = places.get(name);
    // A model response for an older surface can come late. It cannot use the bindings of that surface.
    if (newest.get(root) !== owner || newest.get(place) !== owner) {
      return { code: 'late-result', detail: `a newer surface replaces this surface, so it cannot ${work}` };
    }
    if (bounds.values && !sessionSame(place, given.get(name))) {
      return { code: 'late-result', detail: 'the values of this surface belong to an earlier session, so call surface again' };
    }
    // Page code can move a region element. A region outside the root of this surface is not a region of it.
    return !root.contains(place) || place.dataset.muRegion !== name
      ? { code: 'page-state', detail: `the ${kind} ${name} is not below the root of this surface` } : null;
  };
  // The newest bound values of the page, and the order of their updates.
  let current = bounds.values;
  const order = new UpdateOrder();
  return Object.freeze({
    regions: Object.freeze(bounds.regions.map(({ name }) => name)),
    areas: Object.freeze(bounds.compose.map(({ name }) => name)),
    // With a session bound above the region, give the session value of the call that asked for the fill as
    // options.session. A fill with a missing or a different value is refused, and the regions do not change.
    arrange(value, options) {
      const target = places.get(value?.arrange) ?? root;
      const late = () => {
        discardResult(target, null, 'arrange');
        return ['(arrange): the fill does not belong to the current session'];
      };
      if (!sessionAccepts(target, options?.session)) return late();
      const session = sessionToken(target);
      const errors = arrangeErrors(value, bounds, CONTRACTS);
      if (errors.length) return errors;
      const place = places.get(value.arrange);
      const block = blocked(value.arrange, 'region', 'arrange a region');
      if (block) return [`(arrange): ${block.detail}`];
      // An element that an earlier arrange fill made keeps its node if the new fill has the same item. Thus it
      // keeps the state that a person or the page gave it: the idempotency key of an action, an open confirm
      // step, a receipt, the confirmed values of a data grid or a collapsed card.
      const earlier = [...place.children].filter((node) => arranged.get(node)?.owner === owner);
      const keys = value.items.map(itemKey);
      const nodes = keys.map((key) => {
        const index = earlier.findIndex((node) => arranged.get(node).key === key);
        return index < 0 ? null : earlier.splice(index, 1)[0];
      });
      // A busy action stays on the page until it ends. The check reads each node that the fill does not keep, at
      // each depth: the default content of the page, an arranged node and the elements in them.
      if ([...place.childNodes].some((node) => !nodes.includes(node) && hasBusy(node))) {
        return ['(arrange): the region has a pending action or an open confirm step, and the fill does not keep it'];
      }
      // The page binding is the one owner of an action. If an element that stays below root already has the
      // operation of an item, a second element would send the same action with a second idempotency key.
      const staying = stayingOperations(root, place, nodes.filter(Boolean));
      const doubled = value.items.flatMap(({ action }, index) => {
        if (action === undefined || nodes[index]) return [];
        const { tool, arguments: args } = bounds.actions[action];
        return staying.has(operationOf(tool, args))
          ? [`items[${index}].action: an element outside this fill already has the action ${action}`] : [];
      });
      if (doubled.length) return doubled;
      // The kit fills the new elements in a container that is not on the page. Thus the earlier content stays
      // on the page during the checks of the elements, and no event of a refused element reaches the page.
      const holder = document.createElement('div');
      const { bound } = bounds.regions.find(({ name }) => name === value.arrange);
      const context = current ? Object.freeze({ values: current, bound }) : null;
      try {
        value.items.forEach(({ action, component, version, data, slots }, index) => {
          if (nodes[index]) return;
          const element = withUIObservationParent(holder, place, () => mountFill(component, data, { version, slots, actor: bounds.actor ?? null, parent: holder,
            ...(action === undefined ? {} : { action: bounds.actions[action] }) }, context));
          arranged.set(element, { owner, key: keys[index] });
          nodes[index] = element;
          // An element can also refuse a fill for a rule of its own, for example a description that is not the
          // description of the binding. It shows a refusal and does not throw.
          if (element.dataset.state === 'refused') {
            const shown = context ? resolveBindings({ component, version, data }, CONTRACTS, context).fill.data : data;
            const own = typeof element.check === 'function' ? element.check(shown) : [];
            errors.push(...(own.length ? own.map((error) => `items[${index}].${error}`)
              : [`items[${index}]: the component refused the fill`]));
          }
        });
      } catch (error) {
        return [`(arrange): ${error.message}`];
      }
      if (errors.length) return errors;
      // The code of a page component can change the session during the mount or the connect.
      const stays = () => sessionStays(place, session);
      return placeNodes(place, nodes, stays) && stays() ? [] : late();
    },
    // Give new bound values (docs/contracts/tree.md, "The update of a bound value"). Each element that shows a changed value
    // shows the new one. Returns a list of errors. With an error, nothing changes.
    updateValues(values, sequence) {
      return order.run(root, sequence, () => {
        if (!current) return { errors: ['(updateValues): the surface has no bound values'] };
        for (const [name] of places) {
          const block = blocked(name, bounds.compose.some((area) => area.name === name) ? 'area' : 'region', 'update its values');
          if (block) return { errors: [`(updateValues): ${block.detail}`] };
        }
        const elements = [...places.values()].flatMap((place) => [...place.querySelectorAll('*')])
          .filter((element) => arranged.get(element)?.owner === owner && element[BOUND_CONTEXT]);
        return readValues(current, values, elements, [...bounds.regions, ...bounds.compose].map(({ bound }) => bound));
      }, (entries) => {
        current = entries.values;
        return showValues(entries.shown);
      });
    },
    // Set the freshness state of the page for a region or an area (docs/contracts/freshness.md): a record, or null for
    // no statement. A fill cannot set it. Throws a TypeError for a record that is not valid, after the place shows the
    // state unknown.
    freshness(name, record) {
      if (!places.has(name)) throw new TypeError(`freshness: the surface has no region or area ${String(name).slice(0, 40)}`);
      const block = blocked(name, bounds.compose.some((area) => area.name === name) ? 'area' : 'region', 'set a freshness state');
      if (block) throw new TypeError(`freshness: ${block.detail}`);
      placeFreshness(places.get(name), record, onSessionChange);
    },
    // Check a compose tree { compose, root } and show it in its area. The kit shows no part of a refused tree. Returns a
    // list of errors { path, code, message }, as validateCompose does. Give options.session as for arrange.
    compose(value, options) {
      const target = places.get(value?.compose) ?? root;
      // The one place that sets what the area shows after a refused tree: its earlier content.
      const refused = (errors) => errors;
      const pageState = (detail) => [diagnostic('(compose)', 'page-state', detail)];
      const late = () => {
        discardResult(target, null, 'compose');
        return [diagnostic('(compose)', 'late-result', 'the tree does not belong to the current session')];
      };
      if (!sessionAccepts(target, options?.session)) return late();
      const session = sessionToken(target);
      const errors = composeDiagnostics(value, bounds, CONTRACTS);
      if (errors.length) return refused(errors);
      const place = places.get(value.compose);
      const block = blocked(value.compose, 'area', 'compose an area');
      if (block) return [diagnostic('(compose)', block.code, block.detail)];
      for (const [name, element] of fixed) {
        if (!root.contains(element) || element.dataset.muFixed !== name || place.contains(element)) {
          return pageState(`the fixed region ${name} is not in its place`);
        }
      }
      const entries = treeEntries(value.root);
      for (const { item, path } of entries) errors.push(...placeDiagnostics(item, path, place));
      if (errors.length) return refused(errors);
      // A node keeps its element and its state if the earlier tree of this surface has the same node at the same path.
      // An action keeps its element also at a different path. A new element would have a new idempotency key, so a
      // person could send a completed action again.
      const earlier = trees.get(place)?.owner === owner ? trees.get(place).nodes : new Map();
      for (const entry of entries) {
        const found = earlier.get(entry.path)?.key === entry.key ? earlier.get(entry.path)
          : entry.item.action !== undefined && [...earlier.values()].find(({ key }) => key === entry.key);
        if (found && place.contains(found.element)) entry.element = found.element;
      }
      const kept = entries.filter(({ element, children }) => element && !children).map(({ element }) => element);
      if ([...place.childNodes].some((node) => hasBusy(node, kept))) {
        return pageState('the area has a pending action or an open confirm step, and the tree does not keep it');
      }
      if (movesBusy(entries[0], entries[0].element?.parentNode !== place)) {
        return pageState('the tree moves a pending action or an open confirm step');
      }
      const staying = stayingOperations(root, place, kept);
      for (const { path, item: { action }, element } of entries) {
        if (action === undefined || element) continue;
        const { tool, arguments: args } = bounds.actions[action];
        if (staying.has(operationOf(tool, args))) {
          errors.push(diagnostic(path + '.action', 'duplicate-value', `an element outside this tree already has the action ${action}`));
        }
      }
      if (errors.length) return refused(errors);
      // As for arrange, the kit fills each new element in a container that is not on the page.
      const holder = document.createElement('div');
      const { bound } = bounds.compose.find(({ name }) => name === value.compose);
      const context = current ? Object.freeze({ values: current, bound }) : null;
      try {
        for (const entry of entries) {
          if (entry.element) continue;
          const { action, component, version, data, slots } = entry.item;
          const element = withUIObservationParent(holder, place, () => mountFill(component, data, { version, slots, actor: bounds.actor ?? null, parent: holder,
            ...(action === undefined ? {} : { action: bounds.actions[action] }) }, context));
          arranged.set(element, { owner, key: entry.key });
          entry.element = element;
          if (element.dataset.state !== 'refused') continue;
          const shown = context ? resolveBindings({ component, version, data }, CONTRACTS, context).fill.data : data;
          const own = typeof element.check === 'function' ? element.check(shown) : [];
          errors.push(...(own.length ? own : [': the component refused the fill']).map((error) => elementDiagnostic(entry.path, error)));
        }
      } catch (error) {
        return pageState(error.message);
      }
      if (errors.length) return refused(errors);
      // Put the children in each layout part, the inner parts first. Then the root takes the place of the earlier content.
      const stays = () => sessionStays(place, session);
      for (const { element, slot } of entries) if (element.slot !== slot) element.slot = slot;
      for (const { element, children } of entries.toReversed()) {
        if (children && !placeNodes(element, children.map((child) => child.element), stays)) return late();
      }
      trees.set(place, { owner, nodes: new Map(entries.map(({ path, key, element }) => [path, { key, element }])) });
      keepTree(place, entries[0]);
      return placeNodes(place, [entries[0].element], stays) && stays() ? [] : late();
    },
  });
}

function objectSchema(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, additionalProperties: false, ...(required.length ? { required } : {}) };
}

// The JSON Schema of a source value { source, columns, view }. The fill check also refuses text that looks like
// code, and the page check reads the bound source.
const SOURCE_NAME = { type: 'string', pattern: '^[a-z][a-z0-9_]{0,63}$' };
const VIEW_VALUE = { oneOf: [{ type: 'string', maxLength: 200 }, { type: 'number' }, { type: 'boolean' }] };
const VIEW_SCHEMAS = (() => {
  const filter = { oneOf: ['equals', 'not-equals', 'one-of', 'at-least', 'at-most', 'contains'].map((operator) =>
    objectSchema({ column: SOURCE_NAME,
      [operator]: operator === 'one-of' ? { type: 'array', minItems: 1, maxItems: 20, items: VIEW_VALUE } : VIEW_VALUE })) };
  return {
    sort: objectSchema({ column: SOURCE_NAME, order: { type: 'string', enum: ['ascending', 'descending'] } }),
    filter: { oneOf: [filter, { type: 'array', minItems: 1, maxItems: 8, items: filter }] },
    group: objectSchema({
      column: SOURCE_NAME,
      collapsed: {
        description: 'A valid value with no matching group has no effect and stays in the view.',
        type: 'array', maxItems: SOURCE_LIMITS.rows, uniqueItems: true,
        items: { oneOf: [
          { type: 'string', maxLength: SOURCE_LIMITS.text }, { type: 'number' }, { type: 'boolean' }, { const: null },
        ] },
      },
    }, ['column']),
    expand: objectSchema({
      key: { oneOf: [{ type: 'string', maxLength: SOURCE_LIMITS.text }, { type: 'number' }, { type: 'boolean' }] },
    }),
    page: objectSchema({ size: { type: 'integer', minimum: 1, maximum: 100 }, index: { type: 'integer', minimum: 0, maximum: 10000 } }),
  };
})();

function sourceSchema(title, operations) {
  return { title, ...objectSchema({
    source: SOURCE_NAME,
    columns: { type: 'array', minItems: 1, maxItems: 64, uniqueItems: true, items: SOURCE_NAME },
    view: objectSchema(Object.fromEntries(operations.map((operation) => [operation, VIEW_SCHEMAS[operation]])), []),
  }, ['source', 'columns']) };
}

function fieldSchema(field, reference) {
  const { type, label: title, min_length, max_length, minimum, maximum } = field;
  const description = formatWords(field);
  const described = description ? { description } : {};
  switch (type) {
    case 'text': {
      const name = CONTRACT_SCHEMA.$defs.field_name;
      return { title, type: 'string', maxLength: field.format === 'name' ? Math.min(max_length, name.maxLength) : max_length,
        ...(min_length === undefined ? {} : { minLength: min_length }),
        ...(field.format === 'name' ? { pattern: name.pattern } : {}), ...described };
    }
    case 'date': return { title, type: 'string', format: 'date', pattern: '^(?!0000)[0-9]{4}-[0-9]{2}-[0-9]{2}$' };
    case 'enum': return { title, type: 'string', enum: [...field.values] };
    case 'number':
    case 'integer': return { title, type, ...(minimum === undefined ? {} : { minimum }), ...(maximum === undefined ? {} : { maximum }), ...described };
    case 'boolean': return { title, type };
    case 'number-or-pair': return { title, oneOf: [{ type: 'number' },
      { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } }] };
    case 'list': return { title, type: 'array', maxItems: field.max_items, items: fieldSchema(field.items, reference),
      ...(field.min_items === undefined ? {} : { minItems: field.min_items }),
      ...(field.unique_items === undefined ? {} : { uniqueItems: field.unique_items }) };
    case 'record': return { title, ...dataSchema(field.fields, reference) };
    case 'component': {
      const names = field.field ? Object.keys(CONTRACTS).filter((name) => CONTRACTS[name].field === true) : field.names;
      return names ? { title, oneOf: names.map(reference) } : { title, ...reference(field.name) };
    }
    case 'source': return sourceSchema(title, field.operations);
    case 'binding': return { title, ...objectSchema({ bind: { enum: [...field.names] } }) };
    case 'follow_up': return { title, ...objectSchema({
      followUp: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' },
      label: { type: 'string', minLength: 1, maxLength: 80 },
    }, ['followUp', 'label']) };
    default: throw new TypeError(`Unknown field type ${String(type)}`);
  }
}

// The groups of exactly_one give a oneOf of required keys, one branch for each choice of one field from each group.
// A fill with two fields of a group matches two branches, and a fill with no field of a group matches none, so the
// schema refuses both. The tool schema and the data schema of describe use this function.
function dataSchema(data, reference, exactlyOne = []) {
  const fields = Object.entries(data);
  const schema = objectSchema(Object.fromEntries(fields.filter(([, field]) => field.type !== 'absent').map(([key, field]) => [key, fieldSchema(field, reference)])),
    fields.filter(([, field]) => field.required).map(([key]) => key));
  if (!exactlyOne.length) return schema;
  const choices = exactlyOne.reduce((all, group) => all.flatMap((keys) => group.map((key) => [...keys, key])), [[]]);
  return { ...schema, oneOf: choices.map((keys) => ({ required: keys })) };
}

// The most forms of one contract. Each field with two forms doubles the number.
const MAX_FORMS = 64;

// The schema of the data of a contract. With a context { values, bound } of the page, a field that takes a binding has
// one or two forms, and each form is a full object schema. The forms exclude each other: model text, a binding with no
// label next to it, or no field. If a required field has no binding to take, no data passes.
function contractSchema({ name, data, exactly_one }, reference, context) {
  let forms = [data];
  for (const [key, field] of context ? Object.entries(data) : []) {
    const binding = fieldBinding(context, name, key, field);
    if (!binding) continue;
    const { only, names } = binding;
    const { label, required } = field;
    const changes = [];
    if (!only) changes.push((form) => form);
    if (names.length) {
      changes.push((given) => {
        const form = { ...given, [key]: { type: 'binding', label, required: true, names } };
        delete form[field.bind.label];
        return form;
      });
    }
    if (only && !(required && names.length)) changes.push((form) => ({ ...form, [key]: { type: 'absent', required } }));
    forms = forms.flatMap((form) => changes.map((change) => change(form)));
    if (forms.length > MAX_FORMS) throw new TypeError(`${name}: the schema has more than ${MAX_FORMS} forms. Use fewer fields that take a bound value`);
  }
  const schemas = forms.map((form) => dataSchema(form, reference, exactly_one));
  return schemas.length > 1 ? { oneOf: schemas } : schemas[0];
}

function fillSchema(contract, reference, outer, context) {
  const properties = { component: { const: contract.name }, version: { const: contract.version }, data: contractSchema(contract, reference, context) };
  const required = Object.keys(properties);
  if (outer) {
    const slots = Object.entries(contract.slots ?? {});
    const requiredSlots = slots.filter(([, rule]) => rule.required).map(([key]) => key);
    properties.slots = objectSchema(Object.fromEntries(slots.map(([key]) =>
      [key, structuredClone(FILL_SCHEMA.properties.slots.properties[key])])), requiredSlots);
    if (requiredSlots.length) required.push('slots');
  }
  return objectSchema(properties, required);
}

function exportSchema(name, outer, { values, bound } = {}) {
  const contract = modelContractOf(name);
  const context = contextOf(values, bound, CONTRACTS, outer ? 'toolSchema' : 'describe');
  const definitions = new Map();
  const reference = (target) => {
    if (!definitions.has(target)) {
      // A component that accepts fields can refer to a registered field that contains it.
      definitions.set(target, null);
      definitions.set(target, fillSchema(contractOf(target), reference, false, context));
    }
    return { $ref: `#/$defs/${target}` };
  };
  const schema = outer ? fillSchema(contract, reference, true, context) : contractSchema(contract, reference, context);
  return { $schema: FILL_SCHEMA.$schema, description: contract.description, ...schema,
    ...(definitions.size ? { $defs: Object.fromEntries(definitions) } : {}) };
}

export function describe(name, options) {
  return exportSchema(name, false, options);
}

export function toolSchema(name, options) {
  return exportSchema(name, true, options);
}

export function brief(names, options) {
  return briefText(names, options, modelContractOf, VIEW_SCHEMAS);
}

// The locale of the kit and its text table (#316).
export { formatValue, kitTexts, setLocale } from './locale.js';
export { createRunSteps } from './envelope/run-steps-events.js';
export { receiptFromResponse, serviceHandler } from './actions/service.js';
export { bindSource } from './render/source.js';
export { catalogDigest } from './render/digest.js';
export { declareSourceKinds } from './source-kinds.js';
export { bindFollowUp, validateFollowUp } from './actions/follow-up.js';
// The session of a page part, and the discard of the late results of an old session (#314).
export { bindSession } from './session.js';
// showReplay needs a browser, so a page imports it from src/replay/show.js (docs/contracts/replay.md).
export { captureReplay, validateReplay } from './replay/record.js';
