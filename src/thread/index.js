// mu-thread: one thread for people and agents. src/thread/README.md is the contract of the element.
// The thread reads AG-UI 1.0 events only through the reader of src/envelope/. It shows each text as text,
// and each component part only through the element of its catalog contract.
import { createReader } from '../envelope/envelope.js';
import { deliverReceipt } from '../actions/action.js';
import { followUpBinding, followUpMessage, validateFollowUp } from '../actions/follow-up.js';
import { CARD_MESSAGE_ACTOR, define as defineComponents, FOCUS_QUESTION, QUESTION_STATE } from '../components/index.js';
import { BASE, EDGE, LIFT, between, el, refusalDetails, setText, sheet, showsText } from '../render/dom.js';
import { registeredTag } from '../render/registry.js';
import { PART_NODES } from '../replay/mark.js';
import { kitMessage, t } from '../locale.js';
import { withUIObservationParent } from '../observation.js';
import { FRESHNESS, FRESHNESS_FOR, freshnessChanged, NOT_CURRENT_EDGE, readFreshness, stateText } from '../render/freshness.js';
import { freshnessLine, freshnessSheet } from '../render/freshness-view.js';
import { discardResult, followUpToken, onSessionChange, sessionAccepts, sessionCurrent, sessionSame, sessionShows, sessionStays, sessionToken, watchConnect } from '../session.js';
import { ReadMore, READ_MORE_CSS, READ_MORE_LABELS, clampErrors } from '../primitives/read-more.js';

// The element of each catalog contract that a part can show. A registered contract has its own element
// (registeredTag). A contract with no element shows a refusal.
const TAGS = Object.freeze(Object.assign(Object.create(null), {
  text: 'mu-text', button: 'mu-button', field: 'mu-field', stack: 'mu-stack', grid: 'mu-grid', card: 'mu-card',
  'action-button': 'mu-action-button', 'editable-form': 'mu-editable-form', 'form-card': 'mu-form-card', 'card-grid': 'mu-card-grid',
  citation: 'mu-citation', excerpt: 'mu-excerpt', diff: 'mu-diff', table: 'mu-table',
  status: 'mu-status',
  image: 'mu-image',
  chart: 'mu-chart',
  'rich-text': 'mu-rich-text',
  'run-steps': 'mu-run-steps',
  'data-grid': 'mu-data-grid',
  upload: 'mu-upload',
}));
// The components with an action. The application gives the binding of each one.
const ACTIONS = new Set(['action-button', 'editable-form', 'form-card', 'data-grid', 'upload']);
// The key of each actor type.
const TYPES = Object.freeze({ human: 'actor.human', agent: 'actor.agent', system: 'actor.system' });
// The envelope reader accepts only a message with a valid actor, so the element accepts this actor.
const actorOf = ({ actor }) => ({ type: actor.type, id: actor.id, ...(actor.name === undefined ? {} : { name: actor.name }) });
// The live region gives a short text of each message, so one long message cannot remove a later notice.
const MAX_SUMMARY = 120;
const MAX_UPDATES = 4;
const MAX_NOTICES = 8;
// The maximum delay in milliseconds of an update, also on a hidden page.
const HIDDEN_DELAY = 100;
// The maximum count of follow-ups and follow-up refusals that one thread shows, as the limit of the reader.
const MAX_FOLLOW_UPS = 1000;

const CSS = sheet(`
  :host { display: block; font: var(--mu-type-body); color: var(--mu-color-text); }
  li[data-freshness] > article { border: ${NOT_CURRENT_EDGE}; }
  ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--mu-space-3); }
  article {
    background: var(--mu-color-surface); border: 1px solid ${EDGE}; border-radius: var(--mu-radius-2);
    box-shadow: ${LIFT}; padding: var(--mu-space-3); display: flex; flex-direction: column; gap: var(--mu-space-2);
    transition: border-color var(--mu-motion-fast);
  }
  .agent article { border-inline-start: 4px solid var(--mu-color-accent); }
  .system article, .notice article { border-style: dashed; }
  p { margin: 0; }
  .actor, .state { font: var(--mu-type-caption); }
  .name { font-weight: var(--mu-type-weight-strong); }
  .type, .state, .producer { color: var(--mu-color-text-muted); }
  .producer { font: var(--mu-type-caption); overflow-wrap: anywhere; }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; }
  .follow-up .value {
    background: var(--mu-color-surface-subtle); border: 1px dashed var(--mu-color-border);
    border-radius: var(--mu-radius-1); padding-inline: var(--mu-space-1);
  }
  .error, .refusal, .refused-title, .source, .stream { color: var(--mu-color-danger); overflow-wrap: anywhere; }
  .source, .stream { font: var(--mu-type-caption); margin-block-start: var(--mu-space-2); }
  .refusal [part="next"] { display: block; }
  .live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (forced-colors: active) {
    article { border-color: CanvasText; }
    .type, .state, .producer, .error, .refusal, .refused-title, .source, .stream { color: CanvasText; }
  }
`);

