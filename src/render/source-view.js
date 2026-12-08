// The view of a bound source in a component that shows rows: table and data-grid (mohanraj00/mugham#278).
// The page binds the source in code. The fill names the source, the shown columns and the start view. The
// component finds the source above it on the page, and a person changes the view with the controls here. A change
// never calls the model and never fetches again.
import { t, valueText } from '../locale.js';
import { el, setText } from './dom.js';
import { inReplay, keepStart } from '../replay/mark.js';
import { SourceError, checkView, openView, sourceColumns, sourceRoot } from './source.js';
import { discardResult, onSessionChange, sessionCurrent, sessionShows, sessionToken, showRows } from '../session.js';

// The page size that a component uses when it declares the operation page and the fill gives no page state.
export const DEFAULT_PAGE_SIZE = 25;
const ALL = '';

// Cut a text to max characters, with an ellipsis, so that it fits the text field of a nested fill. The result is a plain
// string, because a fill has no kit text.
export const cut = (value, max) => ([...value].length > max ? [...value].slice(0, max - 1).join('') + '\u2026' : String(value));

// el() sets no value attribute, so the value is a property of the option.
function option(value, label) {
  const node = el('option', {}, label);
  node.value = value;
  return node;
}

// A path in an error of the engine starts with "value". In a fill, the value is the field data.source.
const fillPath = (error) => (error.startsWith('value') ? 'data.source' + error.slice('value'.length) : error);

export class SourceView {
  #host;
  #operations;
  #show;
  #fail;
  #check;
  #value = null;
  #root = null;
  #view = null;
  #columns = null;
  #run = 0;
  #opening = false;
  #checkingChange = false;
  #abort = null;
  #wait;
  #label;
  #bar = el('div', { class: 'view-controls', part: 'view-controls' });
  #selects = [];
  #sorter = null;
  #group = null;
  #newControls = false;
  #sortSelect;
  #groupSelect;
  #previous = null;
  #next = null;
  #status = el('p', { class: 'muted', role: 'status', 'aria-live': 'polite', part: 'view-status' });

