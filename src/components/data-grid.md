# Data grid

`mu-data-grid` shows an editable grid, like a small spreadsheet. Its contract is [catalog/data-grid.json](../../catalog/data-grid.json). The grid has column headers, row headers and typed cells. A person moves between the cells with the keyboard and edits one cell in place. The kit computes no formula. The application computes each total and sends it as a value.

```js
import { define } from './src/components/index.js';
import { onAction } from './src/kit.js';
define();
const grid = document.createElement('mu-data-grid');
grid.actor = { type: 'agent', id: 'agent-budget' };
grid.action = { tool: 'budget.set_amount', arguments: { budget_id: 'B-2027' }, title: 'Synthetic budget 2027',
  rows: { rent: 'Rent', food: 'Food' }, columns: { jan: { label: 'January', type: 'number' } } };
grid.fill = fill;
onAction(grid, (tool, args, id, request) => postToTheApi(request));
```

## Data

| Contract | Fields |
|---|---|
| `data-grid` | `label`, 1 to 120 code points. `columns`: 1 to 30 columns. `rows`: 0 to 200 rows. |
| `data-grid-column` | `key` and `label`. `type`: `text`, `number`, `date` or `choice`. `read_only`: optional. `choices`: 1 to 20 texts, only for a choice column. |
| `data-grid-row` | `key` and `label`. `cells`: one cell for each column. |
| `text-cell`, `number-cell`, `date-cell`, `choice-cell` | `value`: optional, with the type of the cell. `read_only`: optional. A cell with no value is empty. |

The element refuses a fill in these conditions, because the contract format cannot check them:

- The grid has no column, or two columns or two rows have the same key.
- A row does not have one cell for each column.
- A cell does not have the type of its column, for example a `text-cell` in a number column.
- A choice column has no choices, or two of its choices are the same. A different column has choices.
- The value of a choice cell is not one of the choices of its column.

Each header, each value and each marker shows as text. A fill has no tool, no formula and no style.

## Bound source

