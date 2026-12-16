# Kit helpers

Release: v1.4.0

Import the helpers from `src/kit.js`. Call `define()` from `src/components/index.js` before you mount a catalog element. Call `register()` before you use a contract of your application. You can build, describe and check fills in Node.js or in a browser.

## `fill(name, data, options)`

Build a fill for a declared name. The contract gives the default `version`. To give a different version or add slots, set `options.version` or `options.slots`. This function builds the envelope. Use `validateFill` to check it. For a nested fill, omit `slots`.

```js
const shelf = fill('fact', { label: 'Shelf', value: 'B-14' });
```

## `createKit({ actor })`

Bind a trusted actor from the application or the message envelope. Give the actor's `type`, `id` and optional `name`. A missing or invalid actor causes a `TypeError`. The returned `fill` builds nested fills. The returned `outer` and `mount` use the bound actor for each declared authorship slot. They use the bound actor even when `options.slots` has an authorship value.

```js
const kit = createKit({ actor: { type: 'agent', id: 'loan-helper' } });
const shelf = kit.fill('fact', { label: 'Shelf', value: 'B-14' });
const data = { title: 'Field guide to moss', facts: [shelf] };
const value = kit.outer('card', data);
const element = kit.mount('card', data, { parent: document.body });
```

## `mount(name, data, options)`

Create, fill and return an element. Set `options.parent` to append it. Set `options.slot` to put it in a named slot of its parent. You can give `version` and `slots` as for `fill`. Set `options.actor` to bind the actor and fill its declared authorship slot. Set `options.action` in application code to bind a tool before the element gets its fill. An invalid binding or an element without action support causes a `TypeError` before the helper appends the element. The element checks the fill and shows a refusal for invalid data. An unknown name or a contract with no defined element causes a `TypeError`.

