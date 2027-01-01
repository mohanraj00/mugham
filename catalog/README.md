# Component catalog

Release: v1.3.0

Each JSON file in this folder is the contract of one component. Each file has the short form: it states only the values that are not a default of [schema/defaults.json](schema/defaults.json). [schema/README.md](schema/README.md) gives the format, the defaults and the full form.

Each element that refuses a fill shows a short reason and the next step. Open `Technical details` to read or copy the component name and the validation errors. [Interaction details](../src/components/interaction.md#empty-and-refused-states) gives the display rules.

| Contract | Element | Kind | Content |
|---|---|---|---|
| `text.json` | `mu-text` | primitive | A run of text. |
| `button.json` | `mu-button` | primitive | A button that sends a `mu-press` event. |
| `field.json` | `mu-field` | primitive | A labeled text input that sends a `mu-edit` event. A typed field also asks for the edit type. |
| `long-text-field.json` | `mu-long-text-field` | primitive | A labeled text area for text of more than one line. |
| `number-field.json` | `mu-number-field` | primitive | A labeled input for a number, with an optional range. |
| `date-field.json` | `mu-date-field` | primitive | A labeled input for a date as `YYYY-MM-DD`, with an optional range. |
| `date-range-field.json` | `mu-date-range-field` | primitive | Two native date inputs for an ordered pair of dates. |
| `time-field.json` | `mu-time-field` | primitive | A native time input with optional limits and a step in minutes. |
| `date-time-field.json` | `mu-date-time-field` | primitive | A native input for a local date and time, with a fixed time zone label. |
| `choice-field.json` | `mu-choice-field` | primitive | A labeled radio group with 1 to 20 choices. |
| `toggle-field.json` | `mu-toggle-field` | primitive | A labeled checkbox or switch for a yes or no value. |
| `range-field.json` | `mu-range-field` | primitive | One or two sliders with a number box for each handle. |
| `select-field.json` | `mu-select-field` | primitive | A combobox for one choice, with search for long lists. |
| `multi-choice-field.json` | `mu-multi-choice-field` | primitive | Checkboxes or a searchable tag picker for multiple choices. |
| `stack.json` | `mu-stack` | primitive | A labeled group in one column or one row. |
| `grid.json` | `mu-grid` | primitive | A labeled group in columns. |
| `fact.json` | in `mu-card` | component | A label and a value. |
| `card.json` | `mu-card` | component | A title, a summary, a date and up to six facts, with optional collapse. See [Card rules](../src/components/card.md). |
| `action-button.json` | `mu-action-button` | component | A button for one action. |
| `approval-queue.json` | `mu-approval-queue` | component | Agent proposals with state labels and actions to approve or reject each item. |
| `step-list.json` | `mu-step-list` | component | The next steps in the order of the fill. The page declares the title, the state, the reason, the actor, the due date and the action of each step. A fill names only declared steps. |
| `disclosure-card.json` | `mu-disclosure-card` | component | One request of the application before it goes, with its purpose, its destination, its route and the exact data. Only page code fills it. The person agrees or declines. |
| `menu.json` | `mu-menu` | component | A button and a list of named choices. |
| `tooltip.json` | `mu-tooltip` | primitive | Text that describes a control on hover or focus. |
| `toast.json` | `mu-toast` | component | A live status message with an optional close button. |
| `tabs.json` | `mu-tabs` | component | A named tab list with one visible panel. |
| `accordion.json` | `mu-accordion` | component | A named group with sections that open and close independently. |
| `app-shell.json` | `mu-app-shell` | component | A top bar, a main area and a side bar that opens in a drawer on a phone. |
| `breadcrumbs.json` | `mu-breadcrumbs` | component | An ordered list of links and the current page. |
| `pagination.json` | `mu-pagination` | component | Page numbers and controls that request the previous or next page. |
| `editable-form.json` | `mu-editable-form` | component | Up to 20 fields, submitted as one action. |
| `form-line.json` | in `mu-form-card` | component | One field of a form card, with an optional line number and a read-only flag. |
| `form-section.json` | in `mu-form-card` | component | A titled group of up to 40 form lines. |
| `form-card.json` | `mu-form-card` | component | Up to 10 sections of form lines. A person reads the values and edits one field in place. The changes go as one action. |
| `card-grid.json` | `mu-card-grid` | component | A labeled list of cards, with optional Expand all and Collapse all controls. |
| `citation.json` | `mu-citation` | component | A source name, a locator as text, an optional quote and an open button. |
| `comparison.json` | `mu-comparison` | component | Two to four named choices in a table, with the difference of each value from the base choice and an optional mark of the choice of the page. |
| `comparison-row.json` | in `mu-comparison` | component | A row of a comparison: a label and one cell for each choice. |
| `comparison-cell.json` | in `mu-comparison` | component | The value of one choice, or the text of a value that is not known, with an optional difference. |
| `diff-change.json` | in `mu-diff` | component | One change: a label, the kind of the change, and the value before and after. |
| `diff-part.json` | in `mu-diff` | component | A titled part of a diff with up to 200 changes. A person opens and closes it. |
| `diff.json` | `mu-diff` | component | The difference between two versions of a text or a list of fields, in up to 20 parts. |
| `excerpt.json` | `mu-excerpt` | component | A passage as text with a marked span, the source name, the locator as text and an open button. |
| `source-status.json` | `mu-source-status` | component | The state of an offline data source as text, with the time of the last confirmed read and the reason. |
| `service-status.json` | `mu-service-status` | component | A strip with the state of each service from the application. |
| `action-queue.json` | `mu-action-queue` | component | The actions of the offline queue, each with its state as text and its exits. The application fills it from its queue. [Offline queue](../docs/contracts/offline-queue.md) gives the rules. |
| `queued-action.json` | in `mu-action-queue` | component | One action of the offline queue: a key, a label, the state and an optional message. |
| `table.json` | `mu-table` | component | Text headers and rows, keyboard sorting and optional row status text. See [Table](../docs/table.md). |
| `table-row.json` | in `mu-table` | component | Text cells and optional status text. |
| `status.json` | `mu-status` | component | One state with short text, a fixed label and a border style. |
| `image.json` | `mu-image` | component | An image from a page-permitted origin, with a text alternative, a caption and a full-size dialog. [Image rules](../src/components/image.md) gives the page policy and the states. |
| `rich-text.json` | `mu-rich-text` | component | Rich text as a tree of typed nodes. Page code can set approval marks on top-level blocks. [Rich text rules](../src/components/rich-text.md) gives the node rules. |
| `rich-paragraph.json` | in `mu-rich-text` | component | A paragraph with up to 50 inline nodes. Also the content of a list item or quote. |
| `rich-heading.json` | in `mu-rich-text` | component | A heading with a relative level from 1 to 3. |
| `rich-list.json` | in `mu-rich-text` | component | A list with bullets or numbers and up to 50 items. |
| `rich-code.json` | in `mu-rich-text` | component | A code block that shows its code as text. |
| `rich-quote.json` | in `mu-rich-text` | component | A quote with up to 20 paragraphs. |
| `rich-span.json` | in `mu-rich-text` | component | An inline text node with one optional mark: emphasis, strong or code. |
| `rich-link.json` | in `mu-rich-text` | component | An inline link node. A button shows the link text, and the target shows on hover and on focus. |
| `data-grid.json` | `mu-data-grid` | component | An editable grid with column headers, row headers and typed cells. Each saved change is one action. [Data grid rules](../src/components/data-grid.md) gives the keys, the markers and the binding. |
| `data-grid-column.json` | in `mu-data-grid` | component | A column: a key, a label, the cell type, a read-only flag and the choices of a choice column. |
| `data-grid-row.json` | in `mu-data-grid` | component | A row: a key, a label and one cell for each column. |
| `text-cell.json`, `number-cell.json`, `date-cell.json`, `choice-cell.json` | in `mu-data-grid` | component | A cell with an optional value of its type and a read-only flag. |
| `upload.json` | `mu-upload` | component | An upload control. Page code binds the tool, the accepted types, the size limit and the file count. Each file shows `Done` only after its receipt. [Upload rules](../src/components/upload.md) gives the checks and the binding. |
| `chart.json` | `mu-chart` | component | SVG bar, line and stacked bar charts with a table view. See [Chart](../docs/chart.md). |
| `chart-series.json` | in `mu-chart` | component | A text label and up to 50 numeric values. Requires the authorship slot when used as an outer fill. |

The contracts with `ai_content` set to `true` are `card`, `card-grid`, `chart`, `chart-series`, `citation`, `diff`, `editable-form`, `excerpt`, `fact`, `form-card`, `image`, `status`, `table`, `table-row`, `rich-text` and its seven node contracts, `data-grid` with its column, row and cell contracts, and `upload`. Each of them requires the authorship slot. `card`, `card-grid` and `citation` also accept the citation slot. `excerpt` requires the citation slot, because the slot gives the locator of the passage.

The span of an excerpt starts at `span_start` and stops before `span_end`. Both count code points of the passage, the same as each text limit of the kit. The element refuses a span that is empty or that goes past the end of the passage. [schema/README.md](schema/README.md#slots) gives the slots.

A diff compares two versions as a list of changes. Each change has a `label`, for example a field name or `Line 3`, and a `change` kind. The element checks the values of each kind:

| Kind | Shows as | `before` | `after` |
|---|---|---|---|
| `added` | `Added` | Not given. | Necessary. |
| `removed` | `Removed` | Necessary. | Not given. |
| `changed` | `Changed` | Necessary. | Necessary, and different from `before`. |
| `unchanged` | `Unchanged` | Necessary. | Necessary, and the same as `before`. |

The kind shows as text, so it does not depend on color. A removed value has a line through it, and an added value has an underline. `before_label` and `after_label` name the two versions, for example `Version 3`. They are `Before` and `After` if the fill does not give them. An empty value shows `No value`. Each part is a `details` element. Enter or Space on its summary opens and closes it, and the summary shows the counts of each kind. If the diff has 20 changes or fewer, each part with a difference starts open. Else each part starts closed. A diff with no change shows the `empty` state and `No changes.`

An application can register its own contract and element. [Application contracts](#application-contracts) gives the call and its limits.

The thread `mu-thread` has no contract in this folder, because a model does not fill it. A model sends events, and the catalog validates each component part of an event. [src/thread/README.md](../src/thread/README.md) is the contract of the thread.

## Application contracts

An application can add a domain component without a change to this folder. It registers a contract and an element class with one call:

```js
import { MuElement, define, register } from './src/components/index.js';
import { el } from './src/render/dom.js';
import SEED_TRAY from './seed-tray.json' with { type: 'json' };

class SeedTray extends MuElement {
  static component = 'seed-tray';
  render(data) {
    return [el('article', { 'aria-label': data.label }, el('p', {}, data.label))];
  }
}

define();
register(SEED_TRAY, SeedTray); // Gives 'mu-app-seed-tray'.
```

`register(contract, element, elements = customElements)` does these steps:

1. It makes a copy of the contract. A later change to the object of the application has no effect.
2. It gets the full form of the copy with `resolveContract` in `src/render/resolve.js`. A contract can have the short form or the full form. Then it checks the full form with `contractErrors` in `src/render/validate.js`. That validator uses `schema/contract.schema.json` and the rules of `tools/catalog.py`. `conformance/v1/catalog/contracts.json` shows that the two give the same errors.
3. It defines the element as `mu-app-<name>`, and it keeps the frozen copy in the registry of `src/render/registry.js`.

The call fails with a `TypeError` and changes nothing in these conditions:

| Condition | Error |
|---|---|
| The contract is missing. | `register: a contract is necessary` |
| The contract is not JSON data. | `register: the contract must be JSON data` |
| The name is a catalog name. | `register: card is the name of a catalog contract` |
| The name is already registered. | `register: seed-tray is already registered` |
| The contract is not valid. | `register: the contract seed-tray is not valid: ` and each error of the validator |
| The element does not extend `MuElement`, replaces `fill` or `actor`, or has a different `static component`. | `register: the element of seed-tray ...` |
| The element name is already defined. | `register: the element name mu-app-seed-tray is already defined` |

After the call, the element, the envelope reader and the thread validate each fill against the catalog and the registered contracts. These rules stay true:

- The frozen `CATALOG` does not change. `CONTRACTS` in `src/render/registry.js` gives the catalog contracts and the registered contracts. A script cannot write it.
- An undeclared component stays refused. A registered component gets only a fill that its contract accepts.
- A component field of a registered contract can name a catalog contract or a contract that is already registered. A catalog contract never names a registered contract.
- If `ai_content` is `true`, the contract must declare a required authorship slot. The thread binds the actor of the envelope to the element, the same as for a catalog component. `provenance(slots)` from `src/components/index.js` shows the slots as text.

These are the limits of the call:

- A registration stays until the page closes. The kit has no call that removes a contract. Register each contract before the first fill of that component. A fill that the reader refused before the registration stays refused.
- The registry is global to the page. Each thread and each element of the page reads the same registry.
- The thread binds no action to a registered component. Only `action-button`, `editable-form` and `form-card` send an action.
- Each element gets `fill` and `actor` as own accessors that cannot change. A class field with the name `fill` or `actor` makes the constructor of the element throw a `TypeError`, so it cannot replace the validation.
- If a script sets `actor` before the upgrade of an element, the constructor gives it to the setter. If a script sets `fill` before the upgrade, the element gives it to the setter in a microtask after its constructor. A newer fill replaces the early fill.
- The contract is in the registry before the definition of the element. Thus an element of the page that the definition upgrades reads the new contract. If the definition fails, the registry removes the contract.
- The element must make its nodes only with `el` and `text` from `src/render/dom.js`. Then a markup string in a text field shows as text. The kit cannot check the code of the element, so the application owns this rule.
- `tools/catalog.py` checks only the contracts in this folder. The application keeps its own contract files and its own tests.

[examples/cards/register.html](../examples/cards/register.html) registers the synthetic `seed-tray` contract and its element.

## Card collapse

`card` accepts optional boolean keys `collapsible` and `collapsed`. Only `collapsible: true` adds a header toggle. `collapsed: true` sets the start state. Without `collapsible`, the card works as before. `status` is optional text of up to 120 characters. `collapsed_summary` is optional text of up to 200 characters.

A collapsed card shows the title, the status and the short summary. It hides the body and the actions. A card with a pending action, an action that waits for a receipt or an open confirm step stays expanded. A new pending action expands a collapsed card. The card sends `mu-collapse` with `{ collapsed }` on each state change. The event bubbles and crosses the shadow root. The kit saves no collapse state outside the element. A new fill uses its start state again.

`card-grid` accepts `collapse_controls: true` to show `Expand all` and `Collapse all`. Each button changes only cards with `collapsible: true`. The pending rule applies to each card. [Card rules](../src/components/card.md) gives the properties, focus rules and slots.

## Dialog and drawer

Put the body of a `mu-dialog` or `mu-drawer` in its default slot. The fill supplies the title and the close button label. Give each field text that a person can read.

Call `open()` on a connected element with a valid fill. The browser moves focus into the modal and keeps the page behind it inert. Call `close()`, press Escape or use the close button to close it. The browser returns focus to the control that had focus before the modal opened, if that control is still available. Replacing the fill closes the modal.

Both elements send `mu-dialog-open` after they open and `mu-dialog-close` when the native dialog sends its close event. The drawer opens at the inline end. It opens at the bottom on a narrow screen.

Put a [confirm step](#the-confirm-step) in the body with `mu-action-button`. The action button owns the confirm step and the receipt. See the [seed tray example](../examples/cards/dialogs.html).

## Menu, tooltip and toast

Fill `mu-menu` with the button `label` and an `items` list. Give each item a visible `label` and a unique `name` in lower case with underscores, for example `export_csv`. Enter, Space and Down Arrow open the menu at its first item. Up Arrow opens it at its last item. The arrow keys, Home and End move focus between items. Tab leaves the menu. Escape or a choice closes the menu and returns focus to its button.

The menu sends `mu-menu-select` with `{ name }` when a person chooses an item. Page code uses the name to decide what to do. Use `mu-action-button` for a request with a confirm step or a receipt.

Put one named, focusable control in the default slot of `mu-tooltip`. The fill gives the description in `text`. The element adds the description to the control with `aria-describedby`. The tooltip shows while the control has focus or the pointer is over the control or its tooltip. Escape hides the tooltip and leaves focus where it is.

Call `show()` on a connected `mu-toast` with a valid fill. For an action result, wait for its receipt before you call `show()`. The toast announces the `message` as a status. Set `kind` to `error` to announce an alert. Keep the error or refusal in the page too. A toast without a `close_label` closes after eight seconds. A toast with a `close_label` stays open until the person uses its close button or page code replaces the fill. Focus stays where it is when the toast opens.

Each element sends its `mu-<component>-open` and `mu-<component>-close` events when the browser reports a change in the popover state. The events bubble and cross shadow roots. See the [seed tray notes example](../examples/cards/popovers.html).

## Tabs and accordion

Give a `mu-tabs` fill a label for the tab list and a `tabs` list. Give a `mu-accordion` fill a label for the group and a `sections` list. Each item has a visible `label` and a unique `name` in lower case with underscores, for example `digest_schedule`. Put each panel's content in child elements with a `slot` attribute equal to its item name. The page can put kit elements and its own elements in these slots.

The first tab starts selected unless the `selected` attribute names a different tab. To change the selection, set that attribute or call `select(name)`. An unknown name keeps the current tab. Removing the attribute selects the first tab. Read the current name with the `selected` property. Focus on a tab selects it. Left and Right move and wrap between tabs, with the direction reversed in right to left text. Home and End select the first and last tab. Tab moves to the first control in the selected panel or to the panel itself if it has no focusable content. Each change sends `mu-tabs-change` with `{ name }`.

Each accordion section starts closed. Enter and Space on its button open or close it. More than one section can be open. Before giving the element a fill, set its `heading-level` attribute from 2 to 6 to match the headings of the page. Its default is 2. Call `setExpanded(name, expanded)` to open or close a section from page code. If focus is inside a section that closes, focus returns to its button. Each toggle sends `mu-accordion-toggle` with `{ name, expanded }`.

Both methods return `true` when the state changes. Both events bubble and cross shadow roots. See the [settings example](../examples/cards/settings.html).

## Actions

This section is the one description of the action model. A contract declares no tool, and a fill names no action. The application binds the tool and the fixed arguments in code:

```js
button.action = { tool: 'library.renew', label: 'Renew', arguments: { loan_id: 'L-0001' } };
```

### The binding

A binding has these keys. Only `tool` is necessary.

| Key | Content |
|---|---|
| `tool` | The tool name, for example `library.renew`. |
| `arguments` | The fixed arguments. Each value is text, a finite number, `true` or `false`, or a list of up to 500 texts. Each text in a list has at most 160 characters. |
| `label` | The label of the action, 1 to 80 characters. |
| `description` | The description of an action button, 1 to 200 characters. |
| `icon` | The icon of an action button. Use `check`, `cross`, `edit`, `delete`, `send` or `retry`. |
| `display` | The display of an action button. Use `text`, `icon` or `both`. |
| `title` | The title of an editable form, 1 to 120 characters. |
| `editable` | The names that an editable form or a form card can send, each with its label of 1 to 200 characters. Up to 400 names, because a form card has up to 10 sections of 40 fields. |
| `time_zones` | Optional. Maps names from `editable` to IANA time zone names, with one entry that matches the `time_zone` of each `date-time-field` in the fill. |
| `typed` | Optional. The editable names that need an edit type. See "Typed edits". |
| `quantities` | Optional. Maps each name of a `quantity-field` in `editable` to its kind: `{ kind, currency, unit, decimals, minimum, maximum }`. See "Typed values". |
| `unknown` | Optional. Maps names from `editable` to the text of the answer "I do not know", 1 to 80 characters. See "Typed values". |
| `groups` | Optional. Maps each name of a `field-group` in `editable` to its item label, its limits, the fields of an item and the IDs of the saved items. See "Repeated groups". |
| `saved` | Optional. `true` if the API saved the value of the fill. Only a form with `question` shows it. See "One question". |
| `editor` | The person who edits a typed form: `{ type: 'human', id }`. `id` has 1 to 128 characters. It is necessary if `typed` has a name. |
| `revisions` | Optional. Maps names from `editable` to the revision token of their value, a text of 1 to 128 characters. See "Revision tokens". |
| `sources` | Optional. Maps field names to the source kind of their value, for example `{ stock: 'scanner' }`. See "Source kinds". |
| `confirm` | Optional. The confirm step: `{ message, label }`. `message` has 1 to 200 characters. `label` has 1 to 40 characters. |

The binding of a `data-grid` has `tool`, `arguments`, `title`, `rows`, `columns`, `revisions`, `sources`, `typed` and `editor`. The application gives the title of the grid, and the key, the label and the type of each row and column that a person can edit. [Data grid rules](../src/components/data-grid.md#action-and-receipt) gives the keys.

The binding of an `upload` has `tool`, `arguments`, `label`, `accept`, `max_size` and `max_files`. The application gives the label, the accepted types, the size limit and the file count. A fill cannot set the limits, and a fill with a different label is refused. The control sends a `mu-upload` event for each file, and the application sends the file. [Upload rules](../src/components/upload.md#binding) gives the keys.

The application gives the label of the action. The element refuses a fill with a different label: the `label` of an action button or the `submit_label` of an editable form. A binding with no label accepts no fill. Thus a fill cannot show "View details" on a button that sends a different action. The application also gives the `description` of an action button. The button refuses a fill with a different description, because a description can name the target of the bound arguments. A binding with no description accepts no fill with a description.

The application also gives the `icon` and `display` of a bound action button. If the binding gives one of these keys, the fill must give the same value. If the binding omits one of these keys, omit that key in the fill. To use the default text display, omit `display` in the binding and the fill, or set both to `text`. The button checks these values when it receives a fill or a binding.

The fill keeps these values, and the element compares them with the binding. The fill stays necessary for these reasons:

- The accessible name of each component comes from a required field of its contract. Thus a fill with no label is not valid.
- A validator that has no binding, for example `tools/catalog.py`, can check a fill.
- If a model or a service gives a different meaning, the element shows a refusal, and the person sees the error.

### The request and the receipt

A fill gives only data, so a model cannot select a tool. On a press, the element sends a `mu-action` event with an id, a key, the tool and the arguments, and shows `Pending`. The key stays the same for each try of the action, and each try has a new id. Use the key as the idempotency key of the API. The application sends the request to its API. Give the receipt to `element.receipt({ id, ok, message, reference })` outside the thread stream. A receipt must give the id of one of the pending tries, the key of the pending action, or both. If it gives both, both must match. A valid receipt with `ok: true` can show `Done`. A valid receipt with `ok: false` shows `Not done` and the reason. If a local check prevents the send, the status gives the local reason.

A pending action has an exit. If no receipt comes back in 30 seconds, the element shows `Pending: No receipt came back.` with the buttons `Retry` and `Cancel`. It stays pending, and a later receipt is still valid. `Retry` sends a `mu-action` event with the same key and a new id. `Cancel` sends a `mu-action-cancel` event that a listener can prevent. The element never shows `Done` without a receipt. [Offline queue](../docs/contracts/offline-queue.md) gives these rules and the queue that keeps an action while the device is offline.

| Key | Content |
|---|---|
| `id` | The id of one try of the pending action. |
| `key` | The key of the pending action. |
| `ok` | `true` if the API did the action, or `false` if the API rejected it. |
| `message` | Optional. A text of 200 characters maximum. |
| `reference` | Optional. A reference from the API, for example a record id. A text of 80 characters maximum. |
| `fields` | Optional on a receipt with `ok: false`. A list of 1 to 20 entries with `field`, `code` and `message`. A form field is its sent name. A grid field is its sent `{ row, column }` address. A code has 1 to 40 characters in contract name format and a message has 1 to 200 characters. The pending request must have sent each address one time. |

The element shows the message and the reference as text. A `Copy` button after the status copies the reference to the clipboard. An omitted message or reference is valid. If either field is present, it must be text within its limit. If the element refuses a receipt, the action stays pending. It refuses a field list on a positive receipt, a list with an unknown sent address, or a list that repeats an address. With a valid list, each listed field shows its own message and code, the other sent fields show no reason, and the focus goes to the first listed field in the order of the form. See [field refusals](../docs/contracts/field-refusals.md).

A script can read `element.action.state`, but it cannot write it. A receipt confirms only the values of its request. If a person edits a field while the request is pending, the form does not show `Done` after the receipt. It asks for a new save. An edit after `Done` also lets the form save again.

### The confirm step

If the binding has `confirm`, a press does not send the action. The element shows the confirm step and the state `confirm`. The confirm step is a group with the name `message`. It has two buttons: `Cancel` and a button with the name `label`. The focus goes to `Cancel`.

- If the person presses the confirm button, the element sends the action and shows `Pending`.
- If the person presses `Cancel` or Escape, the element sends no action. It closes the confirm step.

After each of the two, the focus goes back to the action control. An edit in a form while the confirm step shows closes the step, and the form sends no action.

### The editable form

The editable form adds the field values to the arguments. A binding cannot give one name as a bound argument and as an editable field, because the form would show one value and send a different value.

A model can fill an editable form, so a fill can select the title, the field names and the labels. Thus the application gives the title of the form, the names that the form can send, and the label of each name:

```js
form.action = { tool: 'library.update_loan', label: 'Save', title: 'Change a loan', arguments: { loan_id: 'L-0001' }, editable: { shelf: 'Shelf code', note: 'Note' } };
```

The form refuses a fill with a different `title`, because the title names the target of the bound arguments. A binding with no title accepts no form fill. The form also refuses a fill with no field that a person can edit, because only the application labels of the fields tell what the request does. The form also refuses a fill with a field name that `editable` does not give, or with a field label that is not the label in `editable`. The form does not send the value of a disabled field, because a person cannot edit it. A new fill lets the form save again, because a receipt from before the fill does not confirm the new values. This check occurs when the fill or the binding changes. A binding with no `editable` map accepts no field. If a second submit occurs while a request is pending, the form refuses it. The refused submit does not change the values of the pending request.

The form refuses a fill if a name in `time_zones` has no field with the same `time_zone` in the fill. The request sends the local date and time as text. The application keeps the time zone in the binding.

### Typed edits

Principle 4 of the constitution says that each form edit records its type. The edit types are these:

| Type | Meaning |
|---|---|
| `judgment` | The person chose a different value. The old value was not wrong. |
| `correction` | The old value was wrong. The new value corrects it. |
| `override` | The person replaced a value from a rule, a service or an agent with their own decision. |

A field with `typed: true` in its fill is a typed field. When a person changes the value of a typed field, the field shows a radio group with the name `Edit type`. The group has the three types. If the person changes the value back to the old value, the group closes, and the field has no edit.

The application gives the typed names and the person who edits, because the fill comes from a model:

```js
form.action = { tool: 'library.update_loan', label: 'Save', title: 'Change a loan', arguments: { loan_id: 'L-0001' },
  editable: { due_date: 'Due date', note: 'Note' }, typed: ['due_date'], editor: { type: 'human', id: 'person-ana' } };
```

The form refuses a fill in which the `typed` flag of a field does not agree with `typed` of the binding. A binding with no `typed` list accepts no typed field. Each name in `typed` must be a name in `editable`.

If a typed field changed and has no edit type, a submit sends no action. The field shows `Choose an edit type.` as text, and the focus goes to the group. The type is not a decision of the kit. The application or its service reads the type and decides.

If the binding has a `typed` list, the request has an `edits` list with one edit for each typed field that changed:

| Key | Content |
|---|---|
| `field` | The field name. In a data grid, the column key. |
| `row` | Only in an edit of a data grid. The row key of the cell. |
| `type` | `judgment`, `correction` or `override`. |
| `old_value` | The value of the fill, as the control shows it. For example, a text area changes a CRLF line break to LF. After a receipt with `ok: true`, it is the value of that request. If the person changed only the edit type while that request was pending, the next request sends the edit again with the new type and the same old value. |
| `new_value` | The value that the request sends in `arguments`. |
| `actor` | The `editor` of the binding: `{ type: 'human', id }`. |
| `time` | The time of the last change of the value or the type, as an ISO 8601 text in UTC, for example `2026-11-15T09:30:00.000Z`. |
| `base_revision` | Only if the page gave a revision token for the field. The token that the field had when the person started the edit. See "Revision tokens". |

The action path and the offline queue check the edits of a request with one function, `typedEditsError` of `src/offline/queue.js`. An edit has the keys `field`, `type`, `old_value`, `new_value`, `actor` and `time`. It has `base_revision` only with a token, `row` only for a cell, and `binding` only for a bound value. It has no other key. It names one argument of the request, one time. An edit with `row` is the only edit of its request. Its `field` and `row` are the arguments `column` and `row`, and its `new_value` is the argument `value`. The [data grid](../src/components/data-grid.md#typed-edits) gives the rules of its edits. The action path makes no request with an edit that breaks these rules. The queue refuses such a request, and it does not send a stored record with such an edit ([offline queue contract](../docs/contracts/offline-queue.md)).

If the old value is the value of a [bound value](#bind-points), the edit also has the key `binding` with the name of the binding, for example `"binding": "due_date"`. The name has the format `name` with 1 to 40 characters. After a saved edit, the value is a value of the person, so the next edit has no `binding`. An edit of a repeated group never has the key.

A field that did not change has no edit. A disabled field has no edit, because the form does not send its value. A change of the edit type after a request also makes the values new, so the receipt of that request does not show `Done`.

### Revision tokens

The page can give an opaque revision token with the value of each editable field. The request of an edit sends the token back, so the API knows which value the person saw:

```js
form.action = { tool: 'library.update_loan', label: 'Save', title: 'Change a loan', arguments: { loan_id: 'L-0001' },
  editable: { due_date: 'Due date', note: 'Note' }, typed: ['due_date'], editor: { type: 'human', id: 'person-ana' },
  revisions: { due_date: 'loan-L1-r4', note: 'note-L1-r2' } };
```

These are the rules:

1. **Only the page gives a token.** The token is in the binding key `revisions`. A model can make a fill, so a fill with a token is refused. A token is a text of 1 to 128 characters. Each name in `revisions` must be a name in `editable`. A name with no token is valid.
   The kit compares the names and not the values, so the page must make sure that each token belongs to the value that the fill shows. Give a token only if the page put the value in the fill, or if the page compared the value of the fill with the value of its API. If a model made the fill and the page did not compare the value, give no token for that name. The page can then give the value and its token together in [an update](#updates-of-a-mounted-form). With a wrong pair, the API can accept an edit of a person who never saw the current value.
2. **The kit does not read a token.** It does not compare, change or show a token, and it does not refuse an edit for an old token. The API compares the token with its current value and gives a receipt.
3. **The place of a token.** A typed edit has its token in the key `base_revision` of the edit. In a typed `field-group`, each edit of the group has the token of the group. For a changed field with no edit type, the request has the map `base_revisions` from the field name to the token. A data grid gives the key of the column as the name. The request has the map only if it has an entry.
4. **Only a changed field has a token.** An editable form also sends the values that the person did not change. The request has no token for them.
5. **One token for one edit.** The token of an edit is the token that the field had when the person started the edit. In an editable form, an edit starts at the first change of the value. In a form card and a data grid, it starts when the person opens the editor. A later binding with a new token does not change the token of a started edit, and a field with no token at the start sends no token.
6. **The end of an edit.** An edit ends if the person restores the value that the field had at the start of the edit or cancels the editor, after a new fill, and after a receipt with `ok: true` for the value. In a data grid, a new fill keeps the text of an open editor and each change with no good receipt. They keep their token too, because the person did not start them from the new value. After a refused receipt or a cancel of the request, the edit and its token stay. The next edit takes the newest token of the page. Thus, after a receipt, give the new token in a new binding or in [an update](#updates-of-a-mounted-form).

A retry keeps the token. The [offline queue](../docs/contracts/offline-queue.md) stores it with the action.

### Updates of a mounted form

The page can give new values to a mounted form, and each edit that the person started stays. A new fill removes the edits. Thus use this call for a value that changed on the server while a person reads or edits:

```js
const errors = form.update({ due_date: { value: '2027-03-08', revision: 'loan-L1-r5' } }, 12);
```

An `editable-form` and a `form-card` have `update(values, sequence)`. The map `values` goes from the field name to an object with the new `value`, the optional `revision` and the optional `source`. The value has the form that the request sends, and an empty text removes the value. A field that is not in the map does not change. The call does not change the title, the labels, the fields, the binding or the `fill` property. These are the rules:

1. **The order.** `sequence` is a safe integer of 1 or more, and the page increases it with each update. The element changes nothing for a sequence that is equal to or less than the sequence of its last accepted update. This is not an error. The sequence belongs to the element: a new fill or a new binding does not start it again, and a session change does.
2. **All or nothing.** The call returns a list of errors, which is empty for an accepted or a late update. If one name, value or token is not valid, the element changes nothing and keeps its sequence. The value must agree with the contract of its field. If the binding of a repeated group has `items`, each item of its new value must have one of these IDs. For a new saved item, give a new binding first. In a form card, a read-only line can get a new value, and the rule of the bound values applies. A field that a person cannot edit takes no `revision`.
3. **The value and its token change together.** After an update, the next edit of the field sends the new token. If the update gives no `revision`, the next edit sends no token. A new binding replaces the tokens of each earlier update. An accepted update of a field also removes the page marks `proposed` and `stale` of that field.
4. **A field with no edit** shows the new value.
5. **A field with an edit** keeps the text of the person, its state and its starting token. The kit compares the new value with the value at the start of the edit, and it never compares tokens:
   - If the values are different, the field shows `Base changed` and `Now {value}`, with the two choices `Keep my choice` and `Use {value}`.
   - If the values are equal, the person already saw this value. The edit stays and takes the new token.
   - If the new value is equal to the text of the person, the edit ends, because there is no difference to send.
6. **The two choices.** `Keep my choice` keeps the text, and the edit now starts from the new value and its token. `Use {value}` removes the edit and shows the new value. The kit sends nothing for a choice in a form. The person can also send the form with no choice. The request then has the old starting token, and the API decides. But if the text of the person is the old value again, the form asks for a choice before it sends.
7. **A pending field** keeps its text and `Pending`. The element holds the newest update of the field until the receipt or the cancel, and then applies it by rules 4 and 5. After a receipt with `ok: true`, a held value that is different from the sent value shows as `Not current`, because the kit cannot know if it is older than the receipt. The next update removes that mark.
8. **The focus** and an open editor stay. An open confirm step closes if the update changes a field, because the person did not confirm the new data.

A new fill removes the edits and each held update, and it shows the values of the fill. An application that sends many new values uses only `update()`.

The data grid has `grid.update(values, sequence)` with the same rules. [Its document](../src/components/data-grid.md#updates) gives the differences. For the bound values of a surface or a mount, see [the update of a bound value](../docs/contracts/tree.md#the-update-of-a-bound-value).

### Source kinds

A person must know where a value comes from before the person confirms it. The page can give the source kind of each value, and the element shows it as text next to the value:

```js
import { declareSourceKinds } from 'mugham';

declareSourceKinds([{ name: 'scanner', label: 'From the scanner' }, { name: 'staff', label: 'Typed by staff' }]);
form.action = { tool: 'shop.count', label: 'Save', title: 'Shelf B2', editable: { stock: 'Stock count', price: 'Price' },
  sources: { stock: 'scanner', price: 'staff' } };
```

These are the rules:

1. **The page declares the kinds.** `declareSourceKinds(kinds)` takes a list of 1 to 20 kinds. Each kind has a `name`, which has the format `name` with 1 to 40 characters, and a `label` of 1 to 40 characters. A later call adds kinds. It can also give a new label to a declared kind, and the label shows at the next paint of the value. The page can declare 20 kinds in total. The page cannot remove a kind. A list that is not valid changes nothing and causes a `TypeError`.
2. **The kind `model` is fixed.** It is always declared, and its text is the label of model text, `Model text`. A page that declares `model` gets a `TypeError`.
3. **Only the page gives a kind.** The kind of a field value is in the binding key `sources`, and each name in it must be a name in `editable` or in `arguments`. A data grid maps a row key of `rows` to a map from a column key of `columns` to the kind. A [bound value](schema/README.md#model-text-and-bound-values) has the optional key `source`. A model can make a fill, so a fill with a kind is refused. A kind that the page did not declare causes a `TypeError`.
4. **The kind belongs to one value.** The kit keeps the kind with the value that the fill has when the page gives the binding, or with the first value after it. If a later fill has a different value, the field shows no kind until a new binding or an update gives one. As with a token, the page must make sure that the value of a fill from a model is the value that it knows.
5. **A value of a person shows no kind.** While a field has a different value from the person, the kind does not show. If the person restores the value, it shows again. After a receipt with `ok: true`, a value that the person changed has no kind until the page gives one.
6. **An update can give a kind.** An entry of `update()` has the optional key `source`. An update with no `source` removes the kind of its field. A kind that the page did not declare is an error of the update.
7. **The display.** The kind shows in the guardrail part `source`, and in the accessible description of the field or the cell. An empty value shows no kind. A field group has one kind for its list.

The kind is a statement of the page. The kit does not check it, and a request does not contain it. The application decides if a source is permitted for a value.

### Bind points

A page can bind a checked value, and a fill then only names it ([the guide](../docs/guides/adaptive.md#bind-a-checked-value)). These fields of the kit declare `bind`:

| Field | Label of the binding | Typed `data` |
|---|---|---|
| `fact.value` | `fact.label` | Not used. The fact shows the text. |
| `field.value`, `long-text-field.value`, `choice-field.value`, `select-field.value`, `time-field.value`, `date-time-field.value` | `label` of the field | Optional text |
| `date-field.value` | `label` of the field | Optional date as text |
| `number-field.value` | `label` of the field | Number, necessary |
| `toggle-field.value` | `label` of the field | Boolean, necessary |
| `range-field.value` | `label` of the field | Number or pair of numbers, necessary |
| `date-range-field.value` | `label` of the field | List of 2 dates, necessary |
| `multi-choice-field.value` | `label` of the field | List of texts, necessary |
| `comparison-cell.value`, `comparison-cell.difference`, `comparison.pick`, `comparison.pick_reason` | See [the comparison](#comparison) | Not used |
| `text-cell.value`, `choice-cell.value` | Label of the column | Optional text |
| `date-cell.value` | Label of the column | Optional date as text |
| `number-cell.value` | Label of the column | Number, necessary |

`quantity-field`, `yes-no-field`, `rich-text-field` and `field-group` declare no `bind`. A field in a `field-group` takes no bound value.

### Typed values

A `quantity-field` and a `yes-no-field` send a typed value. A typed value tells the kind of an amount, and it keeps "not answered" and "I do not know" apart from each other answer. The other fields send the values of release 1.3.0 with no change.

| Answer | Value in the request |
|---|---|
| Money | `{"kind":"money","currency":"EUR","amount":"120.50"}` |
| Percent | `{"kind":"percent","amount":"12.5"}`. This is 12.5 %, not 0.125. |
| Unit | `{"kind":"unit","unit":"kg","amount":"1.25"}` |
| Yes, no | `true`, `false` |
| Not answered | `{"state":"unanswered"}` |
| I do not know | `{"state":"unknown"}` |

These are the rules:

1. **An exact amount.** An amount is a decimal text: an optional minus sign, the digits of the integer part, and an optional point with 1 to 6 decimals. The integer part has no leading zero, except the single digit `0`. The text has no plus sign, no exponent, no group mark and no space. An amount has 30 digits maximum. A negative zero, for example `-0.00`, is not valid. No step uses a binary floating-point number, so `9007199254740993` stays `9007199254740993`.
2. **The page declares the kind.** The binding key `quantities` gives the kind of each quantity field: `money` with a `currency` code of 3 capital letters, `percent`, or `unit` with a `unit` text of 1 to 16 characters. It also gives `decimals`, an integer from 0 to 6, and the optional limits `minimum` and `maximum` as amounts. The kit does not know the decimals of a currency, so the page gives them, for example 0 for `JPY` and 3 for `KWD`. The fill must give the same `kind`, `currency`, `unit`, `decimals`, `minimum` and `maximum` as the binding, or the form refuses the fill. Thus a model cannot change the currency of an amount.
3. **One form only.** The request has exactly `decimals` decimals, and no point if `decimals` is 0. With 2 decimals, the input `120.5` and the input `120.50` both send `"120.50"`, and a change between them is not an edit. A fill value must have this form. A person can type at most `decimals` decimals. The field refuses an input with more decimals and shows the reason. The kit never rounds an amount.
4. **The decimal mark of the locale.** A person can type the point. If the locale of the page uses a comma as its decimal mark, a person can also type the comma. If the locale uses the point as its group mark, the field refuses a point, because `1.000` can mean one or one thousand there. The field refuses each group mark. The request always has the point.
5. **The percent.** The amount of a percent is the number that the person typed: `12.5` is 12.5 %. The application calculates the ratio where it needs one.
6. **Four different answers.** "Not answered", "I do not know", `false` and the amount `"0"` are four different values. They stay different in the request, in a typed edit, in the offline queue, in the receipt of an edit and in a replay. A field with no answer sends `{"state":"unanswered"}`, never an empty text, zero or `false`.
7. **A necessary field.** A field with `required: true` needs an answer. A submit sends no action, the field shows `Give an answer.` and the focus goes to the field. A necessary field accepts "I do not know" only if the page permits it.
8. **"I do not know".** The binding key `unknown` gives the visible text of the answer for each field that permits it, for example `{ insured: 'I do not know' }`. The fill flag `unknown: true` must agree with the binding, as the flag `typed` must agree with `typed`. A fill can only give the saved answer with `answer: "unknown"`. A fill with `answer` and `value` is refused. A model fill cannot select the answer of a person: the request sends the answer that the person gave.
9. **Typed edits.** A change from a value to "I do not know", from "I do not know" to a value, and from "not answered" to an answer is an edit, with its type, as each other change. The old value and the new value of the edit are typed values.
10. **A closed reader.** A reader that does not know a kind or a state refuses the value, with each other key of the value. It never changes the value into text, zero, `false` or nothing. Thus a later version can add a kind or a state, and an earlier kit refuses it.
11. **The parsed view.** While the input has an amount that the field accepts, the field shows the amount as the kit reads it, below the input, in the part `parsed`. The text uses the number format of the locale, the declared decimals and the kind, as the read view of a form card does. Example: in the locale `de-DE`, the input `1000` shows `1.000,00 EUR`, and in `en-US` the input `1,000` is refused. The field shows no parsed text when the input is empty, when the field has a problem, and for "I do not know". The input names the text in its accessible description. The text is not a live region, so a screen reader does not read each change aloud.

The value holds only the answer. A later version can add a revision token of an edit, a state of a field, the field of a refusal, an update of a mounted form, the type and the limits in a manifest, and a binding of a typed value. Each of them goes next to the value, in the edit, the binding, the receipt or the manifest, and never inside the value. Thus the format of a typed value stays the same.

A data grid cell does not take a typed value in this version.

### Repeated groups

A `field-group` is a group of fields that a person can repeat, for example one item for each member of a reading club. The page does not know the number of items. A person adds an item, changes its fields and removes it. The editable form sends the group as one value. A form card does not take a group in this version, and a group does not take a group.

The fill gives the fields of one item in `fields`, with no value, and the items of the saved answer in `items`. Each item is a `group-item` fill with an `id` and the same fields with their values:

```js
fill('field-group', { name: 'members', label: 'Club members', item_label: 'Member', minimum: 1, maximum: 6, typed: true,
  fields: [fill('field', { name: 'name', label: 'Name' }), fill('date-field', { name: 'birth_date', label: 'Birth date' }),
    fill('yes-no-field', { name: 'active', label: 'Active member', unknown: true })],
  items: [fill('group-item', { id: 'm1', fields: [fill('field', { name: 'name', label: 'Name', value: 'Ana' }),
    fill('date-field', { name: 'birth_date', label: 'Birth date', value: '2001-03-04' }),
    fill('yes-no-field', { name: 'active', label: 'Active member', unknown: true, value: true })] })] });
```

The page declares each group in the binding key `groups`, because the fill comes from a model:

```js
form.action = { tool: 'library.save_club', label: 'Save', title: 'Reading club', arguments: { club_id: 'C-7' },
  editable: { members: 'Club members' }, typed: ['members'], editor: { type: 'human', id: 'person-desk' },
  groups: { members: { item_label: 'Member', minimum: 1, maximum: 6,
    fields: { name: 'Name', birth_date: 'Birth date', active: 'Active member' }, unknown: { active: 'I do not know' },
    items: ['m1'] } } };
```

These are the rules:

1. **The page declares the group.** Each entry of `groups` names a `field-group` in `editable`. It gives `item_label` (1 to 40 characters), `minimum` (0 to 20), `maximum` (1 to 20, not less than `minimum`) and `fields`: the name and the label of each field of an item, 1 to 8 fields. It can give `quantities` and `unknown` for the fields of an item, as the binding keys of the same names do for a form ("Typed values"). It can give `items`, the IDs of the saved items (rule 9). The form refuses a fill that does not agree: the label, the item label, the limits, the field names and labels, the kinds and "I do not know".
2. **The fields of an item.** An item can hold a `field`, `long-text-field`, `number-field`, `date-field`, `choice-field`, `select-field`, `toggle-field`, `quantity-field` or `yes-no-field`. An item cannot hold a field whose contract requires a value, for example a `time-field`, because the fields of an item have no value in `fields`. Each field of `fields` has no `value`, no `answer`, no `typed` and no `disabled` key. Each item has the same fields in the same order, with the same data apart from `value` and `answer`.
3. **A stable ID.** Each item has an ID of 1 to 40 characters: a letter or a digit, then letters, digits, `_`, `.`, `:` or `-`. The form refuses a fill with a repeated ID before it shows the group. The kit gives an added item its ID before its first edit, also offline: `item-` and 32 lowercase hexadecimal digits. An ID never changes, and the kit never gives an ID again, also after a removal. A position, a name or a date is never the ID.
4. **The limits.** A fill has at most `maximum` items. It can have fewer than `minimum` items, and the person then adds the others. A submit with fewer than `minimum` items sends no action, and the group shows the reason. At `maximum` items, the `Add` button stays in the tab order with `aria-disabled="true"`, and a press shows `A group has at most 6 items.` At `minimum` items, each `Remove` button does the same with `A group needs at least 1 item.` A request has at most 400 edits. A typed group can give `maximum` × (the number of its fields + 1) edits, and each other typed field one edit. The binding is refused when the sum is more than 400.
5. **The value.** The request sends `{"kind":"group","items":[{"id":"m1","fields":{"name":"Ana","birth_date":"2001-03-14","active":true}}]}`, with the items in the order that the person sees. Each field of an item sends the value of its field, with the same "not answered" and "I do not know" of "Typed values". A reader that does not know a key of the value refuses the value.
6. **The edits.** If `typed` of the binding names the group, the fill has `typed: true`, and the request has one edit for each change of the group, with the key `op`:

   | `op` | Keys | Rule |
   |---|---|---|
   | `add` | `field`, `item`, `op`, `type`, `new_value`, `actor`, `time` | The item is in the list. `new_value` holds the fields of the item in the list. |
   | `set` | `field`, `item`, `member`, `op`, `type`, `old_value`, `new_value`, `actor`, `time` | The item is in the list, and it was in the fill. `member` names a field of the item. `new_value` is the value of that field in the list, and `old_value` is a different value. |
   | `remove` | `field`, `item`, `op`, `type`, `old_value`, `actor`, `time` | The item is not in the list. `old_value` holds the fields of the item in the fill. |

   The type of an `add` and of a `remove` is always `judgment`, and the person selects nothing. A changed field of an item of the fill asks for its edit type, as a typed field does. The edits of an added item are a part of its `add`. An item that the person adds and removes before a save gives no edit. Each item has at most one `add` or one `remove`, and each field of an item has at most one `set`. The kit checks that the edits agree with the list. The API checks the old values, because only the API has the saved answer.
7. **One action.** A save of a group is one action with one result. If the API refuses one item, the full action is refused, and the edits of the person stay.
8. **The address of a value.** The group name, the item ID and the field name give the address of a value. A later version can use the same address, for example for the field of a refusal or for a result of each item. Each of them goes next to the value, never inside it. With a revision token, each edit of the group also has the key `base_revision` ("Revision tokens").
9. **The saved items.** The entry of a group can give `items`: the IDs of the items of the saved answer, 0 to `maximum` IDs. Each ID has the form of rule 3, and no ID is in the list two times. Give `items` when a model or a different service makes the fill. The form shows the position of an item, not its ID, so a person cannot see an ID of a different record. With `items`, these rules apply too:
   - The form refuses a fill with an item ID that `items` does not list, before it shows the group. The refusal names the ID, for example `data.fields: the item m-zed of the group members is not an item of the application`.
   - A fill can have fewer items than `items`.
   - A `set` or a `remove` edit names an ID of `items`. An `add` edit never names an ID of `items`.
   - In the value of the request, an item ID that `items` does not list is an ID of the kit: `item-` and 32 lowercase hexadecimal digits.

   Without `items`, the form takes the IDs from the fill, as in release 1.4.0. The API must then check each ID against the saved answer.

The group shows its label, then each item as a group with the label of the item and its position, for example `Member 2`. The fields of the item follow, then a `Remove` button with the accessible name `Remove Member 2`. An `Add Member` button follows the items. After an addition, the focus goes to the first field of the new item. After a removal, the focus goes to the first field of the next item, or to the `Add` button after the last item. A status text gives the result, for example `Member 3 added.` or `Member 2 removed.`, and the positions of the other items change.

### Input types

An editable form accepts the fifteen kit field contracts below and each registered contract with `field: true`. Each kit field has the data fields `name`, `label`, `hint`, `explanation`, `error`, `disabled` and `typed`. A `field-group` has no `disabled` key. The [field protocol](../docs/guides/contracts.md#field-protocol) gives the rules for registered fields.

| Contract | Value | Other data | The request sends |
|---|---|---|---|
| `field` | Text of 2000 characters at most. | | A string. |
| `long-text-field` | Text of 10000 characters at most, with line breaks. | | A string. |
| `number-field` | A number. | `minimum` and `maximum`, both optional. | A number, for example `12.5`. |
| `date-field` | A date as `YYYY-MM-DD`. | `earliest` and `latest`, both optional. | A string, for example `2026-12-01`. |
| `date-range-field` | Two dates as `YYYY-MM-DD`, with the start date first. | `earliest` and `latest`, both optional. | A list of two texts in start to end order. |
| `time-field` | A 24-hour time as `HH:MM`. | `earliest`, `latest` and `step`, all optional. | A string, for example `09:15`. |
| `date-time-field` | A local date and time as `YYYY-MM-DDTHH:MM`. | A required `time_zone` in `Area/Location` form, for example `Europe/Oslo`. | A string, for example `2028-04-12T09:30`. |
| `choice-field` | One of the choices. | `choices`: 1 to 20 unique texts. `compact` is optional. | The text of the choice, or empty text if there is no selection. |
| `toggle-field` | A boolean. The default is `false`. | `display` can be `checkbox` (the default) or `switch`. | `true` or `false`. |
| `range-field` | A number for one handle, or a pair of numbers for two handles. | `minimum`, `maximum` and a positive `step`, all required. | A number or a pair in low to high order. |
| `select-field` | One of the choices. | `choices`: 1 to 500 unique texts. | The text of the choice, or empty text if there is no selection. |
| `multi-choice-field` | A list of unique choices in choice order. The default is an empty list. | `choices` has 1 to 500 unique texts. The optional `min_items` and `max_items` limit the number of selections. | A list of texts in choice order. |
| `quantity-field` | An amount of money, a percent or an amount in a unit, as an exact decimal text. | `kind`, `decimals` and the optional `currency`, `unit`, `minimum`, `maximum`, `required`, `unknown` and `answer`. | A typed value, for example `{"kind":"money","currency":"EUR","amount":"120.50"}`. See "Typed values". |
| `yes-no-field` | Yes or no. No radio is selected until a person answers. | The optional `required`, `unknown`, `answer` and `compact`. | `true`, `false`, `{"state":"unanswered"}` or `{"state":"unknown"}`. |
| `field-group` | Up to 20 items, each with up to 8 fields. | `item_label`, `minimum`, `maximum`, `fields` and `items`, all required apart from `items`. | `{"kind":"group","items":[...]}`. See "Repeated groups". |

Omit the value of a select field to start with no selection. Space, Enter, Up or Down opens the list. A list of more than seven choices has a search box that takes focus when the list opens. Search matches text in any part of a choice and ignores case. The field announces `No match` when the search has no result.

Up, Down, Home and End move the active option. Enter selects the active option and closes the list. Escape closes the list and returns focus to the control. Tab, Shift+Tab and a click outside the field close the list. These exits keep the current value.

A multi-choice field shows up to seven choices as native checkboxes in a group named by the label. Tab and Shift+Tab move between checkboxes. Space changes the focused checkbox. A longer list shows each selection as a tag with a button named `Remove <choice>`.

The search box opens the list when a person types, clicks it or presses Enter, Up or Down. Search ignores case and matches text in any part of a choice. The field announces `No match` when the search has no result. Up, Down, Home and End move the active option. Enter changes its selection and keeps the list open. Space enters a space in the search text. Escape closes the list and keeps focus in the search box. Tab, Shift+Tab and a click outside close the list. A button press removes its tag and moves focus to the next tag. If the removed tag was last, focus goes to the last remaining tag or the search box when the list is empty.

Give `min_items` and `max_items` as integers from 0 to 500. A fill with an unknown choice, a repeated choice, a different order or a count outside the limits is refused. An edit outside the count limits shows the problem and prevents submit until the count is valid.

The form refuses a fill in which the data of a field do not agree. Examples are a minimum that is more than the maximum, a value outside the range, and a value that is not one of the choices. The refusal names the field, for example `data.fields[2].data.value: the number is outside the range`.

A person can type a value that the field does not accept, for example a text that is not a number, a date that does not exist, or a value outside the range. Then a submit sends no action. The field shows the reason as text, for example `Give a number from 1 to 12.`, and the focus goes to the field. The reason also shows when the focus leaves the field.

Enter in a text, number or date field submits the form. Enter in long text adds a line. In a choice, the arrow keys select the next or the previous choice.

Tab and Shift+Tab move the focus to or from a checkbox or switch. Space changes its checked state. The switch uses the `switch` role and shows `On` or `Off`. The label stays the same when the state changes.

A range field requires a value. Each value must be in the range and on a step from the minimum. If the maximum is between steps, the last step is the highest value. With two handles, the low value can equal the high value. Each slider gets its limit from the other handle. The group takes its name from the field label.

Tab and Shift+Tab move through the sliders and number boxes in order. On a slider, Up and Right add one step. Down and Left subtract one step. Page Up and Page Down move by ten steps. Home and End move to the first and last available steps of the handle. A valid number edit updates the slider. If a person enters an invalid number, the number box restores the last valid value when the person presses Enter or leaves the box. The field gives the reason and the form waits for a valid edit before it can submit.

The date field is a text input, not the date picker of the browser. Thus it has the same role, the same text and the same keyboard in each browser.

The date range, time and date-time fields require a value. Each uses native controls and their browser keyboard behavior. A date range has two date inputs in a group named by the field label. Each input has a visible label. Both dates must be within the optional limits. The end date can be the same as the start date or come after it.

Give the time step as a positive integer in minutes. The default is one minute. Steps start at the earliest time or at `00:00` when the earliest time is omitted. Limits are inclusive and apply within one day.

The date-time field shows the time zone as fixed text next to the control. Both fill validators check the `Area/Location` form, which can have more than two parts. The action binding also checks that the client knows the time zone. The kit checks the calendar date and clock time and sends the local value without an offset. The application handles time zone conversion and daylight saving rules.

A quantity field shows the currency code, the percent sign or the unit as fixed text after the input. The accessible name of the input is the label and that text, for example `Deposit EUR`. The kind text is not a part of the value that a person types. If the field permits "I do not know", a checkbox with the text of the page shows below the input. Space changes the checkbox. When a person selects it, the input clears and is disabled. When a person clears it, the input is empty and enabled again.

A yes or no field is a group of radios, named by the label: `Yes`, `No` and, if the page permits it, the text of the page for "I do not know". At the start, no radio is selected, unless the fill gives the saved answer. Tab moves the focus into and out of the group. The arrow keys select the next or the previous radio. A person cannot clear an answer, because an answer is a decision. A new fill with no answer shows the question again.

A form card shows a typed value as text. An amount uses the number format of the locale with its decimals, for example `EUR 120.50` in `en-US` and `120,50 EUR` in `de-DE`. A percent shows `12.5 %`, and a unit shows `1.25 kg`, with the decimal mark of the locale. "Not answered" shows `Not answered`, "I do not know" shows the text of the page, and the answers of a yes or no field show `Yes` and `No`. The shown text is only for the display. The request has the typed value.

### Long questions

These limits apply to each field component of the kit. The limits count characters, not bytes. A text above its limit gives a refusal with the path of the field, and the kit never cuts it.

| Text | Limit |
|---|---:|
| `label`, the question | 200 |
| `hint` and `error` | 200 |
| `explanation`, optional | 600 |
| A choice and a value of a `choice-field`, a `select-field` and a `multi-choice-field` | 160 |

The label of the binding, in `editable` or in the `fields` of a group, has the same limit of 200 characters. The label of a column and each choice of a data grid keep the limit of 80 characters.

The `explanation` shows as text between the question and the controls. The label of a toggle is a part of its target, so its explanation is after the control. The control or its group refers to the explanation, the hint and the error, in this order, for a screen reader. A form card shows the explanation in the read view too. A registered field shows it if its contract declares the field `explanation` and its element extends `FieldElement`.

A fill with a contract version `1.0.0` stays valid. A kit of release 1.4.0 refuses a fill with the version `1.1.0`.

### Compact questions

Set `compact` to `true` in an `editable-form` or a `field-group` to make each of its fields compact. A `choice-field` and a `yes-no-field` can also have `compact` alone. The default is `false`, and it keeps the look of release 1.4.0.

- **The row of choices.** A compact yes or no field or choice field with two to four choices shows them side by side as joined radios, if each choice fits on one line. If not, all the choices go below each other. The kit never cuts a choice and never shows a part of the choices in a second row. The width of the element and the size of its text select the layout, not the width of the window.
- **One line.** The row goes to the end of the question line if that makes the question shorter and leaves at least 8rem for the text of the question.
- **No answer.** With no answer, no radio is selected. A screen reader gets the text `Not answered`.
- **Remove an answer.** The button `×` after the choices removes the answer. Its name is `Remove the answer: <question>`. With no answer, the button is not visible and gets no focus, but it keeps its place. The value is then `{"state":"unanswered"}` for a yes or no field and empty text for a choice field. The request sends that value, a typed field asks for the edit type, and a `required` field asks for an answer.
- **The space.** A thin line is between two questions, and the space is smaller. The target size does not change. `data-mu-density="compact"` is a different option: it makes the size tokens smaller. The two work together.
- **The explanation.** In a compact field, an explanation of more than 200 characters starts closed, behind the control `More about this question`. The description of the control has the full text in the two states.

`examples/forms/library-card.html` shows the two sections.

### One question

Set `question` to `true` in an `editable-form` with exactly one field to show it as one question, for example in a thread. A form with a different count of fields refuses the fill. The binding, the checks, the typed edits, the offline queue and the receipt are those of each form. The field is compact.

| State | The person sees | The API got |
|---|---|---|
| Open | The question, its controls, `Skip` and `Show all questions` | Nothing |
| Proposed | The open question and the proposed answer in its own box | Nothing |
| Pending | One line with the question and the answer, and the pending state | One request |
| Refused | The open question with the answer of the person and the reason | A request that it refused |
| Saved | One line with the question, the answer, `Saved` and `Change` | A request with a good receipt |
| Skipped | One line with the question, `No answer given` and `Answer` | Nothing |

- **One tap.** A tap on a choice of a yes or no field or a choice field sends the answer, also if the choice is already on. This does not apply to a field with an edit type or a binding with a confirm step. An arrow key only selects a choice, and the save button sends it.
- **Saved.** The line shows `Saved` only after the receipt, or if the binding key `saved` is `true` and the fill has a value. The start position of a control, for example a toggle, is not a value. With `saved: true`, the application states that its API saved the value of the fill. A fill cannot state it. The key has no effect on a form with no question.
- **Change.** `Change` opens the question again. If the person saves the same answer, the form shows the line again and sends no request.
- **A proposal.** Page code sets `element.proposal = { value, actor }`, or calls `thread.propose` in a thread. `value` is a value of the request, and it must agree with the contract of the field. `actor` is an agent or a system. The box gives the name and the type of the actor and says that the person did not confirm the answer. The controls of the person do not change. `Use this answer` puts the value into the controls and sends it as each other answer, with its confirm step and its edit type. `Do not use` removes the box. A direct answer, a request or a new fill also removes it. While an answer is pending, a proposal has no effect. A `field-group`, a `rich-text-field` and a registered field take no proposal.
- **Skip and form.** `Skip` and `Show all questions` send the events `mu-question-skip` and `mu-question-form` with `{ name }`. They send no request. The application decides what comes next. A question with a saved answer has no `Skip`.
- **The same question on a form.** Use the same `name` and `label` in the two places. Put the revision of the saved answer into the fixed `arguments` of each binding, so the API can refuse an answer to an old revision. After a receipt, give the new value to the other place.

`examples/thread/questions.html` shows a thread and a form with the same questions.

### Form card

A form card shows a long form as labels and values. A person reads the form first, and then edits one field at a time. The card has up to 10 sections, and each section has up to 40 lines. Thus a card can have more than 20 fields.

Each `form-line` has one field of the seven input types (`field`, `long-text-field`, `number-field`, `date-field`, `choice-field`, `quantity-field` and `yes-no-field`), an optional `line` text of 12 characters at most, for example `2.1`, and an optional `read_only` flag. The `hint` of the field is the help text. A form card uses `read_only`, so it refuses a field with `disabled`.

The binding is the binding of an editable form: `tool`, `label`, `title`, `arguments`, `editable`, `typed` and `editor` for typed edits, and `revisions` for revision tokens. `label` is the `submit_label` of the card. The card refuses a fill in these conditions:

- Two fields have the same name.
- No field is editable.
- A field that is not read-only is not in `editable`, or its label is not the label in `editable`.
- A read-only field has `typed`, because a person cannot edit it.
- The typed flags do not agree with `typed` of the binding.
- A read-only field has the name of a bound argument, and its value is not the bound value. The request sends the bound value, so the card shows only that value. The card checks this rule at each render, at each computed value, at each new binding and before each send. If a shown value is not the bound value, the card refuses its fill and sends no action.

These are the rules of the card:

- In the read state, each line shows the line number, the label and the value as text. A field with no value shows `No value`.
- An editable value is a button. A click, Enter or Space opens the editor of the field with the current value. The editor has `Save` and `Cancel`. Escape cancels. Enter in a one-line field saves. After `Save` or `Cancel`, the focus goes back to the value.
- `Save` checks the value with the rules of the field. A changed typed field also needs an edit type. A value that is the confirmed value again is not a change.
- A changed field shows `Changed` as text until a receipt with `ok` set to `true` comes back for that value.
- A read-only field has no editor and shows `Read-only` as text. The request never sends its value.
- A submit sends only the changed fields in `arguments`, as one action. If an editor is open, the card sends no action and shows `Save or cancel this field first.` If nothing changed, the card shows `No changes to send.`
- While the request is pending or the confirm step shows, the card opens no editor.
- The old value of a typed edit is the confirmed value of the field: the value of the fill, of a computed value or of a done receipt.

The application computes the read-only fields. When the service gives new values, the application calls `card.computed({ name: value })`. The card checks each value against the contract of its field. It shows the values only if all of them are valid. It refuses a value for a bound argument that is not the bound value. It returns the errors, for example `fee: the field is not read-only`.

## App shell and navigation

Use `mu-app-shell` as the outer element of a page. Put the top bar content in the `top` slot and the navigation links in the `side` slot. Put the main content in the default slot. The fill gives the navigation, menu button, close button and skip link names. Page code supplies the slot content. At 30rem or narrower, the menu button opens the side navigation in `mu-drawer`. A click on a navigation link, Escape or the close button closes the drawer and gives focus back to the menu button. The skip link shows on focus and moves focus to the main area.

Give `mu-breadcrumbs` a navigation name and a list of labels and link addresses. Each item before the last needs an `href`. Use a relative path, a query, a fragment or a complete HTTPS address. A relative address cannot start with a scheme or with `//`. The last item shows the current page as text. For a same-page example, see [Library staff](../examples/apps/library.html).

An HTTPS address starts with `https://` in upper or lower case. Use a host with ASCII DNS labels separated by dots. Each label has 1 to 63 letters, digits or hyphens. A hyphen cannot start or end a label. The host cannot contain only digits and dots. The host can have a port of 1 to 5 digits with a value of at most 65535. A path, query or fragment after the host or port starts with `/`, `?` or `#`. Each address must be free of white space, control characters, U+FEFF and backslashes.

Give `mu-pagination` a navigation name, the current `page` and the total `page_count`. Both numbers are positive safe integers. When a person requests a different page, `mu-page-change` bubbles across shadow roots with `{ page }` in its detail. Read that number in page code. When the content is ready, show it and set a new fill with the new current page. The end buttons are disabled at the limits. Long ranges show the first and last pages, a short range near the current page and marks for the gaps.

## Steps and progress

Give `mu-steps` a list name in `label`, an ordered list of step names in `labels` and the current index in `current`. The first index is zero. The list shows Done, Current or Next and the position of each step. The current item has `aria-current="step"`. Tab reaches the buttons for done steps. Enter or Space sends `mu-step-change`, which bubbles across shadow roots with `{ index }` in its detail. Page code sets the new fill, shows the step content and moves focus to the new heading.

Give `mu-progress` a name in `label` and a positive number in `maximum`. Use a finite `value` from zero through `maximum` for known progress. Omit `value` for unknown progress. The bar has the same name in both cases. Unknown progress shows a fixed mark if the person asks for reduced motion.

## Run steps and plan

Give `mu-run-steps` a list name in `label` and an ordered list in `steps`. Each step has a unique `id`, a `name` and a `state` of `pending`, `running`, `done` or `failed`. Give a step a `detail` or a `tool_name` to add a disclosure. When you give `tool_name`, you can also give `tool_arguments` and `tool_result`. The detail, arguments and result each accept up to 2000 characters and show as text. Tab reaches the disclosure button. Enter or Space opens or closes the panel.

Give `mu-plan` a list name in `label` and a list in `tasks`. Each task has a unique `id`, a `name` and a `state` of `pending`, `in_progress`, `done`, `failed` or `skipped`.

Bind the actor before you set the fill. Keep each step or task id when you set a new fill. A new fill keeps the open disclosure and focus for a step with the same id while it has details. Each list shows states as text. A polite status gives each state change for an existing id after the first fill. See [Library research](../examples/apps/research.html).

## Step list

`mu-step-list` shows the next steps of a person: what to do, why, who does it, when it is due and the action that starts it. It is not a change of `plan`. A task of `plan` comes from a fill, so a model writes its name and its state, and the contract refuses an empty list. A step of `step-list` comes from the page, because a model must not add a step, a date or an action. To give `plan` this rule, each fill of `plan` that a model writes now must change, so `plan` stays as it is.

The element is in `src/components/step-list.js`. The `define()` of `src/components/index.js` defines it, and also `mu-action-button`, which shows the action of a step. Set the actor, then the declaration, then the fill:

```js
list.actor = { type: 'system', id: 'desk' };
list.declaration = {
  empty: 'No step is necessary now.',
  steps: [
    { id: 'members', title: 'Give the number of members', state: 'to_do', reason: 'The room size depends on it.',
      action: { tool: 'club.open_form', label: 'Open the form', arguments: { form: 'members' } } },
    { id: 'rules', title: 'Approve the house rules', state: 'to_do', actor: 'The club secretary' },
    { id: 'deposit', title: 'Pay the deposit', state: 'to_do', due: '2028-05-12' },
  ],
};
list.fill = { component: 'step-list', version: '1.0.0', data: { label: 'Next steps', steps: ['members', 'rules', 'deposit'] },
  slots: { authorship: { type: 'system', id: 'desk' } } };
```

The declaration has these keys, and no other key:

| Key | Value |
|---|---|
| `empty` | Necessary. The text of an empty list, 1 to 200 characters. |
| `steps` | Necessary. A list of 0 to 50 steps. |

A step has these keys, and no other key:

| Key | Value |
|---|---|
| `id` | Necessary. 1 to 64 letters, digits, `.`, `_` or `-` that start with a letter or a digit. Each step has a different ID. |
| `title` | Necessary. 1 to 120 characters. |
| `state` | Necessary. `to_do`, `in_progress`, `late`, `done` or `skipped`. The kit shows `To do`, `In progress`, `Late`, `Done` or `Skipped`. |
| `reason` | Optional. Why the step is necessary, 1 to 200 characters. The kit shows `Reason: <text>`. |
| `actor` | Optional. The person or the group that does the step, as text of 1 to 80 characters, for example `The club secretary`. The kit shows `Who: <text>`. It is not an actor of the kit, and the kit checks no identity. |
| `due` | Optional. A date with no time, for example `2028-05-12`, or a date and a time with a time zone, for example `2028-05-12T17:00:00+02:00` or `2028-05-12T15:00:00Z`. The kit shows `Due: <date>` in a `time` element. With a locale, the date has the form of the locale. |
| `action` | Optional. An [action binding](#actions) of an action button, with a `label`. |

These rules apply:

1. The declaration setter keeps a frozen copy. A declaration that breaks a rule causes a `TypeError` that names the path of each error, and the element keeps the old declaration. A new declaration applies at the next fill.
2. A fill gives the `label` of the list and 0 to 20 different step IDs in `steps`, in the order to show. The kit does not sort the steps, for example by a score or a date. A fill that names an ID that the declaration does not have is refused with the error `data.steps[<n>]: names no step that the page declared`. A fill before a declaration is refused. Thus a model can only select and order the steps of the page.
3. The page gives the state `late`, and a late step needs `due`. The kit never reads the clock of the device for a step.
4. A list with no steps is valid. It shows the `empty` text of the declaration, and the element has the state `empty`.
5. The action of a step is an `mu-action-button` in the part `action`, with each rule of [Actions](#actions): the confirm step, `Pending`, the receipt, `Retry`, `Cancel` and the [offline queue](../docs/contracts/offline-queue.md). Use `onAction(list, handler)` or `queueActions(list, queue)` on the list or on an ancestor. The state of the step and the state of its action are separate. The button shows `Done` only after its receipt, also when the page gives the step the state `done`. A receipt with `ok: false` shows `Not done` with its message, and the step keeps the state of the page.
6. A new fill keeps the element of each step with the same ID, with its focus, its action state and its confirm step. The other steps move around a step with the focus. If the step with the focus leaves the list, the focus goes to the name of the list.
7. While the action of a step is pending, or its confirm step shows, the step keeps its action button. A new action of that step applies at the first fill after the end of the action. A fill that omits the step keeps it after the steps of the fill until the action ends. The first later fill that omits it removes it. The title, the state, the reason, the actor and the due date of a step change at each fill.
8. After the first fill, a polite status gives the changes of each fill: each new state, each new step, each removed step, a new order and the `empty` text of a list that becomes empty.
9. A refused fill hides the list. The element keeps the button of each step, so a pending action keeps its key, and a later receipt is still valid. The next valid fill uses the same buttons.

Each text of the declaration and of the fill shows as text. [The step list example](../examples/tables/next-steps.html) reads its list from a JSON file.

## Disclosure card

`mu-disclosure-card` shows one request of the application before it goes: why, to whom, on which route and with which data. The person agrees or declines. The element shows data and sends the decision. The API of the application records the agreement, decides and sends the request. The card never shows that the request went out.

Only page code fills this component. Its contract has the key [`page_only`](schema/README.md#page-only-components), so a model cannot write what the person agrees to. An envelope with this component shows a refusal in the thread. A surface, `mount`, `describe`, `toolSchema` and `brief` refuse the name. Create the element in code, bind the two actions, and then set the fill. Do not give text of a model to this fill.

```js
const card = document.createElement('mu-disclosure-card');
card.actions = {
  agree: { tool: 'library.agree', arguments: { request: 'R-7' } },
  decline: { tool: 'library.decline', arguments: { request: 'R-7' } },
};
card.fill = { component: 'disclosure-card', version: '1.0.0', data: {
  purpose: 'Suggest books for the next visit',
  destination: 'Book suggestions service',
  route: ['Library relay', 'Book suggestions service'],
  retention: '30 days',
  fields: [
    { label: 'Age group', form: 'generalized', value: '30 to 39' },
    { label: 'Last loan', form: 'exact', value: 'The Night Garden' },
    { label: 'Member number', form: 'token' },
  ],
} };
```

### The data of the disclosure card

| Key | Value |
|---|---|
| `purpose` | Necessary. Why the request goes, 1 to 200 characters. It names the region. |
| `destination` | Necessary. Who gets the request, 1 to 120 characters. |
| `route` | Necessary. 1 to 6 hops in send order, each with a name of 1 to 120 characters. |
| `retention` | Optional. How long the destination keeps the data, 1 to 200 characters. With no value, the card shows `Retention: not stated`. |
| `contract_ref` | Optional. The name of the contract that the request follows, 1 to 120 characters. |
| `contract_locator` | Optional, with `contract_ref`. An `https:` address of 2000 characters maximum, with no user name. It opens only after a click. |
| `fields` | 1 to 50 fields, each with a `label`, a `form` and a `value`. `form` is `exact`, `generalized` or `token`. A `value` has 1 to 2000 characters. A `token` has no `value`, and each other form needs one. |
| `text` | The exact text that goes, 1 to 20000 characters. |
| `spans` | Optional, with `text`. 1 to 500 parts of the text that the application replaced, each with `start`, `end` and `form`. `start` and `end` count code points from 0, and `end` is after the part. The spans are in the order of the text and do not overlap. `form` is `generalized` or `token`. |

A fill gives exactly one of `fields` and `text`. The card refuses a text with a half of a surrogate pair. Each value shows as text.

### The decision

1. `actions` needs the keys `agree` and `decline`, each with a `tool` and optional fixed `arguments`, and no other key. A value that breaks a rule causes a `TypeError`. With no actions, the card has the state `disabled` and no buttons.
2. The element adds the argument `shown` to the two requests. It is the digest of the shown data. A binding that gives `shown` is refused. The API calculates the digest of the request that it will send, and it refuses a decision with a different digest.
3. The digest needs a secure context, which is HTTPS or localhost. Without it, the buttons stay unavailable, and the card says why.
4. Use `onAction(card, handler)` or `queueActions(card, queue)` on the card or on an ancestor. `Pending`, `Retry`, `Cancel` and the [freshness holds](../docs/contracts/freshness.md) follow the rules of [Actions](#actions). If a decision waits in the offline queue, the API must check it again when it comes.
5. The card shows `Agreed` or `Declined` only after a receipt with `ok: true`. A receipt with `ok: false` shows `Not done` with its message, and the person can decide again. `card.decision` gives `none`, `pending`, `agreed`, `declined` or `not_done`.
6. Each new fill and each new value of `actions` removes the decision from the card. The person must decide again. This also applies to a fill with the same data.
7. While a decision is pending, the card keeps the shown data until the receipt or the cancel. Then it shows the newest fill, with the result of the earlier decision as text. A refusal of a new fill also waits.
8. A session change removes the fill, the actions and the decision. The card does not show the fill again. Set the actions and a new fill for the next person.

### The digest of the disclosure card

`shown` is the SHA-256 of a JSON text in UTF-8, as 64 lowercase hexadecimal digits. The JSON text is an array with no space between its items. An optional value that the fill does not give is `null`.

```text
["mu-disclosure-card/1", purpose, destination, route, retention, contract_ref, contract_locator, "fields", [[label, form, value], ...]]
["mu-disclosure-card/1", purpose, destination, route, retention, contract_ref, contract_locator, "text", text, [[start, end, form], ...]]
```

With no `spans`, the last item is an empty array. The text has the form of `JSON.stringify`: it writes each character as it is, apart from `"`, `\` and the control characters U+0000 to U+001F. In Python, this function gives the same digest:

```python
import hashlib, json

def shown(data):
    if 'fields' in data:
        content = ['fields', [[item['label'], item['form'], item.get('value')] for item in data['fields']]]
    else:
        content = ['text', data['text'], [[span['start'], span['end'], span['form']] for span in data.get('spans', [])]]
    values = [data['purpose'], data['destination'], data['route'], *(data.get(key) for key in ('retention', 'contract_ref', 'contract_locator'))]
    text = json.dumps(['mu-disclosure-card/1', *values, *content], ensure_ascii=False, separators=(',', ':'))
    return hashlib.sha256(text.encode('utf-8')).hexdigest()
```

`tests/browser/disclosure-digests.json` has examples with their digests.

## Document block approval

Read `fillRevision` on `mu-rich-text` just after you set the fill and before you call the application's approval API. Pass that revision with the response to `setApprovals(list, revision)`. A missing or stale revision leaves the document and its current marks in place and sends `mu-refused`. A fill cannot set a mark. The kit only shows the state as text with an accessible name. The application decides and enforces each approval.

Each item gives a top-level `block` index that starts at zero and a `state` of `approved`, `pending` or `rejected`. Give `by` for the approver and `at` for the date and time in UTC if available. A block with no item has no mark. See the [rich text rules](../src/components/rich-text.md#approval-marks) and the [library newsletter](../examples/apps/newsletter.html).

## Approval queue

Set the actor of `mu-approval-queue` before you set its fill. Give the list a `label` and up to 20 `items`. Give each item a unique `id`, a `title` and a short `summary`. The element shows the title and summary as text.

After you set the fill, call `queue.bind(id, { approve, reject })` for each proposal that the application accepts. Each decision has an [action binding](#actions) with a `tool`, fixed `arguments` as needed and a required `confirm` step. Identify the target of the decision in the confirm message. The queue gives the labels of the two buttons. A proposal without bindings shows `Unavailable`.

Tab reaches the buttons. Enter or Space opens the confirm step and puts the focus on Cancel. Escape closes the step and puts the focus back on the same button. After confirmation, the other action of the proposal stays disabled while the request is pending. Other proposals stay available.

Use `onAction(queue, handler)` to send each request and return its receipt. An application that listens for `mu-action` directly can give the receipt to `queue.receipt(value)`. Each decision shows `Approved` or `Rejected` only after a matching receipt with `ok: true`. A failed receipt shows the reason and permits a new confirmed request. A retry after no receipt keeps the same key and gets a new request id.

Use the same id for a new fill of the same proposal. The row keeps its action state and focus while its displayed proposal values and actor stay the same. A change to a displayed proposal value removes the binding of each affected row. A change to the actor applies to all rows. When the queue removes a binding, it closes any open confirm step and shows `Unavailable` with both controls disabled. Call `bind()` again to enable them. A done row keeps its result until the binding is removed.

A pending row keeps its bound values until a receipt or cancel ends the decision. The queue then applies the current values for that id and removes the binding if any value differs. If the list label or actor changes while a decision is pending, the pending row shows its bound label or actor. A fill that omits a pending row keeps it through the end of the decision. The first later fill that omits the row removes it. An omitted row with only an open confirm step closes the step and goes away at once.

A refused fill hides the list and keeps pending rows and their keys. A receipt can still end a kept decision. The next valid fill uses the same row for the same id and applies the same rules for omitted rows. A polite status announces the result of a kept decision with its bound title, also during a refusal. See [Library research](../examples/apps/research.html).

## Comparison

Give `mu-comparison` a `title`, 2 to 4 different `choices`, the `base` choice and 1 to 20 `rows`. Each row has a `label` and one `comparison-cell` for each choice, in the order of the choices. These rules apply:

1. `base` names a choice. The kit marks its column with the text `Base`.
2. Each cell gives exactly one of `value` and `missing`. `missing` is the text of a value that is not known, for example `Not published`. The kit shows `Not known: <text>`, never zero or an empty cell.
3. A cell can give a `difference` from the base choice, with an optional `difference_label`. The page gives each difference as text. The kit calculates nothing. The cell of the base choice and a cell with `missing` have no difference.
4. `pick` can name one choice that the page recommends, with an optional `pick_reason`. The mark is the text `Recommended`, or `pick_label`, in the column heading and above the table. A comparison with no `pick` is also valid.
5. `value` and `difference` of a cell, `pick` and `pick_reason` can take a value that the page bound, as in [the adaptive screens guide](../docs/guides/adaptive.md#bind-a-checked-value). The kit shows the unit, the subject and the source of a bound value. With the key `bound` of a region, for example `{ "comparison-cell.value": ["plan-cost"] }`, a field takes only a bound value. The label of a cell is optional, and if it is given it is the label of its row. Thus a binding under a different row is refused.
6. The table has a column heading for each choice and a row heading for each row. When the component is 32rem wide or less, each row is a block and each value shows the name of its choice, with the marks `Base` and `Recommended` of that choice.

## Service status

Give `mu-service-status` a list of up to 24 services. Each service has a `label` and a `state` of `up`, `refused` or `unreachable`. Use `reason`, `checked`, `group` and `version` for optional text. Give the time of the last check in `checked`.

Move the pointer over a service or use Tab to read its details. Use Escape to close the details. Use Enter or Space to show the details again. The application checks the services and gives the component a new fill.

Keep the label and group of a service the same across fills. If two services have the same label and group, keep them in the same order. The component announces a change to the state of a service in the previous fill.

## Empty results and loading

Give `mu-empty-state` a `title` and short `text`. The title is a heading and names the group. To add a control, put a named button or link in the `action` slot and handle it in page code. The page can supply a live region if it needs to announce changes.

Give `mu-skeleton` a loading name in `label` and a whole number from one to six in `lines`. The status has one accessible name. The lines hold space for the content and stay out of the accessibility tree. Remove or hide the skeleton when the content is ready.

Give `mu-badge` a short `text` label and a `tone` of `neutral`, `info`, `success`, `warning` or `danger`. Use text that gives the meaning of the badge in each theme.

Give `mu-avatar` a `name`. The avatar takes the first letter of the first and last words that contain letters. It uses upper case when the letter has a single upper-case letter. If the name has no letter, the avatar shows a question mark. Assistive technology gets the full name. The fill accepts only the name.