Instead of `rows`, a fill can give `source`: the name of a source that the page bound with `bindSource`, the shown columns and a start view. A fill gives exactly one of the two fields. Such a grid is read-only, and the page binds no action to it. The source has a key column, and the key cell of each row is the row key and the row label. The key of each grid column is the source column at the same place, and its type agrees: `text`, `number`, `date`, and `choice` for an `enum` column with the same values. The bar above the grid has a sort select, a select for each `enum` column, and the Previous page and Next page buttons. The grid shows 25 rows on each page if the fill gives no page. [docs/guides/adaptive.md](../../docs/guides/adaptive.md#bind-a-data-source) gives the rules.

## Follow-up

A fill can give `follow_up`, a follow-up that the page bound with `bindFollowUp`. Each row then has a button in a last column, with the label of the binding. Enter or Space on its cell, or a click, sends the follow-up of that row. A script call sends nothing. The values of a row are its cells by the column keys, or with a source, the shown columns and the key column. The button reads the values at the press: the value of the fill, or the value of an edit that a receipt accepted. A row with no value for a slot has a disabled button until a receipt accepts a value. The message gives each row value as a value part of `parts`, apart from the text of the template, and the thread marks it as a value from the row. [docs/guides/adaptive.md](../../docs/guides/adaptive.md#attach-a-follow-up-to-a-row-or-a-card) gives the rules.

## Keyboard

The grid follows the ARIA grid pattern. The table has the role `grid`. Each column header and each row header is a header cell, so a screen reader reads the two headers of a cell. One cell has the Tab stop.

| Key | Result |
|---|---|
| Tab, Shift+Tab | Move the focus into and out of the grid. The grid has one cell in the Tab order. The buttons below the grid have their own Tab stops. |
| Arrow keys | Move the focus one cell. The focus stops at the edge of the grid. |
| Home, End | Move to the first or the last cell of the row. With Control, move to the first or the last cell of the grid. |
| Enter | Opens the editor of the cell with its value. In the editor, Enter saves. |
| Enter, Space | On Retry or Cancel, do the selected action. |
| A typed character | Opens the editor with that character in place of the value. |
| Escape | In the editor, cancels. The cell shows its value from before the edit. |
| ArrowDown, ArrowUp | In the editor of a choice cell, give the next or the previous choice. |

With a pointer, the first click moves the focus to a cell. A click on the cell that has the focus opens its editor. If the focus leaves the editor, the grid saves a valid value and does not save a value that is not valid. The edit type group of a typed column is a part of the editor.

The editor is a text input for each cell type. Its name is the row label and the column label, for example `Rent, January`. A choice editor tells the choices in the status text.

## Values and reasons

The grid refuses a typed value of the wrong type. The editor stays open, and the status text below the grid gives the reason:

| Column type | A valid value | Reason |
|---|---|---|
| `text` | 500 code points maximum | `Give a text of 500 characters at most.` |
| `number` | A number, for example `12` or `12.5` | `Give a number, for example 12 or 12.5.` |
| `date` | A date that exists, as `YYYY-MM-DD` | `Give a date that exists, as YYYY-MM-DD, for example 2026-12-01.` |
| `choice` | One of the choices of the column | `Give one of these choices: Fixed, Variable.` |

An empty text makes the cell empty. The request then has the value `''`.

A choice is exact text. If a choice has a space at its start or its end, the request has that exact choice. The grid also accepts a typed text that differs from one choice only by the spaces at its start and its end.

A cell is read-only if its column or the cell has `read_only`, if the binding does not have its row key and its column key, or if the grid has no binding. A read-only cell has `aria-readonly`. Enter on it opens no editor, and the status text is `This cell is read-only.`

## Action and receipt

The application binds the action with the `action` property. The binding has these keys:

| Key | Content |
|---|---|
| `tool` | The tool name. |
| `arguments` | Optional. The fixed arguments. A bound argument cannot have the name `row`, `column` or `value`. |
| `title` | The title of the grid, 1 to 120 code points. It names the target of the fixed arguments. |
| `rows` | Maps the key of each row that a person can edit to its label. 200 rows maximum. |
| `columns` | Maps the key of each column that a person can edit to `{ label, type }`. A choice column also has `choices`. 30 columns maximum. |
| `revisions` | Optional. Maps a row key of `rows` to a map from a column key of `columns` to the revision token of that cell, for example `{ rent: { jan: 'r-7' } }`. A cell can have no token. Give a token only for a value that the page gave or compared ([rule 1](../../catalog/README.md#revision-tokens)). |
| `sources` | Optional. Maps a row key of `rows` to a map from a column key of `columns` to the source kind of that value, for example `{ rent: { jan: 'scanner' } }`. The cell shows the label of the kind below its value. See [Source kinds](../../catalog/README.md#source-kinds). |
| `typed` | Optional. A list of column keys of `columns`, each one time. An edit in such a column needs an edit type. See [Typed edits](#typed-edits). |
| `editor` | The person who edits, as `{ type: 'human', id }`. It is necessary if `typed` has a key. |

The grid has no action label and no confirm step, so it refuses a binding with a different key.

A request sends the fixed arguments, a row key and a column key, and the person reads only the title and the labels. Thus the application gives the title of the grid, and the label and the type of each key that a request can send:

- The title shows above the grid. The grid refuses a fill with a `label` that is not the title of the binding. Thus a fill cannot show the name of a different budget on a grid that sends the changes to `B-2027`.
- A person can edit a cell only if the binding has its row key and its column key. Each other row and column is read-only.
- The grid refuses a fill that gives a bound row a different label, or a bound column a different label, type or list of choices. Thus a fill cannot show `Food` on the row that sends the key `rent`.
- A fill can make a bound cell read-only. A fill cannot make a cell editable.

Each saved change is one action. The grid sends a `mu-action` event with the request:

```json
{ "id": "…", "key": "…", "tool": "budget.set_amount", "arguments": { "row": "rent", "column": "jan", "value": 1250, "budget_id": "B-2027" } }
```

- If the page gave a revision token for the cell, the request has the map `base_revisions` with one entry: the column key and the token, for example `"base_revisions": { "jan": "r-7" }`. It is the token that the cell had when the person opened the editor. [Revision tokens](../../catalog/README.md#revision-tokens) gives the rules.
- A save of the value that the cell shows sends no action unless the last action of that cell was canceled or rejected.
- The changed cell shows the marker `Pending` until a receipt or a cancel. The state of the grid is `pending`.
- One request is pending at a time. A change that a person saves during that time shows `Changed`. The next change goes out after a receipt or a cancel.
- The application calls `grid.receipt({ id, ok, message, reference })`. With `ok` set to `true`, the marker goes away and the cell keeps the new value. The status below the grid shows `Done` with the row and column. With `ok` set to `false`, the cell shows `Not done` and the state of the grid is `error`. The status shows an optional message, and the optional reference has a copy control.
- If the receipt is missing or invalid, the cell stays pending. The receipt must have the key of the pending action, the id of one of its tries, or both. If it has both, both must match. The value of `ok` must be `true` or `false`. The optional `message` and `reference` must be text of 200 and 80 characters maximum.
- A save of the value from before the change removes the marker and sends no action. While a request of the same cell is pending, such a change waits for its result, because a receipt can confirm a different value. The last saved value is the value that stays.
- A new binding removes each change of the old binding. An open editor with the focus keeps its text and the token from its start.
- A refused fill pauses saved changes and prevents retries. The grid can still accept a receipt for a request in progress. When a valid fill returns, the grid sends the saved changes that still agree with the fill and the binding.

### Typed edits

A column in `typed` is a typed column. Each edit in it records its type, as [an edit of a form](../../catalog/README.md#typed-edits) does:

```js
grid.action = { tool: 'stock.set_count', title: 'Toy shop stock', rows: { b2: 'Shelf B2' },
  columns: { count: { label: 'Count', type: 'number' } }, typed: ['count'], editor: { type: 'human', id: 'staff-1' } };
```

These are the rules:

1. **Only the binding makes a column typed.** A fill with the key `typed` in a column or in a cell is refused.
2. **The choice.** When the value in the editor of a typed column is valid and differs from the old value, a radio group with the name `Edit type` shows below the input. It has the types `judgment`, `correction` and `override`. If the person gives the old value back, the group closes and has no type.
3. **The keys.** Tab moves between the input and the group. In the group, the arrow keys and Space select a type, Enter saves, and Escape cancels the full edit.
4. **A save with no type.** Enter with no type keeps the editor open. The status is `Choose an edit type.`, and the focus goes to the group. If the focus leaves the editor with no type, the cell keeps the value as `Changed` and shows `Choose an edit type.` No request has this change. Open the editor again to select the type, or give the old value back.
5. **A save with no change.** A save of the old value needs no type and sends nothing.
6. **The request.** A request of a grid with typed columns has the list `edits`. For a typed column, the list has one edit. For a different column, the list is empty.

The edit has the keys of the [typed edits](../../catalog/README.md#typed-edits), and the key `row`:

```json
{ "arguments": { "row": "b2", "column": "count", "value": 12 },
  "edits": [{ "field": "count", "row": "b2", "type": "correction", "old_value": 14, "new_value": 12,
    "actor": { "type": "human", "id": "staff-1" }, "time": "2026-12-01T09:30:00.000Z" }] }
```

- `field` is the column key and `row` is the row key of the cell. `old_value` and `new_value` are raw values, and an empty cell has the value `''`.
- `old_value` is the value that the cell had when the person started the edit. If that value came from a request that the service then refused, it is the value before that request.
- After an update, `Keep my choice` keeps the type, and the new base value becomes `old_value`.
- If the page gave a revision token for the cell, the edit has it in `base_revision`, and the request has no `base_revisions`.
- If the old value is a [bound value](../../docs/contracts/tree.md#a-bound-value-in-a-form-or-a-grid), the edit has the name of the binding in `binding`.
- A retry sends the same edit. After a cancel or a refusal, the editor opens with the type of the last edit.

### Pending actions

`grid.hold({ key, wait, tries, message })` sets the detail of a pending action. The key must match. The grid gives the detail in `data-wait` and shows its reason below the grid. Connect the grid with `queueActions` to let the offline queue give that detail and handle retry and cancel events. [The action elements](../../docs/contracts/offline-queue.md#the-action-elements) gives the rules for these methods and events.

| Wait | Status | Buttons |
|---|---|---|
| `sent` | `Pending` | None |
| `queued` | `Pending` with the reason from the queue. | `Cancel` |
| `stalled` | `Pending: No receipt came back.` | `Retry` and `Cancel` |
| `unresolved` | `Pending`, with the reason of the send function | `Retry` |

The default wait for a receipt is 30000 milliseconds. Set `grid.patience` before a try to change it. A failed call or an invalid result from `onAction` also makes the grid show the exits. A valid receipt can still come back while they show.

Retry sends another `mu-action` event. The arguments and the idempotency key stay the same. The new try has a new id. Send the key to the service so the service can do the action one time across all tries.

Cancel sends a cancelable `mu-action-cancel` event with `detail.key`. If a listener prevents the event, the grid waits for the owner of the request to call `grid.cancel(key)`. Otherwise the grid cancels it. If the sent edit is the last edit of the cell, it stays `Changed`. Save it again to send it with a new key. A newer edit of the same cell stays ready to send. When it goes out, it has a new key and shows `Pending`. After a cancel, the grid ignores receipts of the canceled action.

## New values

The page can mark an editable cell with `grid.mark({ row, column }, state, newValue)`. See [field state](field-state.md) for the closed state codes, the independent `base-changed` mark and the validation rules.

The application sends each new value in a new fill, for example a new total after a change. The grid shows the new data and keeps the focus on the same cell. An open editor keeps its text and its revision token. A cell with a change that has no receipt keeps its value and its marker. The data of the application replaces a value that a receipt confirmed.

A new fill can make a cell read-only while its request is pending. The cell keeps its value and `Pending` until the receipt comes back. If the receipt has `ok` set to `false`, the cell shows `Not done` until the application sends new data, because a person cannot edit the cell. A change with no request does not stay on a cell that is now read-only, and no request has it.

### Updates

`grid.update(values, sequence)` gives new values to cells of the shown fill. It returns a list of errors. The rules of [the update of a form](../../catalog/README.md#updates-of-a-mounted-form) apply, with these differences:

- The map `values` goes from the row key to a map from the column key to `{ value, revision }`, for example `{ rent: { jan: { value: 920, revision: 'r-8' } } }`. A value has the type of its column, and an empty text makes the cell empty. A read-only cell can get a value and no `revision`. A grid with a bound source takes no update.
- A grid sends each saved change at once. A change that waits for its turn and gets a different new value does not go out before the choice of the person. `Keep my choice` then sends the change with the new token.
- The choices show below the table, one group for each cell, because a cell holds one Tab stop. After a choice, the focus goes to the cell.
- The updated values stay after the same fill again. New fill data or a new binding removes them, with their tokens and each held update. Thus after an update, do not change the binding only to give a token.

In a thread, the application gives the binding with `bind` and the receipt with `perform`. While a request is pending, the thread keeps the grid. After the receipt, the same element shows the new snapshot.

## Size

A grid of 50 rows and 12 columns has 600 cells. The grid scrolls inside its own area, which has a maximum height of 30rem. The column headers stay at the top of the area and the row headers stay at its start. After a key moves the focus, the grid scrolls so that a fixed header does not cover the focused cell.

## States

| State | Result |
|---|---|
| `default` | A person can edit each cell that is not read-only. |
| `empty` | The grid has no rows. It shows the column headers and `No rows. Change the request, or try again later.` |
| `loading` | A grid with a bound source waits for its rows. |
| `disabled` | The grid has no binding. Each cell is read-only, and the keys still move the focus. |
| `pending` | A request waits for its receipt. Its cell shows `Pending`. |
| `error` | The last receipt of a cell has `ok` set to `false`. The cell shows `Not done`. |
| `refused` | A status notice gives the reason as text. The element keeps no fill. Saved edits wait for a valid fill. |

[examples/tables/budget.html](../../examples/tables/budget.html) shows a synthetic budget with 6 rows, 4 month columns and a total row that the page computes. [tests/browser/data-grid.js](../../tests/browser/data-grid.js) checks each state, each key and each refusal in the four media modes.
