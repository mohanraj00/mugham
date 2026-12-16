# Replay, version 1

An application can show a past answer again, as the person saw it first, for example for an audit or a support case. This contract gives the replay record, the function that makes it, and the rules of its read-only render.

The record side is `src/replay/record.js`, and the render side is `src/replay/show.js`. The schema is `src/replay/record-v1.schema.json`. The tests are `tests/replay.test.mjs` and the browser check `tests/browser/replay.mjs` of `examples/apps/replay.html`.

This contract is new in release 1.3.0. It is experimental until the [compatibility statement](../COMPATIBILITY.md) names it as stable.

## The record

A record is JSON data. It has no action binding, no follow-up binding and no function.

| Key | Value |
|---|---|
| `format` | The number 1. |
| `captured` | The time of the capture in UTC, for example `2026-12-05T10:00:00.000Z`. |
| `kit` | The release of the kit that made the record. |
| `theme` | The name of the theme of the page, from the page. |
| `locale` | Optional. The language tag that the page gave to `setLocale`. A page with no locale gives no key. |
| `contracts` | The contract version of each component in the record, at each depth. |
| `producer` | Optional. The producer record ([envelope](envelope.md), "The producer record"). |
| `content` | The content, with its `kind`. See "The content". |
| `sources` | One entry for each component that shows a bound source. See "The sources". |
| `fixed` | The fills of the fixed regions of the page: a list of `{ name, fills }`. |
| `values` | Optional. One entry for each component that the page gave bound values. See "The bound values". |
| `freshness` | Optional. The freshness state of each view that has one, from release 1.5.0. The [freshness contract](freshness.md#replay) gives the entries. |

### The content

| `kind` | Other keys |
|---|---|
| `fill` | `fill`: one outer fill. |
| `arrange` | `region` and `items`: the region name and its outer fills, in their order. |
| `message` | `messageId`, `actor` and `parts`. A part has the type `text`, `component` or `notice`. |
| `compose` | `area` and `root`: the area name and the tree of a [compose fill](tree.md#compose). |

A node of `root` is an outer fill. A layout part (`stack`, `grid` or `tabs`) also has `children`, a list of 1 to 20 nodes. A node has no action id. The path of the first node is `content.root`, and the path of a child is, for example, `content.root.children[1].children[0]`. The start tab of `tabs` is the start tab of the fill (`selected`, or the first tab). A tab that the person selected later is not in the record.

A later release can add a kind. A kit that does not know the kind refuses the record.

### The sources

Two components can show one source with different views. Thus an entry belongs to a component, not to a source name.

| Key | Value |
|---|---|
| `at` | The path of the fill in the record, for example `content.items[0]`. |
| `name` | The name of the source. It is the name in the fill. |
| `version` | The version of the source, from the page. |
| `key` | Optional. The key column. |
| `columns` | The declared columns of the stored rows, with their `format` and `currency` ([locale](locale.md#numbers-and-dates)). |
| `view` | The start view state. |
| `rows` | The rows of the start page, in their order. |
| `total` | The count of the rows of the start view on all pages. With a group, it counts only the rows of the open groups. |
| `groups` | Only with a group in the view. The group headers of the start page, in their order: a list of `{ value, collapsed, count }`. `count` is the count of the rows of the group on all pages. |

An entry has only what the first screen shows:

- the shown columns and the group column;
- the key column, if the first screen shows the key: in a Details button, in the follow-up button of a table or in the row header of a data grid;
- an `equals` filter on an enum column with its column, if the component has filter controls, because the select shows the value.

The entry has no other filter, because no control shows it. The entry has no sort by a hidden column. The rows keep the order that the person saw. In `view.group.collapsed`, the entry has only the closed groups with a header on the first page. It has the key of an expanded row only if the first page showed that row. The fill in the record has the same start view. The detail of an expanded row shows only the shown columns. A closed group has its header in `groups`, and the record has none of its rows. A sort, a filter or a page change of the person does not change the entry.

One limit applies to a fill with a contract version before 1.2.0. If it has no group and its view opens a row that is not on the first page, its first screen has Details buttons and a Group by control. The entry does not have the key of that row, so the replay does not show these controls.

### The bound values

A fill can name a value of the page with `{ "bind": "<name>" }`. The fill in the record keeps the name, and `values` keeps the value that showed.

| Key | Value |
|---|---|
| `at` | The path of the fill in the record, for example `content.items[0]`. |
| `values` | The bindings that the fill names. A binding that the fill does not name is not in the record. A bound value in a closed card is in the record, because the person can open the card on that screen. |
| `bound` | The meanings that the region or the area permits for each bound field. A key for a component that is not available, or that the record does not use, has no effect. |

## Make a record

`captureReplay(target, options)` from `src/kit.js` gives `{ errors, record }`. If the errors list is empty, `record` is valid. The function does not throw.

The target is one of these:

- a kit element;
- a region element or an area element of a surface, with the attribute `data-mu-region`;
- a `mu-thread`, with the option `messageId`. The message must be final, and the thread must show it. If a change of the message waits for a paint, if the thread paints now, or if a pending action or an open confirm step holds an old part, the function gives an error.

| Option | Value |
|---|---|
| `versions` | The version of each shown source, by name. It is necessary for each source in the record. |
| `theme` | The name of the theme of the page. The default is `default`. |
| `fixed` | The fixed regions: a list of `{ name, elements }`. Each element has the session value of the target, or no session. |
| `producer` | The producer record of a fill or a region. For a message, the record has the producer record of the message, or none, and the kit ignores this option. |
| `messageId` | The message of a thread. |

Call the function after the first page of each source is open. Before that, the function gives an error. An element with child elements also gives an error, because the page owns the child elements and a fill does not have them.

An area that shows a [compose tree](tree.md#compose) gives a record of the kind `compose` (mohanraj00/mugham#330), also if the tree has only one component. The source of a component in a closed tab must also be open. An area that shows no compose tree has the rules of a region.

The record gives the area as it shows now. The function compares the position of the elements with the tree that `surface.compose` showed. It does not compare their fills:

- If the page added, removed or moved an element or a text below the first element of the tree, or added one next to it, the function gives an error.
- If the slot of a child is not the name of its tab in the present fill of `tabs`, the function gives an error.
- If the page gave a new fill to an element, the record has the new fill.
- If the page replaced the first element of the tree, the area shows no compose tree, and the rules of a region apply. The record has the kind `arrange`, and an element with child elements gives an error.

### The check of a record

The check does not throw. It refuses a record if one of these conditions is true:

- The record has more than 40 levels, 200,000 items, 4,000,000 characters, or 10,000 items in one list or object. The check stops at the limit during the copy.
- A compose tree has more than 6 levels or more than 60 nodes. The check applies these limits after the copy of the record and before the check of the nodes. It does not know the smaller limits of the area.
- Two nodes of a compose tree have different authors, also if a node shows as text. See "The author and the producer".
- A node of a compose tree is a component of the kit that a [surface cannot permit](tree.md#compose) in an area: a component with no model content, for example `badge`, or a component with no element of its own, for example `fact`.
- A layout part of an available version has a bound value or a fill in its data. `tabs` of an available version does not have one child for each tab, or two of its tabs have the same name.
- A layout part has no child, or a component of the kit that is not a layout part has children. A component that the kit does not know can have children, because it can be a layout part of a later release.
- A stored row does not agree with a stored filter, or an entry has more rows than one page.
- A fill, a source reference or a group does not agree with its rules.
- `locale` is not a language tag, or the `format` or the `currency` of a column does not agree with the rules of a source.

### The element in a kit element

A kit element can make other kit elements in its shadow root. For example, a chart makes its data table, and a card grid makes its cards. The fill of such an element has the texts that show, not the raw values. Thus the function refuses it as a target and in `fixed`, and the error names the outer element. Use the outer element as the target. A kit element in the shadow root of page code is permitted, also in the element of a registered component.

### The session of a record

A record has only content of the present session. If a session is above the target or above an element of the record, these rules apply:

1. Each fill must belong to the present session. A fill from before the first bind or the first connect belongs to the first session that governs its element. After a change, a sign-out or a move to a different session, the function gives an error until the page fills the element again. If the page moves a thread or a region to a different session off the page, the function gives an error.
2. The function calls the `read` of the session. If `read` does not agree with the session, the function gives an error.
3. If `read` changes the session, ends it or changes the content, the function gives an error. The same rule applies if `read` moves an element to a different session, replaces it or fills it again, also with equal data. The function copies the options before it reads the target.
4. During the clear of a session, the function gives an error.
5. Each element of the record, also in `fixed`, has the session value of the target, or it is page content with no session. If an element has a different session value, the function gives an error. The same rule applies to an element off the page, which keeps its last session. If the target has no session, no element can have one.

A table can show fixed rows that the page bound above a nearer session. They are on the screen of the target, so the record has them.

An element in a replay gives an error, as a target or in `fixed`.

With an error, `record` is `null`.

`validateReplay(record)` from `src/kit.js` gives the list of errors of a record. The two functions do not need a browser to load, so a server can check a record before it keeps it.

### The author and the producer

The record obeys the actor rule of the [thread](../../src/thread/README.md). In a message, only a card can name an author that is not the actor of the message. A card in a message of an agent or a system cannot name a person. In a compose tree, each node has the same author, because `surface.compose` gives the actor of the surface to each node. The check cannot find a record in which a person changed each author to the same other author. Thus the application must keep the record safe (see "What the application owns"). A producer record obeys the rules of the [envelope](envelope.md). If a record does not obey these rules, the kit refuses it.

## Show a record

`showReplay(parent, record, { theme, session, components })` from `src/replay/show.js` adds the replay at the end of `parent`. The parent must be on the page. The function gives `{ errors, state, remove }`. `remove()` takes the replay off the page. `theme` is the name of the theme that the page shows now, and its default is `default`. Call `define()` of `src/components/index.js` first.

| `state` | What shows |
|---|---|
| `full` | The stored screen, with the label "Replay" and the time of the record. |
| `partial` | The stored screen, with the label "Partial replay", the time and each reason. Some fills can show as text. |
| `refused` | Only a notice, if the record did not pass the check. Nothing, if the parent is not on the page. |
| `late` | Nothing. The record does not belong to the current session, or the session ended or changed. |

### The read-only rules

1. A component with a source shows only the stored rows. The kit does not read the source of the page and never calls its `fetch`.
2. Each action, follow-up, upload, field, form, confirm step, filter, Group by control, group button, Details button and link shows as not active.
3. No kit event of the replay reaches the page. A native event of the browser, for example the `click` on a tab, can reach the page.
4. A person can change only the order and the page of the stored rows, select a tab, and open and close the parts of a component.
5. If the source had more rows than the record, a line gives the two counts.
6. A sort changes the order of the rows in each group. The groups keep their stored order.
7. A registered component shows as text, also in a kit component, because its element is page code. To show it, name it in the list `components`. Its controls are then not active, and its code must not read data of the page or call a service.

### The version check

| Case | Result |
|---|---|
| The kit has each stored contract version, and the theme is the theme of the page | `full` |
| The kit does not have a contract version, or the element is not defined | `partial`. The fill shows its stored values as text, and the stored rows as a plain table. |
| A fill has an image | `partial`. The record does not have the image file, so the kit does not load it. The fill shows as text. |
| The record does not have each bound value that a fill names | `partial`. The fill shows as text. |
| `components` does not name a registered component of a fill | `partial`. The fill shows as text. |
| The theme is not the theme of the page | `partial`. Each fill shows as text. |

In a compose tree, a component that shows as text stays in its place in the layout. If a layout part is not available, that part and each node below it show as text, in the order of the tree. The same rule applies to a component with children that the kit does not know. For `tabs`, the label of each tab comes before the text of its child. If the kit cannot read the labels of a later version, it shows the stored data of the tabs, and then the children.

The density rules of a page do not reach into the replay. Thus, if a layout part has a `density`, `showReplay` copies the values of the [density tokens](../guides/theme.md#compact-density-and-full-width) from the place of the replay. To read them, it adds a hidden element to `parent` and removes it immediately. It copies the values one time. If the page changes these tokens later, show the replay again.

The kit never shows a value that is not in the record. A version is available if the version rule of a fill accepts it ([catalog](../../catalog/README.md)).

### The locale

The rows have the raw values. A replay shows the kit texts, the numbers and the dates in the locale and the time zone that the page has now, also if `locale` in the record is different. A different locale does not change `state`. "Record details" shows the stored `locale`.

On a page with no locale, a full replay shows a raw number with no currency code, the same as a live page with no locale.

A fill that shows as text shows each raw value. A number in a column with the format `currency` then has its currency code after it, for example `1234.5 EUR`.

### The session

The render obeys the rules of the [session change](session.md). With a session bound above `parent`, give the session value of the call that asked for the record as `session`. For a missing or a different value, the kit shows nothing, gives the state `late` and sends one `mu-session-discard` event with the kind `replay`.

A session change or a sign-out removes each replay below its root. A move of a replay to a different session also removes it. The replay is then empty, also if the page keeps the element and adds it again. `state` becomes `late`. Page code can run while `showReplay` runs. If it binds, changes or ends the session, nothing shows. The same rule applies if it moves `parent` to a different session, takes `parent` off the page or takes the replay out of `parent`. A move of `parent` in the same session has no effect.

## What the application owns

The application owns the store of the records, the access check of the person before a replay, and the retention of the records. A record has the data that the person saw.

The kit does not sign a record. The check finds a record that does not agree with the rules, but it cannot find a changed record that agrees with them. The bound values, the author, the rows and the versions in a record are claims of the record. Thus the application must do these steps:

1. Keep each record in a store that a model or another person cannot change.
2. At the capture, make a digest or a signature of the JSON text of the record. Keep it apart from the record.
3. Before a replay, compare the digest of the stored text. If it is different, do not call `showReplay`.

## Compatibility

The functions are optional. Nothing changes for a page that does not use them.
