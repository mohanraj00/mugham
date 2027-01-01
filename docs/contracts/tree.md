# Composition tree, version 1

A model can compose a screen from declared components. The page sets the bounds in a surface declaration, and the kit checks the full fill against the declaration before it shows any part of it. [Decision 0014](../decisions/0014-composed-screens.md) gives the reasons.

Two levels compose a screen. [The kit helpers](../../src/kit.md) give their functions:

- **Arrange:** `surface` and `validateArrange`, the check in `src/render/arrange.js`, the schema [arrange-v1.schema.json](arrange-v1.schema.json) and the conformance cases in `conformance/v1/arrange/`. The sections "Arrange", "The surface declaration" and "The checks of an arrange fill" give its rules.
- **Compose:** `surface.compose` and `validateCompose`, the check in `src/render/compose.js`, the schema [compose-v1.schema.json](compose-v1.schema.json) and the conformance cases in `conformance/v1/compose/`. The section "Compose" gives its rules.

The section "The meaning of a bound value" applies to the two levels. The section "Replay" is a draft and can change.

## Levels

| Level | What the model gives | Status |
|---|---|---|
| Fill | The data of one component that page code placed. This is the current form, and it does not change. | Stable |
| Arrange | For one region that the page declared, an ordered list of fills of permitted components. | Release 1.2.0 (#277) |
| Compose | For one area that the page declared, a nested tree of layout parts and permitted components. | Experimental, release 1.3 (#315) |

## Arrange

An arrange fill is a JSON object with these keys. The kit refuses each other key.

| Key | Value |
|---|---|
| `arrange` | The name of a region that the page declared. Necessary. |
| `items` | A list of 1 to `max` items, in the order that the region shows them. `max` comes from the region. Necessary. |

An item is a fill of a component, with the keys `component`, `version`, `data` and the optional slot `citation` (the [contracts guide](../guides/contracts.md) gives the fill). An item can also have the key `action`:

| Key | Value |
|---|---|
| `action` | The id of an action that the page bound in the surface declaration. Necessary for an item of an action component: `action-button`, `editable-form`, `form-card`, `data-grid` or `upload`. Not permitted for an item of a different component, or for a `data-grid` with a `source`, which is read-only. |

An item has no `authorship` slot. The page gives the actor of the surface, and the kit puts it in each item that declares the slot. A model cannot set the actor.

An arrange fill never carries an expression, a formula, a script, a function, markup or a style. A value of model text shows only as text.

## The surface declaration

The page declares a surface in code, with `surface(root, { regions, actions, actor, values })`. The section [Compose](#compose) gives the keys `compose`, `fixed` and `sources`:

| Key | Value |
|---|---|
| `regions` | A list of 1 to 20 regions. Necessary, if the declaration has no `compose`. |
| `actions` | An object. Each key is an action id, a lowercase name of 1 to 40 characters, and each value is an action binding (`tool`, `label` and the other keys of a binding). 40 actions at most. Optional. |
| `actor` | The trusted actor of the model, with its `type`, `id` and optional `name`. Necessary if a permitted component declares an authorship slot. |
| `values` | An object. Each key is a binding name, and each value is a value that the page checked (see "The meaning of a bound value"). 100 values at most. Optional. |

A region has these keys:

| Key | Value |
|---|---|
| `name` | A lowercase name of 1 to 40 characters, for example `answer`. Each region has a different name. |
| `allow` | The list of the permitted components. Each must have a contract in the registry with `ai_content: true`, or be `action-button`. A different component with no model content, for example `steps`, `badge` or `empty-state`, shows its text as content of the page with no actor, so a model cannot arrange it. |
| `max` | The maximum number of items, an integer from 1 to 20. |
| `width` | The declared width of the region: `narrow`, `medium` or `wide`. Optional. The rule `grid-columns` of the [composition rules](composition.md) reads it. |
| `bound` | An object that maps `<component>.<field>` to a list of 1 to 20 meanings, for example `{ "fact.value": ["amount-due"] }`. In this region, the field takes only a bound value with one of these meanings. It needs `values`. Optional. |

Each region is one element below `root` with the attribute `data-mu-region` and the name of the region. The children of that element are the default content of the page. An invalid declaration, a region with no element or with more than one element, or a region element that holds another element with `data-mu-region` causes a `TypeError`. A fill of a region removes its earlier content, so a fill of an outer region would remove an inner region from the page. The kit keeps a copy of the declaration, so a later change of the page object does not change the bounds.

## The checks of an arrange fill

`surface.arrange(value)` and `validateArrange(value, declaration)` check the full fill before the kit shows any item. The fill is refused if one of these is true:

- The fill is not an object, or it has a key that is not in this contract.
- `arrange` is missing or does not name a declared region.
- `items` is missing, is empty or has more items than the `max` of the region.
- An item names a component that the region does not permit.
- An item sets the `authorship` slot.
- An item is not a valid fill of its contract, with the actor of the page in its authorship slot.
- An item breaks a rule of "The meaning of a bound value".
- An item of an action component has no `action`, or names an action id that the page did not bind.
- An item of a `data-grid` with a `source` names an action. Such a grid is read-only.
- An item of a component that takes no action has an `action`.
- The binding of the `action` of an item has a key that the component of the item does not use. For example, a form binding with `editable` fields, or an upload binding with `accept`, cannot go on an `action-button`. The kit has one list of the binding keys of each action component, and the binding check of each component reads the same list.
- Two items name the same operation: the same action id, or two action ids that the page bound to one tool and the same arguments. One operation has one element, because two elements have two idempotency keys.
- The label of an action item is not equal to the label of its bound action: `label` of `action-button` and `upload`, and `submit_label` of `editable-form` and `form-card`.
- An `action-button` item gives a `description` that is not the description of its binding, or gives no description when the binding has one. An action button has no model content, so the binding must fix each visible text of it.
- An item, or the items of the region as one group, break a [composition rule](composition.md): `one-primary`, `heading-order`, `empty-section` or `grid-columns`. The error ends with `(rule <code>)`.
- `surface.arrange` only: the element of an item refuses its fill for a rule of its component, for example an `editable-form` with a `title` that is not the title of its binding. `validateArrange` has no page, so it cannot find this error.
- `surface.arrange` only: a newer `surface()` is over the same root or over the same region element. Only the newest surface arranges a region, so a late model response for an older surface cannot bring back an older binding.
- `surface.arrange` only: the region element is not below `root`, or it does not have the name of the region now. For example, page code moved it below the root of another surface.
- `surface.arrange` only: the region has an action element that is pending or waits for a confirm step, at any depth, and the fill does not keep it.
- `surface.arrange` only: a new action item has the tool and the bound arguments of an element below `root` that stays on the page: an element in another region, or page content outside the nodes that the fill removes. The page binding is the one owner of its action.

A refused fill gives a list of errors. Each error starts with its path, for example `items[1].data.value: a required field is missing`. [The composition contract](composition.md#validation-error-codes) lists the stable error codes.

If the fill is valid, the kit puts the items in the region in their order, in place of the earlier content. The kit fills the new elements in a container that is not on the page, so the earlier content stays on the page during the checks, and no event of a refused element reaches the page. Each item of an action component gets its bound action. If the fill is refused, the region keeps its earlier content: the content of the last valid fill, or the default content of the page before the first valid fill. The kit never shows a part of a refused fill.

An element of an earlier arrange fill stays the same node if the new fill has the same item: the same component, the same fill and the same action id. The item uses the version rule of the fill check: from major version 1, two versions with the same major and minor version are the same, and the patch number does not count. Thus it keeps the state that a person or the page gave it, in each state of the element: the idempotency key of an action, an open confirm step, a receipt, the values that a receipt of a data grid confirmed, or a collapsed card. A second press then cannot send the same action again. An element of a changed item is a new node with its own state. Only the surface that made an element keeps it. If the page calls `surface()` again over the same root, the new surface makes new nodes, because it can bind an action id to a different binding or actor.

A busy action element stays on the page until its action ends. A busy action element is pending or waits for a confirm step. Only a control that the kit made counts: an element of the kit with a fill, or an element in the shadow root of such an element. A `data-state` attribute in page markup does not count. The kit reads each node that the fill does not keep, at each depth and in each open shadow root: the default content of the page, an arranged element and each element that the page put in them. If one of these nodes has a busy action element, the kit refuses the fill. A busy action element in a kept node stays with that node. The kit removes the other content that the fill does not keep, with the input that a person did not send. Thus put content that a person edits outside a region, or keep it in the next fill.

## Compose

This section applies from release 1.3. The keys `compose`, `fixed` and `sources`, the functions `surface.compose` and `validateCompose` and the schema are experimental. The error codes are stable.

A compose fill is a JSON object with these keys. The kit refuses each other key.

| Key | Value |
|---|---|
| `compose` | The name of an area that the page declared. Necessary. |
| `root` | The root node of the tree. Necessary. |

A node is an item of "Arrange" with one more key, `children`:

| Key | Value |
|---|---|
| `component`, `version`, `data`, `slots` | The fill of the component, with the optional slot `citation`. A node has no `authorship` slot, because the page gives the actor. |
| `action` | The id of a bound action, with the same rules as in an arrange fill. |
| `children` | A list of nodes. Necessary for a layout part, and not permitted for a different component. |

A field value is model text, a bound value `{ "bind": "<name>" }` or a source `{ "source": "<name>", "columns": [...], "view": {...} }`, as the contract of the component permits. The start state of a view is in the source value. The start tab is in the field `selected` of `tabs`. A node has no key for a view, a style, a size in pixels or a color.

### The layout parts

A layout part is `stack`, `grid` or `tabs`. Only a layout part has children. Each different node is a leaf.

| Layout part | Children |
|---|---|
| `stack`, `grid` | 1 to 20 nodes, in the order that the part shows them. |
| `tabs` | One node for each entry of `data.tabs`, in the same order. For a tab with more content, use a `stack` as its child. |

A leaf must have a contract with `ai_content: true`, or be `action-button`. A contract with no element of its own cannot be a node, because a different component shows it. For example, a `fact` stays in the field `facts` of a `card`. If `allow` has such a name, `surface()` causes a `TypeError` that names the fields for it.

In a surface with `values`, a `stack` and a `grid` show their label as a caption with the mark "Model text". The `tabs` part shows one such mark before the tab list, because the tab labels are model text. In a surface with no `values`, these parts show no mark, and the label of a `stack` or a `grid` is only its accessible name. A label takes no bound value.

### The areas of a page

The surface declaration has three more keys for Compose. With `compose`, the key `regions` is optional.

| Key | Value |
|---|---|
| `compose` | A list of 1 to 10 areas. |
| `fixed` | A list of 1 to 10 names of fixed regions. It needs `compose`. Optional. |
| `sources` | An object. Each key is the name of a source that a tree can name, and each value is the list of 1 to 64 columns that a tree can name. 20 sources at most. It needs `compose`. Optional. |

`actions`, `actor` and `values` are the same keys as for Arrange. `sources` applies only to a compose tree. It gives names, not rows. The page binds the rows with `bindSource`.

An area has these keys:

| Key | Value |
|---|---|
| `name` | A lowercase name of 1 to 40 characters. Each region, area and fixed region has a different name. |
| `allow` | The list of the permitted components: layout parts and leaves. |
| `children` | An object. Each key is a layout part of `allow`, and each value is the list of its permitted children. Each child is also in `allow`. Necessary for each layout part of `allow`. |
| `max_depth` | The maximum depth of the tree, an integer from 1 to 6. The root has the depth 1. |
| `max_nodes` | The maximum number of nodes, an integer from 1 to 60. |
| `width` | The declared width, as for a region. Optional. |
| `bound` | The fields that take only a bound value, as for a region. It applies to each node and to each nested fill. Optional. |

Each area is one element below `root` with the attribute `data-mu-region` and the name of the area. The children of that element are the fallback view of the page.

The depth of the tree and the depth of a fill are two separate limits. A fill in a node, for example a `fact` in a `card`, is not a node. It does not count for `max_depth` or `max_nodes`. It keeps the limit of 8 levels of each fill.

### Fixed regions

A fixed region is page content that no tree can hide, move or replace, for example the sources of an answer. It is one element below `root` with the attribute `data-mu-fixed` and its name. A fixed region is not in a region or an area, and it does not hold one. Else `surface()` causes a `TypeError`.

A tree changes only the children of its area. Thus each fixed region keeps its nodes after a valid tree and after a refused tree. If page code moves or removes a fixed region, `surface.compose` refuses each tree until the element is in its place.

### The checks of a compose tree

`surface.compose(value)` and `validateCompose(value, declaration)` check the full tree before the kit shows any node. Each gives a list of errors `{ path, code, message }`, as `checkFill` does. An example of a path is `root.children[1].data.source.columns[0]`. An empty list means that the tree is valid. The kit first checks the keys, the area and the two limits. The walk stops at the limits, so a very large tree gets its error quickly. Then the kit checks each node.

| Condition | Code |
|---|---|
| The fill, a node or `children` has a different type. | `type-mismatch` |
| The fill or a node has a key that is not in this contract. | `unknown-field` |
| `compose`, `root` or the `children` of a layout part is missing. | `missing-required` |
| `compose` names no declared area. | `unknown-area` |
| `compose` names a fixed region. | `fixed-region` |
| The tree is deeper than `max_depth`. | `too-deep` |
| The tree has more nodes than `max_nodes`, or a layout part has more than 20 children. | `too-many` |
| The area does not permit the component. | `not-allowed-value` |
| The layout part does not permit the child, or a leaf has `children`. | `child-not-permitted` |
| A `stack` or a `grid` has no child. | `empty-section` |
| `tabs` does not have one child for each tab. | `count-mismatch` |
| A source value names a source that the page did not declare. | `unknown-source` |
| A source value names a column that the page did not declare for the source, also in `view`. | `unknown-column` |
| A node breaks a rule of an arrange item: its fill, its actor, its action, its bound values or a composition rule. | The code of that rule |
| The tree has more than one primary action. | `one-primary` |

`surface.compose` also needs the page. It refuses a valid tree for these conditions:

| Condition | Code |
|---|---|
| The tree does not belong to the current session, or the `values` of the surface belong to an earlier session. | `late-result` |
| A newer `surface()` is over the same root or the same area element. | `late-result` |
| The area or a fixed region is not in its place. | `page-state` |
| The area has a pending action or an open confirm step, and the tree does not keep it or moves it to a new place. | `page-state` |
| A source that the tree names is not bound at or above the area, its binding does not have a column that the tree names, or its bound rows belong to an earlier session. | `page-state` |
| The start view of a source does not agree with the type of a bound column. | The code of the rule of the view |
| An element that stays on the page already has the operation of a new action node. | `duplicate-value` |
| The element of a node refuses its fill for a rule of its component, for example a chart with a text column as a series. The same code applies to a follow-up that the page did not bind at or above the area. | `not-allowed-value` |

The kit checks the sources and the follow-ups from the place of the area, before it makes an element. Thus bind each source and each follow-up before you show a tree. The fetch of a source starts after the tree shows. If the fetch fails, or if its rows are not valid, only that component shows a refusal, and the tree stays.

Discard a tree with `late-result`. A tree with `page-state` can be valid later, for example after the action ends or after the page binds the source. A model cannot correct these two errors, so `correction` gives no line for them.

### What the area shows

If the tree is valid, the root takes the place of the earlier content of the area. If the tree is refused, the area keeps its earlier content: the last valid tree, or the fallback view before the first valid tree. The kit never shows a part of a refused tree. The kit fills the new elements before the last page check, so an image with a permitted address can load although the kit then refuses the tree.

A node keeps its element, and thus its state, if the earlier tree of the same surface has the same node at the same path. The same node has the same component, fill and action id. The children of a layout part do not count, so a kept `stack` can get new children, and a kept `tabs` keeps the tab that the person selected. The name of a bound value counts, not the value.

A node with an action also keeps its element at a different path. A new element would have a new idempotency key, and a person could then send a completed action again.

## The meaning of a bound value

This section applies to Arrange and Compose from release 1.3. The keys `values`, `bound`, `bind` and `model_text` are stable from the next release for a fill and for Arrange. Compose and `updateValues` are experimental.

The page binds each checked value with its label, its meaning, its unit and its subject, and with its citation where one applies. A fill names the binding as `{ "bind": "<name>" }`. The kit shows that binding as one unit, from a frozen copy. A fill cannot place the value alone under a different label. [The adaptive screens guide](../guides/adaptive.md#bind-a-checked-value) gives the keys and the limits of a binding.

A contract field declares with `bind` that it takes a bound value, and with `model_text: false` that it takes no model text ([the contract format](../../catalog/schema/README.md#model-text-and-bound-values)). [The catalog README](../../catalog/README.md#bind-points) lists the fields of the kit that declare `bind`. The meanings that a field accepts come from the `bound` map of the region or the area, else from the contract. The kit refuses the full fill if one of these is true:

| Condition | Code |
|---|---|
| The field takes only a bound value, and the fill gives text. | `model-text-not-allowed` |
| The page did not bind a value with the name. | `unknown-binding` |
| The meaning of the binding is not in the list of the field, or the field has no list. | `meaning-mismatch` |
| The fill gives a label beside the binding that is not the label of the binding. An absent label is valid. For a cell of a grid: the label of its column is not the label of the binding. | `label-mismatch` |
| The bind object has a key other than `bind`. | `unknown-field` |
| The field takes no bound value, and the fill gives a bind object. This is also true for each field in a repeated group, because the group has no place for the subject and the source of a value. | `type-mismatch` |

Example: a page binds `fee_before_waiver` with the label "Fee before waiver" and the meaning `fee-before-waiver`. The kit refuses that binding in a field that accepts only `amount-due`.

Two bindings can have the same meaning, for example the amount due of two loans. The kit cannot know which loan the text of a card names. Thus if two or more bindings have the same meaning, the page sets `subject` on each, and the kit always shows the subject with the value.

In a surface with `values`, a card shows the caption "Model text" before its summary, its status, its collapsed summary and each fact that is not bound. A bound value has no caption. This also applies to each card that a fill puts in a `card-grid`. A surface with no `values` shows no caption. A form and a grid show no caption.

The page owns the correctness of each value and the access check before it binds the value.

### A bound value in a form or a grid

These rules apply to the bind points of the form fields and the grid cells:

1. **The value.** The field gets [the typed value of the binding](../../catalog/schema/README.md#typed-bound-values), and the label of the binding. The control and the request use it as each other value.
2. **The unit and the subject** always show next to the control, in the guardrail parts `unit` and `subject`. Thus the person knows the unit of a new value.
3. **The source kind and the citation** are about the value of the page. They show only while the control shows that value. If the person restores the value, they show again. After a receipt or an `update()` gives a different value, they do not show until the page gives a new binding. A cell shows the name of the source as text, with no `Open source` button, because a cell has one Tab stop.
4. **The description** of the control for a screen reader has the same texts.
5. **The edit.** A typed edit of a value of the binding has the name of the binding in the key `binding`. Its `old_value` is the typed value. A field with no edit type has no edit in the request, so the request does not name its binding.
6. **The binding of the action.** A bound value and the action binding are independent. The form still checks its title, its labels and its fields against the action binding.

### The update of a bound value

A mounted surface shows new bound values after `surface.updateValues(values, sequence)`. An element of `mount()` with the option `values` has the same function: `element.updateValues(values, sequence)`. The map `values` goes from the binding name to the full new binding. A name that is not in the map keeps its binding.

1. `sequence` has the rules of [the update of a form](../../catalog/README.md#updates-of-a-mounted-form): it is a safe integer of 1 or more, and a late update changes nothing and returns no error. It belongs to the surface or to the mounted element for its full life.
2. The call returns a list of errors. With an error, nothing changes and the sequence stays.
3. Each name must already have a binding. For a new name, the page calls `surface()` again.
4. The checks of a binding apply again, and the check of the meaning also. If a mounted field does not accept the meaning of the new binding, the kit refuses the full update. Two bindings never change places because of a new meaning.
5. Each mounted element that shows a changed binding shows the new value. It stays the same element, and its focus and its collapsed state stay. Each later arrange or compose fill uses the new values.
6. A surface that a newer surface replaced, or whose values belong to an earlier session, refuses the update. An element with a pending action or an open confirm step that shows a changed binding also refuses it. Give the update again after the action ends.

7. In a form, a form card and a grid, the update follows rules 4 to 8 of [the update of a form](../../catalog/README.md#updates-of-a-mounted-form), so each edit that a person started stays. A field with a changed value has no revision token until the page gives one with a new action binding or with `update()`. A field with the same value keeps its token. The label of a bound value in such an element cannot change, and the kit refuses an update that changes it.
8. A single field of `mount()` shows the new value, and an edit in it is lost. Put a field in a form to keep the edit.

The `fill` of an element names the binding, so it does not change.

## View operations

A component declares a closed list of view operations on a bound source: `sort`, `filter`, `group`, `expand` and `page` (mohanraj00/mugham#278). A `tabs` fill names its start tab in the field `selected`, and the person then selects a tab with no model call. A tree can set the start state of each declared operation. A person can then change the state with the controls of the component.

`table`, `data-grid`, `chart` and `card-grid` declare `sort`, `filter` and `page`. `table` and `data-grid` also declare `group` and `expand`. Only a source with a key column permits `expand`. [The adaptive screens guide](../guides/adaptive.md#bind-a-data-source) gives the fill field `source` and the controls. A view operation only narrows or orders the rows that the page resolved. It never reads rows that the page did not resolve. The page checks the access of the person when it resolves a source.

The fill check refuses text that looks like an expression, a formula or a function name in source names, column names, filter values, sort settings and operation names. The view compares the literal row key in `expand.key` and the literal values in `group.collapsed` only with the resolved rows.

## Actions and follow-ups

An action runs only after a person selects its control. It shows `Done` only after its receipt.

A follow-up is a page-bound action that sends a message from the person to the agent (mohanraj00/mugham#279). The event gives the reference of the component and the row. The model does not write the message. The application checks the access of the person to that row before it sends the message.

## Replay

The message keeps the tree, the version of each bound source and the producer record ([envelope](envelope.md), "The producer record"). The same tree, source versions and producer record give the same screen. [Replay](replay.md) gives the record and the read-only render. The record of a composed area keeps the tree with no action id (mohanraj00/mugham#330).

## A session change

The page can tell the thread that the person or the tenant changed, or that the person signed out. The thread then discards each pending source result, each pending snapshot and each pending replay of the old session. Before the thread shows or keeps a late result, it checks that the result belongs to the current session.

## Example

A synthetic library desk page declares the region `answer`. It permits `card`, `table` and `editable-form`, with 4 items at most, and it binds the action `renew-due`:

```js
const desk = surface(document.querySelector('main'), {
  regions: [{ name: 'answer', allow: ['card', 'table', 'editable-form'], max: 4 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans', title: 'Renew the due loans',
    arguments: { due: 'this-week' }, editable: { note: 'Note to the desk' } } },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
});
```

For "How do I renew a loan?", the model gives one `card` item:

```json
{
  "arrange": "answer",
  "items": [
    {
      "component": "card",
      "version": "1.0.0",
      "data": {
        "title": "Renew a loan",
        "facts": [
          { "component": "fact", "version": "1.0.0", "data": { "label": "Step 1", "value": "Find the loan in your account." } },
          { "component": "fact", "version": "1.0.0", "data": { "label": "Step 2", "value": "Select Renew." } }
        ]
      }
    }
  ]
}
```

`desk.arrange(value)` gives an empty list and shows the card, with the desk helper as its author. A fill with a `badge` item gives `items[0].component: the region answer does not permit badge`, and the region keeps the card. The [arrange example](../../examples/screens/arranged-answers.html) gives two questions with two arrangements.

For Compose, a synthetic loan page declares the area `answer` with two layout parts, the source `payments` and the fixed region `sources`:

```js
const desk = surface(document.querySelector('main'), {
  compose: [{ name: 'answer', allow: ['stack', 'tabs', 'card', 'table', 'chart'],
    children: { stack: ['tabs', 'card'], tabs: ['table', 'chart'] }, max_depth: 3, max_nodes: 10 }],
  fixed: ['sources'],
  sources: { payments: ['due', 'amount'] },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
});
```

For "How do the payments change?", the model gives a card and two views of one source:

```json
{
  "compose": "answer",
  "root": {
    "component": "stack", "version": "1.1.0", "data": { "label": "Payments of the loan" },
    "children": [
      { "component": "card", "version": "1.0.0", "data": { "title": "Four payments in 2026" } },
      {
        "component": "tabs", "version": "1.1.0",
        "data": { "label": "Views", "tabs": [{ "name": "rows", "label": "Rows" }, { "name": "chart", "label": "Chart" }] },
        "children": [
          { "component": "table", "version": "1.0.0", "data": { "label": "Payments", "columns": ["Due", "Amount"],
            "source": { "source": "payments", "columns": ["due", "amount"], "view": { "sort": { "column": "due", "order": "ascending" } } } } },
          { "component": "chart", "version": "1.0.0", "data": { "title": "Payments by due date", "type": "bar", "units": "EUR", "x_label": "Due date", "y_label": "Amount",
            "labels": ["Amount"], "source": { "source": "payments", "columns": ["due", "amount"] } } }
        ]
      }
    ]
  }
}
```

A tree with the column `payer` gives the code `unknown-column`, and a tree with a `table` as a child of the `stack` gives `child-not-permitted`. The [compose example](../../examples/screens/composed-answer.html) shows bound values, an action and a refused tree.
