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
| `contracts` | The contract version of each component in the record, at each depth. |
| `producer` | Optional. The producer record ([envelope](envelope.md), "The producer record"). |
| `content` | The content, with its `kind`. See "The content". |
| `sources` | One entry for each component that shows a bound source. See "The sources". |
| `fixed` | The fills of the fixed regions of the page: a list of `{ name, fills }`. |

### The content

| `kind` | Other keys |
|---|---|
| `fill` | `fill`: one outer fill. |
| `arrange` | `region` and `items`: the region name and its outer fills, in their order. |
| `message` | `messageId`, `actor` and `parts`. A part has the type `text`, `component` or `notice`. |

A later release can add a kind. A kit that does not know the kind refuses the record.

### The sources

Two components can show one source with different views. Thus an entry belongs to a component, not to a source name.

| Key | Value |
|---|---|
| `at` | The path of the fill in the record, for example `content.items[0]`. |
| `name` | The name of the source. It is the name in the fill. |
| `version` | The version of the source, from the page. |
| `key` | Optional. The key column. |
| `columns` | The declared columns of the stored rows. |
| `view` | The start view state. |
| `rows` | The rows of the start page, in their order. |
| `total` | The count of the rows of the start view on all pages. |

An entry has only the shown columns, the key column and the columns that the start view uses. A start view with an expanded row has each column of the source. A sort, a filter or a page change of the person does not change the entry.

## Make a record

`captureReplay(target, options)` from `src/kit.js` gives `{ errors, record }`. If the errors list is empty, `record` is valid. The function does not throw.

The target is one of these:

- a kit element;
- a region element of a surface, with the attribute `data-mu-region`;
- a `mu-thread`, with the option `messageId`. The message must be final.

| Option | Value |
|---|---|
| `versions` | The version of each shown source, by name. It is necessary for each source in the record. |
| `theme` | The name of the theme of the page. The default is `default`. |
| `fixed` | The fixed regions: a list of `{ name, elements }`. |
| `producer` | The producer record. A message gives its own producer record. |
| `messageId` | The message of a thread. |

Call the function after the first page of each source is open. Before that, the function gives an error. An element with child elements also gives an error, because the page owns the child elements and a fill does not have them.

`validateReplay(record)` from `src/kit.js` gives the list of errors of a record. The two functions do not need a browser to load, so a server can check a record before it keeps it.

## Show a record

`showReplay(parent, record, { theme, session })` from `src/replay/show.js` adds the replay at the end of `parent`. It gives `{ errors, state, remove }`. `remove()` takes the replay off the page. `theme` is the name of the theme that the page shows now, and its default is `default`. Call `define()` of `src/components/index.js` first.

| `state` | What shows |
|---|---|
| `full` | The stored screen, with the label "Replay" and the time of the record. |
| `partial` | The stored screen, with the label "Partial replay", the time and each reason. Some fills can show as text. |
| `refused` | Only a notice. The record did not pass the check. |
| `late` | Nothing. The record does not belong to the current session. |

### The read-only rules

1. A component with a source shows only the stored rows. The kit does not read the source of the page and never calls its `fetch`.
2. Each action, follow-up, upload, field, form, confirm step, filter and link shows as not active.
3. No kit event of the replay reaches the page.
4. A person can change only the order and the page of the stored rows, and can open and close the parts of a component.
5. If the source had more rows than the record, a line gives the two counts.
6. A control of a registered component is not active. The page owns the code of a registered component, so that code must not read data of the page or call a service when it renders.

### The version check

| Case | Result |
|---|---|
| The kit has each stored contract version, and the theme is the theme of the page | `full` |
| The kit does not have a contract version, or the element is not defined | `partial`. The fill shows its stored values as text, and the stored rows as a plain table. |
| A fill has an image | `partial`. The record does not have the image file, so the kit does not load it. The fill shows as text. |
| The theme is not the theme of the page | `partial`. The components show in the theme of the page. |

The kit never shows a value that is not in the record. A version is available if the version rule of a fill accepts it ([catalog](../../catalog/README.md)).

### The session

The render obeys the rules of the [session change](session.md). With a session bound above `parent`, give the session value of the call that asked for the record as `session`. For a missing or a different value, the kit shows nothing, gives the state `late` and sends one `mu-session-discard` event with the kind `replay`. A session change or a sign-out removes each replay below its root.

## What the application owns

The application owns the store of the records, the access check of the person before a replay, and the retention of the records. A record has the data that the person saw. The kit does not sign a record. If the application must find a changed record, it keeps its own digest or signature.

## Compatibility

The functions are optional. Nothing changes for a page that does not use them.