const refusalOf = (component, errors) => el('div', { class: 'refusal' },
  el('span', { part: 'reason' }, t('refusal.reason')), ' ', el('span', { part: 'next' }, t('refusal.next')),
  refusalDetails(component, errors));
const nameOf = (actor) => actor.name ?? actor.id;
const who = (actor) => t('thread.who', { name: nameOf(actor), type: t(TYPES[actor.type]) });
// The sender of a notice of the thread.
const threadName = () => t('thread.who', { name: t('thread.thread'), type: t(TYPES.system) });
const errorText = (message, code) => (code ? t('thread.error_code', { message, code }) : t('thread.error', { message }));

const cut = (text, max) => (text.length > max ? text.slice(0, max - 3) + '...' : text);

// The JSON text of a value with its keys in order. Two fills with the same data give the same text.
function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
}

// The kind of a discarded event: a snapshot or a stream event.
const discardKind = (event) => (typeof event?.type === 'string' && event.type.endsWith('_SNAPSHOT') ? 'snapshot' : 'stream');

// A short text of a message for the live region. A refusal has its own announcement.
function saidText(message) {
  const name = who(message.actor);
  const text = message.parts.filter((part) => part.type === 'text').map((part) => part.text).join(' ').trim();
  if (text) return t('thread.said', { who: name, summary: cut(text, MAX_SUMMARY) });
  const part = message.parts.find(({ type }) => type === 'component');
  return part ? t('thread.said_component', { who: name, component: part.fill.component }) : t('thread.said_message', { who: name });
}

// The text of the producer record of a message (decision 0013), or null. Each value stays text.
function producerText(producer) {
  if (!producer) return null;
  const { label, reason } = producer;
  const fallback = () => (reason === undefined ? t('thread.fallback', { label }) : t('thread.fallback_reason', { label, reason }));
  const items = [producer.fallback === true ? fallback() : label];
  if (producer.model) items.push(`${producer.model.name} ${producer.model.version}`);
  if (producer.content !== undefined) items.push(producer.content);
  if (producer.lock !== undefined) items.push(t('thread.lock', { lock: producer.lock }));
  return t('thread.producer', { items: between(items, t('common.separator')) });
}

function header(name, type) {
  return el('p', { class: 'actor' }, el('span', { class: 'name' }, name), ' ', el('span', { class: 'type' }, type));
}

export class MuThread extends HTMLElement {
  static observedAttributes = READ_MORE_LABELS;
  // The settings of the application. bind gives the binding of each action part, and perform sends a request to
  // the API of the application. With requireActor and no actorFor, the thread refuses each message (decision 0010).
  #settings = { bind: null, perform: null, bindCardAuthor: null, actorFor: undefined, requireActor: false };

  // Each setting is an accessor and not a public field. A public field starts again when the browser upgrades
  // an element, so a value that the page set before the definition of the element was lost (#253). The value of
  // the page is an own property. It stays in front of the accessor, and each read gets it.
  static {
    for (const name of ['bind', 'perform', 'bindCardAuthor', 'actorFor', 'requireActor']) {
      Object.defineProperty(this.prototype, name, {
        configurable: true,
        get() {
          return this.#settings[name];
        },
        set(value) {
          this.#settings[name] = value;
        },
      });
    }
  }

  #clamp = null;
  #textParts = new Map();