  // host is the element. operations is the list that its contract declares. show(result) paints the rows, and
  // fail(errors) refuses the fill. check(columns) gives the errors of the component for the declared columns.
  // label(name) gives the text of a column for a control. With sortSelect, the bar has a sort select, for a
  // component that has no sort control of its own. groupSelect(...options) makes the Group by select. wait() removes the shown rows and sets the loading state when a
  // new fetch starts, so an element that moves under another root shows no row of the earlier root. showsKey() is true if the
  // element shows the key of each row, also with no Details button.
  constructor(host, operations, { show, fail, check = () => [], label = (name) => name, sortSelect = false, groupSelect = null,
    wait = () => {}, showsKey = () => false }) {
    this.#wait = wait;
    this.#label = label;
    this.#sortSelect = sortSelect;
    this.#groupSelect = groupSelect;
    this.#host = host;
    this.#operations = Object.freeze([...operations]);
    this.#show = show;
    this.#fail = fail;
    this.#check = check;
    // The start page of the source for a replay record, or null before the rows come.
    keepStart(host, () => this.#view?.start(this.canExpand || showsKey()) ?? null);
    // A session change aborts the fetch, removes the rows and opens the source again (#314).
    onSessionChange(host, () => {
      if (this.#value === null) return null;
      this.#hold();
      return () => this.open(this.#value);
    }, () => host.shadowRoot.replaceChildren());
  }

  // The operations that the contract of the component declares.
  get operations() {
    return this.#operations;
  }

  get status() {
    return this.#status;
  }

  get canExpand() {
    return this.#newControls && Boolean(this.columns?.key) && this.#operations.includes('expand');
  }

  // The control bar. Put it in the shadow root of the component, before the rows.
  get bar() {
    return this.#bar;
  }

  // The current view state, or null before the rows come.
  get view() {
    return this.#view ? this.#view.value().view ?? {} : null;
  }

  // The shown text of a value of a column, with the format that the page gave for the column. A null value is empty.
  text(name, value) {
    return valueText(value, this.column(name));
  }

  column(name) {
    return this.#columns?.columns.find((each) => each.name === name);
  }

  // The declared columns of the source: { key, columns }, or null before the rows come.
  get columns() {
    return this.#view ? this.#columns : null;
  }

  // Open the source of value for the place of the host on the page. Call it after each fill and each connect. A
  // call with the same value under the same root keeps the view state that the person gave. A fill with no
  // source gives null, and the view closes.
  open(value) {
    if (value === null || value === undefined) {
      this.close();
      return;
    }
    const root = this.#host.isConnected ? sourceRoot(this.#host, value.source) : null;
    const columns = root && sourceColumns(root, value.source);
    const same = this.#value !== null && JSON.stringify(this.#value) === JSON.stringify(value) && root === this.#root;
    // A new render with the same source keeps the view state of the person. The other fields of the new fill can
    // change, so the check of the component runs again before the element shows the open view or waits on the fetch.
    // A fill inside the read of a view change starts a new open. A new binding also starts a new open.
    if (same && columns && columns.columns === this.#columns?.columns && (this.#opening || (this.#view && !this.#checkingChange))) {
      const own = this.#check(columns);
      if (own.length) {
        this.#fail(own);
        return;
      }
      if (this.#view && this.#shows()) {
        if (this.#newControls !== this.#wantsNewControls()) this.#build();
        this.#paint();
      }
      return;
    }
    if (same && !this.#host.isConnected) return;
    // A new source or a new place: the controls and the status of the earlier view go, and a later result of an
    // earlier open has an old run number, so the element drops it.
    this.#reset();
    this.#value = structuredClone(value);
    this.#root = root;
    this.#view = null;
    this.#columns = null;
    if (!this.#host.isConnected) return;
    if (!root) {
      this.#fail([`data.source.source: no source with the name ${JSON.stringify(value.source)} is bound above this element`]);
      return;
    }
    const start = this.#withPage(value);
    const errors = checkView(root, start, this.#operations);
    if (errors.length) {
      this.#fail(errors.map(fillPath));
      return;
    }
    const own = this.#check(columns);
    if (own.length) {
      this.#fail(own);
      return;
    }
    // With no session that can show, the page gets no fetch. The next change opens the source, also a change in the read.
    if (!this.#shows()) return;
    const run = this.#run;
    const session = sessionToken(this.#host);
    setText(this.#status, t('table.loading'));
    this.#opening = true;
    this.#columns = columns;
    this.#wait();
    // A new open or a close aborts this signal, so the fetch of the page can stop.
    this.#abort = new AbortController();
    openView(root, start, this.#operations, { signal: this.#abort.signal, host: this.#host }).then((view) => {
      if (run !== this.#run) return;
      this.#opening = false;
      if (!sessionCurrent(this.#host, session)) {
        if (!inReplay(this.#host)) discardResult(this.#host, session, 'rows');
        this.open(this.#value);
        return;
      }
      if (run !== this.#run || !this.#shows()) return;
      this.#view = view;
      this.#build();
      this.#paint();
    }, (text) => {
      if (run !== this.#run) return;
      this.#opening = false;
      if (!(text instanceof SourceError) && !sessionCurrent(this.#host, session)) {
        // The session changed with no reset of this view, for example at the first bind. Open the source again.
        this.open(this.#value);
        return;
      }
      if (run === this.#run) this.#fail([fillPath(String(text?.message ?? text))]);
    });
  }

  // Abort a pending fetch when the host leaves the page, so a removed element holds no request. A shown view stays,
  // and the next connect opens the source again when it has no view.
  suspend() {
    if (this.#opening) this.#reset();
  }

  close() {
    this.#reset();
    this.#value = null;
    this.#root = null;
    this.#view = null;
    this.#columns = null;
  }

  #reset() {
    this.#abort?.abort();
    this.#abort = null;
    this.#run += 1;
    showRows(this.#host);
    this.#opening = false;
    this.#selects = [];
    this.#sorter = null;
    this.#group = null;
    this.#newControls = false;
    this.#previous = null;
    this.#next = null;
    this.#bar.replaceChildren();
    this.#status.textContent = '';
  }

  // Change the view state. Give the errors, or an empty list.
  change(view) {
    if (!this.#view) return ['data.source: the rows are not open'];
    if (this.#checkingChange) return [];
    this.#checkingChange = true;
    try {
      if (!this.#shows()) return [];
    } finally {
      this.#checkingChange = false;
    }
    // In a replay, a change has an effect only on the order and the page of the stored rows.
    const { sort, page } = view;
    const next = inReplay(this.#host) ? { ...this.view, sort, page } : view;
    for (const key of ['sort', 'page']) if (next !== view && !next[key]) delete next[key];
    const errors = this.#view.change(next);
    if (!errors.length) this.#paint();
    return errors.map(fillPath);
  }

  // Show no row and keep the source value. The next session change opens the source again.
  #hold() {
    this.#reset();
    this.#view = null;
    this.#columns = null;
    setText(this.#status, t('table.loading'));
    this.#wait();
  }

  // True if the rows can show. The read of the page can clear this view or open it again. Then the caller also stops.
  #shows() {
    const run = this.#run;
    const shows = sessionShows(this.#host);
    if (run !== this.#run) return false;
    if (!shows) this.#hold();
    return shows;
  }

  #paint() {
    const result = this.#view.result();
    const { index, count, total } = result.page;
    const first = total ? index * result.page.size + 1 : 0;
    const last = Math.min(total, (index + 1) * result.page.size);
    if (total) setText(this.#status, t('table.rows', { first, last, total, page: index + 1, pages: count }));
    else setText(this.#status, result.groups?.length ? t('table.none_open') : t('table.none_match'));
    this.#update(result);
    this.#show(result);
  }

  // A component that declares page shows pages from the start, also when the fill gives no page state.
  #withPage(value) {
    if (!this.#operations.includes('page') || value.view?.page) return value;
    return { ...value, view: { ...(value.view ?? {}), page: { size: DEFAULT_PAGE_SIZE, index: 0 } } };
  }

  // An earlier fill with no group or expand keeps the controls of its version.
  #wantsNewControls() {
    if (!this.#groupSelect || !this.#operations.includes('group')) return false;
    const start = this.#value.view;
    return Number(this.#host.fill.version.split('.')[1]) >= 2 || Boolean(start?.group || start?.expand);
  }

  // The control bar: one select for each enum column of the source if the component declares filter, and
  // Previous and Next if it declares page. The bar stays the same node while the view is open, so a control
  // keeps the focus after a change. A select sets an equals filter on its column, or no filter. A filter of the
  // fill on another column, or with another operator, stays.
  #build() {
    this.#bar.replaceChildren();
    this.#selects = [];
    this.#sorter = null;
    this.#group = null;
    this.#newControls = this.#wantsNewControls();
    if (this.#sortSelect && this.#operations.includes('sort')) {
      const options = this.#value.columns.flatMap((name) => [['ascending', 'table.ascending'], ['descending', 'table.descending']].map(([order, key]) =>
        option(JSON.stringify([name, order]), t(key, { column: this.#label(name) }))));
      this.#sorter = el('select', { part: 'sort' }, option(ALL, t('table.no_sort')), ...options);
      this.#sorter.addEventListener('change', () => {
        if (!this.#view) return;
        const { sort, ...rest } = this.view;
        if (this.#sorter.value === ALL) this.change(rest);
        else {
          const [column, order] = JSON.parse(this.#sorter.value);
          this.change({ ...rest, sort: { column, order } });
        }
      });
      this.#bar.append(el('label', { class: 'view-control' }, t('table.sort'), ' ', this.#sorter));
    }
    if (this.#operations.includes('filter')) {
      for (const column of this.#columns.columns.filter((each) => each.type === 'enum')) {
        const select = el('select', { part: 'filter' },
          option(ALL, t('table.all')), ...column.values.map((value) => option(value, value)));
        // A replay has only the rows of the start page, so a person cannot change its filters.
        select.disabled = inReplay(this.#host);
        select.addEventListener('change', () => this.#filter(column.name, select.value));
        this.#selects.push({ name: column.name, select });
        this.#bar.append(el('label', { class: 'view-control' }, `${this.#label(column.name)}: `, select));
      }
    }
    if (this.#newControls) {
      const options = this.#columns.columns.map(({ name }) => option(name, this.#label(name)));
      const select = this.#groupSelect(option(ALL, t('table.no_group')), ...options);
      select.disabled = inReplay(this.#host);
      select.addEventListener('change', () => {
        if (!this.#view || this.#group !== select) return;
        const { group, ...rest } = this.view;
        if (select.value === group?.column) return;
        if (rest.page) rest.page = { ...rest.page, index: 0 };
        this.change(select.value === ALL ? rest : { ...rest, group: { column: select.value } });
      });
      this.#group = select;
      this.#bar.append(el('label', { class: 'view-control' }, t('table.group_by'), ' ', select));
    }
    if (this.#operations.includes('page')) {
      const move = (step) => {
        if (!this.#view) return;
        const view = this.view;
        const { index, count } = this.#view.result().page;
        if (index + step < 0 || index + step >= count) return;
        this.change({ ...view, page: { ...view.page, index: index + step } });
      };
      this.#previous = el('button', { type: 'button', part: 'page-previous' }, t('nav.previous_name'));
      this.#next = el('button', { type: 'button', part: 'page-next' }, t('nav.next_name'));
      this.#previous.addEventListener('click', () => move(-1));
      this.#next.addEventListener('click', () => move(1));
      this.#bar.append(this.#previous, this.#next);
    }
  }

  #filter(name, value) {
    if (!this.#view) return;
    const view = this.view;
    const others = [view.filter ?? []].flat().filter((filter) => !(filter.column === name && Object.hasOwn(filter, 'equals')));
    const filters = value === ALL ? others : [...others, { column: name, equals: value }];
    const { filter, ...rest } = view;
    const next = filters.length ? { ...rest, filter: filters.length === 1 ? filters[0] : filters } : rest;
    if (next.page) next.page = { ...next.page, index: 0 };
    this.change(next);
  }

  // Show the view state in the controls. A control that a person cannot use has aria-disabled, so it keeps the focus.
  #update(result) {
    const current = [this.view.filter ?? []].flat();
    if (this.#sorter) {
      const { sort } = this.view;
      this.#sorter.value = sort ? JSON.stringify([sort.column, sort.order]) : ALL;
    }
    for (const { name, select } of this.#selects) {
      select.value = current.find((filter) => filter.column === name && Object.hasOwn(filter, 'equals'))?.equals ?? ALL;
    }
    if (this.#group) this.#group.value = this.view.group?.column ?? ALL;
    if (this.#previous) {
      this.#previous.setAttribute('aria-disabled', String(result.page.index === 0));
      this.#next.setAttribute('aria-disabled', String(result.page.index >= result.page.count - 1));
    }
  }
}