Set `options.values` to give the values that the page bound for the fill, and `options.bound` to name the fields that take only a bound value. They have the form of the keys `values` and `bound` of [`surface`](#surfaceroot--regions-actions-actor-values-). The element keeps a frozen copy and checks each later fill against it. An invalid value, or `bound` with no `values`, causes a `TypeError`. These two options are experimental.

```js
const renew = mount('action-button', { label: 'Renew' }, {
  parent: card, slot: 'actions', action: { tool: 'loan.renew', label: 'Renew' },
});
```

## `onAction(root, handler)`

Listen for `mu-action` on an element or a root that contains it. The first helper listener that receives an action event calls its handler. The handler gets `(tool, args, id, request, element)`. The full request includes any typed edits. The handler can return a receipt or a promise that gives a receipt. Give `ok` as `true` or `false`. If present, `message` and `reference` must be text, with 200 and 80 characters maximum. A receipt can also give `service`, the short name of the service, and `code`, the reason code of the service. Each must be text with 80 characters maximum. The element shows them as text after the message, for example `Not done: The tray is full. Service: Seed orders. Code: tray-full.` A receipt with no `service` and no `code` shows only its message. If the receipt gives an `id` or a `key`, each must match the request. The helper adds the request id only to a valid receipt with no `id`.

If the handler throws, the promise rejects or the result is invalid or refused, the action stays pending. An action button or form shows `Pending: No receipt came back.` and offers Retry and Cancel. The same controls show after the wait limit if the handler gives no answer. Retry uses the same key and a new id. A late receipt can still resolve the pending action. After Cancel, a late receipt cannot change the action. A valid receipt with `ok: false` shows `Not done`. A local failure before send gives its own reason. Call the returned function to remove the listener.

```js
const stop = onAction(renew, (tool, args, id, request) => sendToApi(request));
```

## `serviceHandler({ service, base, send, path })`

Make an `onAction` handler for one service. Use one handler for each service, so that a page with several services sends each request to the correct origin. `service` is the short name of the service, with 1 to 80 characters. `base` is the absolute `http` or `https` URL of the service API. `send(url, request)` is the transport of the application. It adds the credentials and returns a promise of a `Response`, for example from `fetch`. Set `redirect: 'error'` with `fetch`. Other transports must also prevent redirects. `path(tool, args, request)` gives the path of the request, relative to `base`. The default path is the tool name. The handler refuses a path that leaves `base`, and then it sends nothing.

The handler maps the response to a receipt with `receiptFromResponse(response, service)`. The service decides, and the handler only reads the decision:

- A `2xx` response with the JSON body `{ "ok": true }` gives a receipt with `ok: true`.
- A `2xx` or `4xx` response with the JSON body `{ "ok": false, "code": "tray-full" }` gives a refusal. The receipt has `service` from the binding and `code` from the body. The body cannot set the service name.
- The body can also give `id`, `key`, `message` and `reference`. The handler ignores other fields.
- Keep each receipt body at 4096 bytes of UTF-8 or less. If a streamed body exceeds this limit, the handler cancels the read.
- The handler gives no receipt if the final URL is invalid or outside `base`, or if the response reports a redirect with no final URL. The action stays pending.
- If `send` throws, the status is not `2xx` or `4xx`, or the body is not a valid receipt, no receipt came back. The action stays pending.

```js
const seeds = serviceHandler({ service: 'Seed orders', base: 'https://seeds.example.test/api/',
  send: (url, request) => fetch(url, {
    method: 'POST', body: JSON.stringify(request), credentials: 'include', redirect: 'error',
  }) });
onAction(orderButton, seeds);
```

## `queueActions(root, queue)`

Connect the action elements below `root` to an offline queue of `src/offline/queue.js`. Each action goes through the queue, online and offline. The helper is `onAction` with `queue.perform`, and `queue.listen(root)` for the cancel events and for the steps of `mu-action-queue`. The queue gives each element its pending detail. After the queue checks a transport receipt, it returns the receipt with the id from the original call of `perform`. Call the returned function to remove the listeners. In a page that binds a session, connect the queue at the session root or below it. [Offline queue](../docs/contracts/offline-queue.md) gives the rules.

```js
const queue = await openQueue({ principal: memberId, send: (request, { signal, principal }) => sendToApi(request, signal, principal) });
const stop = queueActions(document.body, queue);
```

## `describe(name, { values, bound } = {})`

Get a JSON Schema (Draft 2020-12) for the component's `data`. The schema has the resolved fields, types, limits and allowed values. A component field refers to the schema of a nested fill.

With `values` and `bound`, the options of `validateFill`, each field that takes a bound value gets its declaration. The field accepts `{ "bind": "<name>" }` with the binding names of the page that fit. Where the field permits only a binding, the schema refuses text. If a field can have two forms, the data schema is a `oneOf` of object schemas. The schema refuses a label next to a binding, because the kit shows the label of the binding. A contract with more than 64 forms causes a `TypeError`. With no options, the schema has no binding. The two options are experimental.

```js
const cardDataSchema = describe('card');
```

## `toolSchema(name, { values, bound } = {})`

Get a JSON Schema (Draft 2020-12) for the full fill. The schema includes the component name, version, data and declared slots. You can give this schema to a tool that builds fills. Enable date format checks in your JSON Schema validator. Use `validateFill` for all the catalog checks. The element also checks its bound actor and its own rules.

```js
const cardFillSchema = toolSchema('card');
```

The options are the options of `describe`. They also apply to each nested fill.

## `brief(names, { labels, values, bound } = {})`

Get a short text for the instructions of a model. The text has the version, the description, the fields, the slots and the limits of each component in `names`. A component that a field needs comes after them with the mark `(part)`. If a field accepts several components and `names` has one or more of them, the text gives only those. The same input always gives the same text.

`labels` gives the visible label of each action: `{ "<component>": "<label>" }`, or a list of labels. `values` and `bound` are the options of `validateFill`. The text gives the name, the label and the meaning of each binding that a field accepts. It never has a tool name, a row or a bound value. An unknown name causes the same `TypeError` as in `describe`. The helper is experimental. [Brief a model](../docs/guides/operations/brief-a-model.md) shows it together with `toolSchema`.

```js
const instructions = brief(['card', 'action-button'], { labels: { 'action-button': 'Renew loan' } });
```

## `surface(root, { regions, actions, actor, values })`

Declare the regions of a surface that a model arranges. A region is `{ name, allow, max, width, bound }`: a lowercase name, the permitted component names, the maximum number of items, 1 to 20, and the optional declared width `narrow`, `medium` or `wide`. The element of each region is below `root` and has the attribute `data-mu-region` with the name of the region. Its children are the default content. A region element cannot hold another element with `data-mu-region`. `actions` maps each action id to an action binding. `actor` is the trusted actor of the model, for each authorship slot. `values` maps each binding name to a value that the page checked: `{ value, label, meaning, unit, subject, citation }`. The optional `bound` of a region maps `<component>.<field>` to the meanings that the field accepts there, and the field then takes no model text. A fill names a value as `{ "bind": "<name>" }`. The keys `values` and `bound` are experimental. [The adaptive screens guide](../docs/guides/adaptive.md#bind-a-checked-value) gives their rules. An invalid declaration, or a region with no element or with more than one element, causes a `TypeError`.

`surface.arrange(value)` checks the arrange fill `{ arrange, items }`. With no error, the region shows the items in their order, and the method gives an empty list. With an error, the region keeps its earlier content, and the method gives the errors. The method also refuses the fill if the element of an item refuses its data for a rule of its component, for example an `editable-form` title that is not the title of its binding. Only the newest `surface()` over a root, or over a region element, can arrange the region. A call to an older surface gives an error and changes nothing. The method also gives an error if the region element is not below `root` now. An element of an earlier fill keeps its node, and thus its state, if the new fill has the same item and the same surface made it. A version that differs only in its patch number gives the same item. The method refuses a fill that removes a pending action or an open confirm step at any depth of the region, also in the default content of the page. Only a control that the kit made counts, not a `data-state` attribute in page markup. A fill names each operation, the tool and the bound arguments of an action, on one item at most, also with two action ids. An item uses only a binding whose keys its component uses, so a form or upload binding cannot go on an `action-button`. Each item, and the items of the region as one group, must keep the [composition rules](../docs/contracts/composition.md). The method also refuses a new action item if an element below `root` that stays on the page has the same tool and bound arguments. Each permitted component must have model content (`ai_content: true`) or be `action-button`, whose texts come from its binding. [Tree contract](../docs/contracts/tree.md) gives the rules.

```js
const desk = surface(main, {
  regions: [{ name: 'answer', allow: ['card', 'table', 'editable-form'], max: 4 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans', title: 'Renew the due loans',
    editable: { note: 'Note' } } },
  actor: { type: 'agent', id: 'desk-helper' },
});
const errors = desk.arrange({ arrange: 'answer', items: [fill('card', { title: 'Renew a loan' })] });
```

### `surface.compose(value, { session })`

Check a compose tree `{ compose, root }` and show it in its area. This method, the declaration keys below and `validateCompose` are experimental in release 1.3. The [tree contract](../docs/contracts/tree.md#compose) gives the format, the checks and the codes.

The declaration of `surface` takes three more keys, and `regions` is then optional:

- `compose`: a list of areas `{ name, allow, children, max_depth, max_nodes, width, bound }`. `children` gives the permitted children of each layout part: `stack`, `grid` and `tabs`. The element of an area has the attribute `data-mu-region` with the name of the area. Its children are the fallback view.
- `fixed`: the names of the fixed regions. The element of each has the attribute `data-mu-fixed` with its name. No tree changes it.
- `sources`: the columns that a tree can name for each source, for example `{ payments: ['due', 'amount'] }`. Bind the rows with `bindSource` at or above the area before you show a tree.

`surface.areas` gives the names of the areas. With a valid tree, the area shows the tree, and the method gives an empty list. With an error, the area keeps its earlier content, and the method gives a list of errors `{ path, code, message }`. Pass that list to `correction` to ask the model for a new tree. Discard a tree that gets the code `late-result`. A tree that gets the code `page-state` can be valid later, for example after the page binds a source. With a session bound above the area, give the session value of the call that asked for the tree, as for `arrange`.

```js
const answers = surface(main, {
  compose: [{ name: 'answer', allow: ['stack', 'card'], children: { stack: ['card'] }, max_depth: 2, max_nodes: 5 }],
  actor: { type: 'agent', id: 'desk-helper' },
});
const refused = answers.compose({ compose: 'answer', root: { ...fill('stack', { label: 'Loans' }), children: [fill('card', { title: 'Renew a loan' })] } });
```

### `surface.freshness(name, record)`

Gives a region or an area the freshness state of the page: `current`, `needs_check` or `replaced`, or `null` for no statement. The line shows just before the element of the region or the area, and the state goes at the start of its `aria-description`. The kit does not send a new action in the place with a tool that the record blocks. A fill cannot set the state, and a new fill or tree keeps it. A session change removes it. Call `define()` of the components first, or the method throws a `TypeError` and changes nothing. A record that is not valid causes a `TypeError`, and the place then shows the state unknown and holds each action. [Freshness contract](../docs/contracts/freshness.md) gives the rules. From release 1.5.0.

### `validateCompose(value, declaration)`

Check a compose tree against a surface declaration with no page. Get the same list of errors as `surface.compose`, without the errors that need the page. An invalid declaration causes a `TypeError`.

```js
const codes = validateCompose({ compose: 'sidebar', root: fill('card', { title: 'Loan' }) }, {
  compose: [{ name: 'answer', allow: ['card'], max_depth: 1, max_nodes: 1 }], actor: { type: 'agent', id: 'desk-helper' },
}).map(({ code }) => code);
// ['unknown-area']
```

## `validateArrange(value, declaration)`

Check an arrange fill against a surface declaration `{ regions, actions, actor, values }`, with no page. Get the same list of errors as `surface.arrange`. An invalid declaration causes a `TypeError`.

```js
const errors = validateArrange({ arrange: 'sidebar', items: [] }, { regions: [{ name: 'answer', allow: ['card'], max: 2 }] });
// ['arrange: no region has the name sidebar', 'items: must be a list of 1 to 20 fills']
```

## `bindFollowUp(root, id, { label, template })` and `validateFollowUp(root, reference)`

`bindFollowUp` binds a follow-up on a node of the page, for example a thread. The page owns the label and the message template. A `data-grid`, a `table` or a `card` below the node shows a follow-up button when its fill names the id in `data.follow_up`. `validateFollowUp` gives the errors of a reference `{ followUp, label }` for the bindings of a root. The message of a follow-up has `parts`, a frozen list of `{ kind: 'template', text }` and `{ kind: 'value', slot, text }`. Send the template parts as the intent of the person and the value parts as quoted data. `text` is for display only. [src/thread/README.md](thread/README.md#follow-ups) gives the rules.

## `bindSource(root, name, spec)`

Binds a data source to a node of the page. The spec gives `columns`, an optional `key` column, and `rows` or an async `fetch`. A `table` or a `data-grid` below the node shows the source when its fill names it in `data.source`. The function gives `{ errors, source }`. If `errors` is empty, the source is bound. Each open calls `fetch({ signal })`. A new fill, a move or a removal of the element aborts the signal of the earlier open. A source has at most 4 fetch calls at the same time (`MAX_FETCHES` in `src/render/source.js`). A later open waits until an earlier call settles, and an open that aborts while it waits calls no fetch. An abort stops the open at once, but its call keeps its place until the fetch of the page settles. The fetch must settle when its signal aborts. A fetch that never settles holds its place, and later opens of the source wait. A second bind of the same name on the same node is refused. [docs/guides/adaptive.md](../docs/guides/adaptive.md#bind-a-data-source) gives the rules.

## `bindSession(root, { value, read })`

Binds an opaque session value on a node of the page, for example the id of the person, the tenant and the sign-in. The function gives `{ errors, session }`. Call `session.change(next)` when the person or the tenant changes, and `session.end()` at a sign-out. The kit then discards each late result of the old session below the node: stream events and snapshots of `mu-thread`, rows of a bound source, queue receipts, follow-ups of old rows, arrange fills and compose trees. Each region and each compose area of a surface shows its default content again. The kit sends `mu-session-discard` with the kind of each discarded result. With a session, give the session value to `thread.push(event, { session })` and to `surface(...).arrange(value, { session })`. The optional `read` function gives the session value of the origin for several tabs. [Session change](../docs/contracts/session.md) gives the rules.

## `captureReplay(target, options)` and `validateReplay(record)`

`captureReplay` makes a replay record of an answer as it shows now. The target is a kit element, a region element or a compose area element of a surface, or a `mu-thread` with the option `messageId`. The options give the version of each shown source in `versions`, the `theme` name, the `fixed` regions and the `producer` record. The function gives `{ errors, record }`. The record is JSON data with the fills, the rows of the start page of each source, the bound values and the versions. With a session, it has only content of the present session. `validateReplay` gives the list of errors of a record.

`showReplay(parent, record, { theme, session, components })` from `src/replay/show.js` shows a record read-only. It calls no fetch of the page, and no kit event of the replay reaches the page. It is not an export of `kit.js`, because it needs a browser to load. [Replay](../docs/contracts/replay.md) gives the rules.

## `setLocale(locale, { texts, timeZone } = {})`, `kitTexts()` and `formatValue(value, { type, format, currency } = {})`

`setLocale` sets the language of the kit texts and their translations. It does not change the `lang` attribute of the document. Call it before `define`. A second call before the first kit text replaces the full table. A key with no translation shows the English text. An error in the table causes a `TypeError`, and the kit keeps no part of the table. `kitTexts` gives the English table. `timeZone` is the time zone of each date and time, and the default is `UTC`. `formatValue` gives a value in the form of the locale as a string, for an element of the application. `format` is `number`, `percent`, `currency`, `date` or `date-time`. With no locale, the result is the raw text. An unknown format, or the format `currency` with no code, causes a `TypeError`. The three functions are experimental. [Set a locale](../docs/guides/operations/set-a-locale.md) shows the call, and [Locale](../docs/contracts/locale.md) gives the rules.

## `validateFill(value, { values, bound } = {})`

Check an outer fill against the registry. Get a list of readable errors with paths, or an empty list when the fill is valid. With `values` and `bound`, the check reads each bound value, as `mount` does with the same options. With no options, the check has no bound value, and it refuses a bind object. The two options are experimental.

```js
const errors = validateFill(fill('button', {}));
// ['data.label: a required field is missing']
```

## `checkFill(value, { values, bound } = {})`

Check an outer fill against the registry. Get one object `{ path, code, message }` for each error that `validateFill` gives, in the same order. The options are the options of `validateFill`. An empty list means the fill is valid. Use `code` to count or handle errors and `message` for display. The [validation contract](../docs/contracts/composition.md#validation-error-codes) lists the stable codes.

```js
const errors = checkFill(fill('button', {}));
// [{ path: 'data.label', code: 'missing-required', message: 'data.label: a required field is missing' }]
```

## `correction(errors, { maxErrors } = {})`

Pass the error objects from `checkFill`, `validateCompose` or `surface.compose` to get one line per error, in order. An error with the code `late-result` or `page-state` gets no line, because a model cannot correct it. Each line gives a path, a code and the applicable contract limit or rule. The helper uses the containing path for an undeclared key. It omits values and undeclared keys from the fill. For a field that needs a different bound value, the line gives the names of the bindings that the field accepts, and never their values. Pass the original error objects so the helper can use their contract details. A copied or deserialized object has no correction line.

`maxErrors` is a nonnegative integer and defaults to 10. An invalid limit causes a `RangeError`. An empty list or a limit of zero gives an empty string.

```js
const text = correction(checkFill(fill('button', {})), { maxErrors: 1 });
// 'data.label (missing-required): Give text of 1 to 40 characters.'
```

## `validateComposition(value, { width, values, bound })`

Check an outer fill and the [composition rules](../docs/contracts/composition.md). `width` is optional: the declared width `narrow`, `medium` or `wide` of the part of the page that shows the fill. With a fill error, get the fill errors. Else get the rule errors, or an empty list. `values` and `bound` are the options of `validateFill`. Each rule error ends with `(rule <code>)`. A different `width` causes a `TypeError`. `validateFill` does not check the rules, because a new rule that refuses a valid fill needs a major release.

```js
const actor = { type: 'agent', id: 'desk-helper' };
const table = fill('table', { label: 'Loans', columns: ['Title', 'Due', 'Fee', 'Shelf'], rows: [] },
  { slots: { authorship: actor } });
validateComposition(table, { width: 'narrow' });
// ['data.columns: a narrow region shows 3 columns at most (rule grid-columns)']
```