  #reader = createReader();
  #items = new Map();
  // The notice of each run error, by runId. A message id cannot be a key here, so it cannot hide a notice.
  #notices = new Map();
  // The elements with a pending action or an open confirm step that a new snapshot waits for.
  #waiting = new Set();
  // The texts for the live region at the next update, and the count of stream errors that it told.
  #said = { updates: [], notices: [] };
  #errors = 0;
  // The envelope that each action element shows. perform gets a copy of it, so a confirm or a retry gives the
  // envelope that the person saw. While the element waits, a new snapshot does not change it (#239).
  #owners = new WeakMap();
  // The stable text of the binding of each action element.
  #bindings = new WeakMap();
  #scheduled = false;
  // The count of follow-ups and follow-up refusals that the thread shows.
  #followUps = 0;
  // The number of the last scheduled update.
  #token = 0;
  // Above 0 while the thread paints. A capture then gives an error.
  #painting = 0;
  // The number of the session changes that the thread saw. A read of an earlier number stops (#314).
  #generation = 0;
  #state = 'idle';
  // The freshness state of the page for each message id (docs/contracts/freshness.md). Only page code sets it.
  #freshness = new Map();
  #list = el('ol', { 'aria-label': t('thread.thread'), part: 'list' });
  #stream = el('p', { class: 'stream', part: 'stream' });
  #source = el('p', { class: 'source', part: 'source' }, t('thread.source_failed'));
  #live = el('div', { class: 'live', role: 'status', 'aria-live': 'polite' });

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [BASE, READ_MORE_CSS, freshnessSheet(), CSS];
    this.#stream.hidden = true;
    this.#source.hidden = true;
    root.append(this.#list, this.#stream, this.#source, this.#live);
    root.addEventListener('mu-action', (event) => this.#act(event));
    // An upload sends one request for each file. The request has the file, and perform sends it.
    root.addEventListener('mu-upload', (event) => this.#act(event));
    // A component sends a follow-up of the person with mu-follow-up. The detail is { followUp, label, row, ref }.
    root.addEventListener('mu-follow-up', (event) => this.#onFollowUp(event));
    // A session change or a sign-out removes the content of the old session (src/session.js).
    onSessionChange(this, () => this.#endSession(), () => root.replaceChildren());
  }

  // A custom element cannot set an attribute in its constructor, so the state attribute starts here.
  connectedCallback() {
    if (!sessionShows(this)) this.#endSession();
    this.dataset.state = this.#state;
    for (const { control } of this.#textParts.values()) control?.connect();
  }

  disconnectedCallback() {
    for (const { control } of this.#textParts.values()) control?.disconnect();
  }

  attributeChangedCallback() {
    for (const { control } of this.#textParts.values()) control?.labels();
  }

  get clamp() {
    return this.#clamp;
  }

  set clamp(value) {
    if (value !== null && clampErrors(value).length) throw new TypeError(clampErrors(value)[0]);
    if (value === this.#clamp) return;
    this.#clamp = value;
    for (const entry of this.#items.values()) {
      if (entry.refused) continue;
      entry.nodes = entry.nodes.map((old) => {
        const record = this.#textParts.get(old);
        if (!record) return old;
        const marker = el('span');
        old.before(marker);
        record.control?.disconnect();
        this.#textParts.delete(old);
        const node = this.#textPart(record.text);
        if (old !== record.text) old.remove();
        marker.replaceWith(node);
        return node;
      });
    }
    if (this.isConnected) for (const { control } of this.#textParts.values()) control?.connect();
  }

  get state() {
    return this.#state;
  }

  // A copy of the envelopes, in the order of the thread.
  get messages() {
    return this.#reader.result().messages;
  }

  // An event that changes no state gives no update. Thus a stream of unknown events costs no render.
  // With a session bound above the thread, give the session value of the call that started the stream as
  // options.session. The thread discards an event with a missing or a different value (#314).
  push(event, options) {
    if (!sessionAccepts(this, options?.session)) {
      discardResult(this, null, discardKind(event));
      return;
    }
    this.#accept(event);
  }

  #accept(event) {
    if (this.#reader.push(event, { actorFor: this.actorFor, requireActor: this.requireActor })) this.#schedule();
  }

  // Remove each message, notice, pending action and open confirm step of the old session. Each running read stops
  // at its next event, and a scheduled update does nothing.
  #endSession() {
    this.#generation += 1;
    this.#token += 1;
    this.#scheduled = false;
    for (const { control } of this.#textParts.values()) control?.disconnect();
    this.#textParts.clear();
    this.#reader = createReader();
    this.#items.clear();
    // A statement of the page is about a result of the old session.
    this.#freshness.clear();
    this.#notices.clear();
    this.#waiting.clear();
    this.#said = { updates: [], notices: [] };
    this.#errors = 0;
    this.#followUps = 0;
    this.#list.replaceChildren();
    this.#stream.replaceChildren();
    this.#stream.hidden = true;
    this.#source.hidden = true;
    this.#live.replaceChildren();
    this.#set('idle');
  }

  // The thread updates the page one time for each frame, not one time for each event. A page can
  // become hidden before its frame, and a hidden page has no frames. Thus a timer also does the update.
  // The first of the two does the update, and the other does nothing.
  #schedule() {
    if (this.#scheduled) return;
    this.#scheduled = true;
    const token = ++this.#token;
    const update = () => {
      if (this.#scheduled && this.#token === token) this.#flush();
    };
    if (document.visibilityState !== 'hidden') requestAnimationFrame(update);
    setTimeout(update, HIDDEN_DELAY);
  }

  // Does a scheduled update now. A later frame then has no update to do. The bind function of the page can change the
  // session during the update.
  #flush() {
    this.#scheduled = false;
    if (!sessionShows(this)) return;
    const session = sessionToken(this);
    this.#painting += 1;
    try {
      this.#render();
    } finally {
      this.#painting -= 1;
      sessionStays(this, session);
    }
  }

  // Reads each event of an async source in order. The transport is the application's. The read keeps the session of
  // its start. After a session change, it discards the next event and stops the source.
  async read(source) {
    const generation = this.#generation;
    const session = sessionToken(this);
    this.#set('reading');
    try {
      for await (const event of source) {
        if (generation !== this.#generation || !sessionCurrent(this, session)) {
          discardResult(this, session, discardKind(event));
          if (generation === this.#generation) this.#set('idle');
          return;
        }
        this.#accept(event);
      }
      // The page shows all events before the state is ended.
      if (this.#scheduled) this.#flush();
      if (generation !== this.#generation) return;
      this.#set('ended');
    } catch {
      if (generation !== this.#generation) return;
      this.#source.hidden = false;
      this.#set('failed');
      this.#said.notices.push(t('thread.source_failed'));
      this.#schedule();
    }
  }

  #set(state) {
    this.#state = state;
    this.dataset.state = state;
  }

  #render() {
    const { runs, messages, errors } = this.#reader.result();
    const said = this.#said;
    this.#said = { updates: [], notices: [] };
    for (const message of messages) this.#show(message, said);
    // A run error that no message shows becomes a system notice.
    for (const run of runs) {
      if (run.state !== 'error' || this.#notices.has(run.runId)) continue;
      if (messages.some((message) => message.runId === run.runId && message.parts?.some((part) => part.type === 'status'))) continue;
      const words = errorText(run.error.message, run.error.code);
      const node = el('li', { class: 'notice system', 'data-state': 'error' },
        el('article', { 'aria-label': t('thread.notice', { who: threadName() }) }, header(t('thread.thread'), t(TYPES.system)), el('p', { class: 'error' }, words)));
      this.#notices.set(run.runId, node);
      this.#list.append(node);
      said.notices.push(t('thread.said', { who: threadName(), summary: cut(words, MAX_SUMMARY) }));
    }
    this.#stream.hidden = errors.length === 0;
    if (errors.length) {
      const words = t('thread.ignored', { count: errors.length });
      setText(this.#stream, words, ' ', t('thread.first_error', { error: errors[0] }));
      // The live region tells the count only when it changes.
      if (errors.length !== this.#errors) said.notices.push(words);
      this.#errors = errors.length;
    }
    // The live region tells what is new. The focus moves only in a question (#asked).
    // Refusals and errors come first, and the count of each list has a limit. Thus many messages in one
    // update cannot remove a refusal or an error.
    const { updates, notices } = said;
    const words = notices.slice(0, MAX_NOTICES);
    if (notices.length > MAX_NOTICES) words.push(t('thread.more_notices', { count: notices.length - MAX_NOTICES }));
    if (updates.length > MAX_UPDATES) words.push(t('thread.earlier', { count: updates.length - MAX_UPDATES }));
    words.push(...updates.slice(-MAX_UPDATES));
    if (words.length) setText(this.#live, ...between(words, ' ').flat());
  }

  // Adds or changes the item of one message. A part that did not change keeps its node, so a pending
  // action stays pending and the focus stays where it is.
  #show(message, said) {
    const json = stable(message);
    const old = this.#items.get(message.messageId);
    if (old && old.json === json) return;
    const refused = message.state === 'refused';
    if (!old || old.refused !== refused) {
      const entry = refused ? this.#refusedItem(message) : this.#messageItem(message);
      entry.json = json;
      // A refused message in between does not remove the confirm step of a stopped action.
      entry.stopped = new Map(old?.stopped);
      old?.nodes?.forEach((node, index) => { if (node.action?.stopped) entry.stopped.set(index, node.action); });
      if (old) {
        for (const node of old.nodes ?? []) this.#dropText(node);
        old.node.replaceWith(entry.node);
      }
      else this.#list.append(entry.node);
      this.#items.set(message.messageId, entry);
      if (!refused) this.#showFreshness(entry, message);
      if (refused) said.notices.push(t('refusal.message_said'));
      else if (message.state === 'final') said.updates.push(saidText(message));
      else said.updates.push(t('thread.started', { who: who(message.actor) }));
      if (!refused) this.#parts(entry, message, said);
      return;
    }
    if (refused) return;
    old.json = json;
    old.node.dataset.state = message.state;
    if (message.state === 'partial' && !old.partial) {
      old.partial = el('p', { class: 'state', part: 'state' }, t('thread.partial'));
      old.header.after(old.partial);
    }
    if (message.state !== 'partial' && old.partial) {
      old.partial.remove();
      old.partial = null;
    }
    if (old.state === 'partial' && message.state === 'final') said.updates.push(saidText(message));
    old.state = message.state;
    old.message = message;
    // The producer record stays with the parts that show. While a pending action or an open confirm step holds
    // a part, the line keeps the record of that part. The new record shows with the new parts.
    if (!this.#parts(old, message, said)) this.#producer(old, message);
  }

  // Sets the freshness state of a message: a record, or null for no statement. The id can name a message that is not in
  // the thread yet. A fill, an envelope and a stream cannot set the state. Throws a TypeError for a record that is not
  // valid, after the message shows the state unknown.
  freshness(messageId, record) {
    if (typeof messageId !== 'string' || !messageId.length || [...messageId].length > 128) {
      throw new TypeError('messageId: must be an id of 1 to 128 characters');
    }
    const { held, errors } = readFreshness(record);
    if (held) this.#freshness.set(messageId, held);
    else this.#freshness.delete(messageId);
    const entry = this.#items.get(messageId);
    if (entry && !entry.refused) this.#showFreshness(entry, entry.message);
    if (errors.length) throw new TypeError(errors[0]);
  }

  // The line under the header, the name of the article and the hold of the actions in the message.
  #showFreshness(entry, message) {
    entry.message = message;
    const held = this.#freshness.get(message.messageId) ?? null;
    // A message with no statement, now and before, keeps the view of release 1.4.0.
    if (!held && !entry.node[FRESHNESS]) return;
    entry.node[FRESHNESS] = held;
    if (held && held.state !== 'current') entry.node.dataset.freshness = held.state;
    else delete entry.node.dataset.freshness;
    entry.freshness?.remove();
    entry.freshness = freshnessLine(held, entry.article);
    if (entry.freshness) (entry.partial ?? entry.header).after(entry.freshness);
    const name = t('thread.message_from', { who: who(message.actor) });
    entry.article.setAttribute('aria-label', held ? `${name}, ${stateText(held)}` : name);
    freshnessChanged(entry.node);
  }

  #messageItem(message) {
    const head = header(nameOf(message.actor), t(TYPES[message.actor.type]));
    const partial = message.state === 'partial' ? el('p', { class: 'state', part: 'state' }, t('thread.partial')) : null;
    const parts = el('div', { class: 'parts' });
    const article = el('article', { 'aria-label': t('thread.message_from', { who: who(message.actor) }) }, head, partial, parts);
    const node = el('li', { class: 'message ' + message.actor.type, 'data-state': message.state }, article);
    // nodes holds the node of each part. keys holds the stable text of the part that the node shows.
    const entry = { node, article, header: head, partial, parts, producer: null, nodes: [], keys: [], completed: new Map(),
      state: message.state, refused: false };
    this.#producer(entry, message);
    return entry;
  }

  // Shows the producer record in one line under the parts. A snapshot can replace the record or remove it.
  #producer(entry, message) {
    const words = producerText(message.producer);
    if (words === null) {
      entry.producer?.remove();
      entry.producer = null;
    } else if (entry.producer) {
      if (!showsText(entry.producer, words)) setText(entry.producer, words);
    } else {
      entry.producer = el('p', { class: 'producer', part: 'producer' }, words);
      entry.article.append(entry.producer);
    }
  }

  #refusedItem(message) {
    const node = el('li', { class: 'message refused', 'data-state': 'refused' },
      el('article', { 'aria-label': t('refusal.message') }, el('p', { class: 'refused-title' }, t('refusal.message')),
        el('p', { class: 'refusal' }, el('span', { part: 'reason' }, kitMessage(message.errors[0], 'refusal')), ' ', el('span', { part: 'next' }, t('refusal.next')))));
    return { node, refused: true };
  }

  // Changes only the parts that changed. The key order of a fill is not a change. Gives true if a pending action
  // or an open confirm step holds a part of the old envelope.
  #parts(entry, message, said) {
    let held = false;
    message.parts.forEach((part, index) => {
      const component = part.type === 'refusal' ? this.#reader.refusedComponent(message.messageId) : undefined;
      const key = stable(part) + (component === undefined ? '' : JSON.stringify(component));
      const old = entry.nodes[index];
      if (old && entry.keys[index] === key) {
        const owner = this.#owners.get(old);
        if (!owner) return;
        // A waiting element keeps the envelope that the person saw. The part is held, so the producer line
        // also keeps the record of that envelope until the action ends.
        if (this.#busy(old)) {
          held = true;
          return this.#wait(entry, old);
        }
        // The element shows the same fill in the new envelope. If the producer record changed, the application
        // binds the action again for the new envelope (decision 0013). The path below keeps the element if the
        // binding is the same, and makes a new element if not.
        if (!ACTIONS.has(part.fill.component) || stable(owner.producer) === stable(message.producer)) {
          this.#owners.set(old, message);
          return;
        }
      }
      // A pending action stays until its receipt comes back. If not, a new snapshot could give a new
      // element in the default state, and a person could send the request a second time. An open
      // confirm step also stays, because a person decides in it.
      if (old && this.#busy(old)) {
        held = true;
        return this.#wait(entry, old);
      }
      const binding = part.type === 'component' ? this.#binding(part.fill, message) : null;
      const bindingKey = stable(binding);
      const known = Boolean(old?.[QUESTION_STATE]);
      const focused = known && this.shadowRoot.activeElement === old;
      const node = this.#refill(old, part, message, bindingKey)
        ?? this.#refill(entry.completed.get(index), part, message, bindingKey)
        ?? this.#part(part, message, component, binding);
      // The stop of an action stays at its place, also while a refusal shows there (docs/contracts/offline-queue.md).
      const stopped = old?.action?.stopped ? old.action : entry.stopped.get(index);
      if (stopped && node !== old) {
        node.action?.keepStop?.(stopped);
        entry.stopped.set(index, stopped);
      }
      if (node.action?.keepStop && node.dataset.state !== 'refused') entry.stopped.delete(index);
      if (node === old) {
        // The same element shows the new fill.
      } else if (old) {
        this.#dropText(old);
        old.replaceWith(node);
        // A new fill or a new snapshot keeps the freshness state of the page (docs/contracts/freshness.md).
        if (old.localName === node.localName && 'freshness' in node && old.freshness) node.freshness = old.freshness;
      }
      else entry.parts.append(node);
      if (!known) this.#asked(entry, node);
      // A new snapshot builds the content of the question again. The focus of the person stays in that question.
      if (focused && node[QUESTION_STATE] && this.shadowRoot.activeElement !== node) node[FOCUS_QUESTION]();
      if (this.isConnected) this.#textParts.get(node)?.control?.connect();
      // A refusal is new for the person, so the live region tells it. An element can also refuse its fill.
      const refused = part.type === 'refusal' || node.dataset.state === 'refused' || node.classList.contains('refusal');
      if (refused) {
        // Keep the completed button off the page while a refusal shows in its place.
        if (node !== old && old?.localName === 'mu-action-button' && old.action.state === 'done') entry.completed.set(index, old);
        said.notices.push(t('refusal.part', { who: who(message.actor) }));
      } else entry.completed.delete(index);
      if (part.type === 'status' && index >= entry.keys.length) {
        said.notices.push(t('thread.message_error', { who: who(message.actor), error: cut(part.text, MAX_SUMMARY) }));
      }
      entry.nodes[index] = node;
      entry.keys[index] = key;
    });
    for (let index = entry.nodes.length - 1; index >= message.parts.length; index -= 1) {
      if (this.#busy(entry.nodes[index])) {
        held = true;
        this.#wait(entry, entry.nodes[index]);
        break;
      }
      const node = entry.nodes.pop();
      if (node.action?.stopped) entry.stopped.set(index, node.action);
      this.#dropText(node);
      node.remove();
      entry.keys.pop();
      entry.completed.delete(index);
    }
    return held;
  }

  // The focus moves to a new question at the end of the thread only if it is still in a question that the person answered or
  // skipped. A person who writes or reads in a different place keeps the focus.
  #asked(entry, node) {
    if (node[QUESTION_STATE] !== 'open' || this.#list.lastElementChild !== entry.node) return;
    if (['answered', 'skipped'].includes(this.shadowRoot.activeElement?.[QUESTION_STATE])) node[FOCUS_QUESTION]();
  }

  // Shows a proposed answer in the question of a message: { value, actor }, or null to remove it (catalog/README.md, "One
  // question"). Only page code gives a proposal. A fill, an envelope and a stream cannot give one. The person confirms it, changes it
  // or refuses it. Throws a TypeError if the message shows no question, or if the proposal is not valid. With a session bound above
  // the thread, give the session value of the call that made the proposal as options.session, as for push.
  propose(messageId, proposal, options) {
    const late = () => {
      if (sessionAccepts(this, options?.session)) return false;
      discardResult(this, null, 'proposal');
      return true;
    };
    if (late()) return;
    if (typeof messageId !== 'string' || !messageId.length || [...messageId].length > 128) {
      throw new TypeError('messageId: must be an id of 1 to 128 characters');
    }
    if (this.#scheduled) {
      this.#flush();
      // The update calls page code, and that code can change the session.
      if (late()) return;
    }
    const questions = (this.#items.get(messageId)?.nodes ?? []).filter((node) => node[QUESTION_STATE]);
    if (questions.length !== 1) throw new TypeError('propose: the message must show exactly one question');
    questions[0].proposal = proposal;
  }

  // The part nodes of one message, for the capture of a replay record (src/replay/record.js). Null if the screen does not
  // show this message yet, if the thread paints now, or if a pending action or an open confirm step holds an old part.
  // The freshness state of a message, for a replay.
  [FRESHNESS_FOR](messageId) {
    return this.#freshness.get(messageId) ?? null;
  }

  [PART_NODES](message) {
    const entry = this.#items.get(message.messageId);
    return !this.#painting && entry?.json === stable(message) ? [...(entry.nodes ?? [])] : null;
  }

  #busy(node) {
    return this.#owners.has(node) && (node.dataset.state === 'pending' || node.dataset.state === 'confirm');
  }

  // A new fill of the same action with the same binding goes to the same element. Then the rules of the
  // element apply: a done action button stays done, and a form with new values can save again.
  #refill(old, part, message, bindingKey) {
    const record = this.#textParts.get(old);
    if (record && part.type === 'text') {
      record.text.replaceChildren(part.text);
      record.control?.update();
      return old;
    }
    if (!old || part.type !== 'component' || !ACTIONS.has(part.fill.component) || old.localName !== TAGS[part.fill.component]) return null;
    if (this.#bindings.get(old) !== bindingKey) return null;
    old.actor = actorOf(message);
    old.fill = part.fill;
    if (this.#owners.has(old)) this.#owners.set(old, message);
    return old;
  }

  // The binding that the application gives for a fill, or null.
  #binding(fill, message) {
    if (!ACTIONS.has(fill.component) || typeof this.bind !== 'function') return null;
    return this.bind(structuredClone(fill), structuredClone(message)) ?? null;
  }

  // Shows the new part after the receipt. The element changes its state attribute when the receipt comes back.
  #wait(entry, node) {
    // The next update must read this message again.
    entry.json = '';
    if (this.#waiting.has(node)) return;
    const observer = new MutationObserver(() => {
      if (this.#busy(node)) return;
      observer.disconnect();
      this.#waiting.delete(node);
      this.#schedule();
    });
    this.#waiting.add(node);
    observer.observe(node, { attributes: true, attributeFilter: ['data-state'] });
  }

  #part(part, message, component, binding) {
    if (part.type === 'text') return this.#textPart(el('p', { class: 'text' }, part.text));
    if (part.type === 'status') return el('p', { class: 'status error' }, errorText(part.text, part.code));
    if (part.type === 'refusal') return refusalOf(component, part.errors);
    if (part.type === 'component') return this.#component(part.fill, message, binding);
    return el('p', { class: 'fallback' }, kitMessage(part.text, 'refusal'));
  }

  #textPart(text) {
    const control = this.#clamp === null ? null : new ReadMore(this, text, this.#clamp);
    const node = control ? el('div', {}, control.content, control.button) : text;
    this.#textParts.set(node, { text, control });
    return node;
  }

  #dropText(node) {
    this.#textParts.get(node)?.control?.disconnect();
    this.#textParts.delete(node);
  }

  // The element of the component validates the fill again. The application gives the binding of an action.
  #component(fill, message, binding) {
    const tag = TAGS[fill.component] ?? registeredTag(fill.component);
    if (!tag) return refusalOf(fill.component, ['the kit has no element for this component']);
    const node = document.createElement(tag);
    if (binding !== null) {
      try {
        node.action = binding;
      } catch (error) {
        return refusalOf(fill.component, [String(error.message)]);
      }
    }
    this.#bindings.set(node, stable(binding));
    const messageActor = actorOf(message);
    if (fill.component === 'card' || fill.component === 'card-grid') node[CARD_MESSAGE_ACTOR] = messageActor;
    // A different card author needs a trusted binding from the application.
    const author = fill.slots?.authorship;
    if (fill.component === 'card' && this.bindCardAuthor && author
      && (author.type !== messageActor.type || author.id !== messageActor.id)) {
      let bound;
      try {
        bound = this.bindCardAuthor(structuredClone(fill), structuredClone(message)) ?? messageActor;
      } catch {
        return refusalOf(fill.component, ['the application could not bind the card author']);
      }
      // The content of an agent never shows as the content of a person.
      if (bound?.type === 'human' && messageActor.type !== 'human') {
        return refusalOf(fill.component, ['the application bound a person as the author of a card in an agent message']);
      }
      node.actor = bound;
    } else {
      node.actor = messageActor;
    }
    withUIObservationParent(node, this, () => { node.fill = fill; });
    this.#owners.set(node, message);
    return node;
  }

  // A follow-up of the person (src/actions/follow-up.js). The page binds each follow-up on the thread with
  // bindFollowUp(thread, id, { label, template }). request is { followUp, label, row, ref }. The thread checks the
  // id and the label, makes the message from the page template, shows it as a message of the person, as text, and
  // sends one mu-follow-up-message event with { message, ref, template, values, parts }. Returns the message. A
  // request that is not valid causes a TypeError, and the thread shows nothing and sends no event.
  followUp(request) {
    const message = this.#ask(request, sessionToken(this));
    if (!message) throw new TypeError('followUp: the session is not current');
    return message;
  }

  // Show the follow-up of the session of token and send its message. Null if that session is not the session of the thread now.
  #ask(request, token) {
    if (request === null || typeof request !== 'object') throw new TypeError('followUp: the request must be an object');
    // Read each field one time. A getter cannot give a different value to a later step.
    const { followUp: id, label, row, ref } = request;
    const errors = validateFollowUp(this, { followUp: id, label });
    if (errors.length) throw new TypeError('followUp: ' + errors[0]);
    if (this.#followUps >= MAX_FOLLOW_UPS) throw new TypeError(`followUp: the thread shows ${MAX_FOLLOW_UPS} follow-ups`);
    if (!sessionCurrent(this, token)) return null;
    const message = followUpMessage(followUpBinding(this, id), row, ref);
    this.#followUps += 1;
    // Each message that the page gave before the follow-up shows before it.
    if (this.#scheduled) this.#flush();
    // The read of the page, a getter of the row or the flush can change the session or move the thread.
    if (!sessionSame(this, token)) return null;
    // The actor is always the person. Each template part is a text node. Each value part is a text node in a
    // marked element with a name that says that the value comes from the row, not from the person. No part is markup.
    const body = message.parts.map((part) => (part.kind === 'value'
      ? el('span', { class: 'value', role: 'group', 'aria-label': t('thread.row_value', { slot: part.slot }) }, part.text)
      : part.text));
    const article = el('article', { 'aria-label': t('thread.follow_up_from', { who: t(TYPES.human) }) },
      header(t('thread.follow_up'), t(TYPES.human)), el('p', { class: 'text' }, ...body));
    this.#list.append(el('li', { class: 'message human follow-up', 'data-state': 'final' }, article));
    const said = message.parts.map((part) => (part.kind === 'value' ? t('thread.row_value_said', { value: part.text }) : part.text)).join('');
    this.#said.updates.push(t('thread.follow_up_said', { who: t(TYPES.human), text: cut(said, MAX_SUMMARY) }));
    this.#schedule();
    this.dispatchEvent(new CustomEvent('mu-follow-up-message', { bubbles: true, composed: true,
      detail: { message, ref: message.ref, template: message.template, values: message.values, parts: message.parts } }));
    return message;
  }

  // A follow-up from a component. A refused follow-up shows a system notice, and no message goes to the page. A follow-up
  // of another session, or of a session that changed after the press, shows nothing.
  #onFollowUp(event) {
    event.stopPropagation();
    const token = followUpToken(event);
    const discard = () => discardResult(this, token, 'follow-up');
    if (!sessionCurrent(this, token)) {
      discard();
      return;
    }
    try {
      if (!this.#ask(event.detail, token)) discard();
    } catch (error) {
      if (!sessionSame(this, token)) {
        discard();
        return;
      }
      if (this.#followUps >= MAX_FOLLOW_UPS) return;
      this.#followUps += 1;
      const words = t('thread.follow_up_refused', { reason: String(error?.message ?? error) });
      this.#list.append(el('li', { class: 'notice system', 'data-state': 'error' },
        el('article', { 'aria-label': t('thread.notice', { who: threadName() }) }, header(t('thread.thread'), t(TYPES.system)), el('p', { class: 'error' }, words))));
      this.#said.notices.push(t('thread.said', { who: threadName(), summary: cut(words, MAX_SUMMARY) }));
      this.#schedule();
    }
  }

  // An action goes to perform. The element shows pending until the receipt comes back.
  #act(event) {
    const element = event.target;
    const request = event.detail;
    if (typeof this.perform !== 'function' || !this.#owners.has(element)) return;
    event.stopPropagation();
    const message = structuredClone(this.#owners.get(element));
    // The element is the third argument, so an offline queue can give it the detail of the pending state.
    return deliverReceipt(element, request, () => this.perform(request, message, element));
  }
}

export function define(registry = customElements) {
  defineComponents(registry);
  if (!registry.get('mu-thread')) registry.define('mu-thread', watchConnect(MuThread));
}
