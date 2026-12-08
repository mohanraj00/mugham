# Composition tree, version 1

A model can compose a screen from declared components. The page sets the bounds in a surface declaration, and the kit checks the full fill against the declaration before it shows any part of it. [Decision 0014](../decisions/0014-composed-screens.md) gives the reasons.

The Arrange level is the first level with code: `surface` and `validateArrange` in [the kit helpers](../../src/kit.md), the check in `src/render/arrange.js`, the schema [arrange-v1.schema.json](arrange-v1.schema.json) and the conformance cases in `conformance/v1/arrange/`. The sections "Arrange", "The surface declaration", "The checks of an arrange fill" and "The meaning of a bound value" give its rules. The other sections give the rules of the later steps. They are a draft, and each item in them can change.

## Levels

| Level | What the model gives | Status |
|---|---|---|
| Fill | The data of one component that page code placed. This is the current form, and it does not change. | Stable |
| Arrange | For one region that the page declared, an ordered list of fills of permitted components. | Release 1.2.0 (#277) |
| Compose | A nested tree of layout parts and components. | Draft, after a release with Arrange |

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

The page declares a surface in code, with `surface(root, { regions, actions, actor, values })`:

| Key | Value |
|---|---|
| `regions` | A list of 1 to 20 regions. Necessary. |
| `actions` | An object. Each key is an action id, a lowercase name of 1 to 40 characters, and each value is an action binding (`tool`, `label` and the other keys of a binding). 40 actions at most. Optional. |
| `actor` | The trusted actor of the model, with its `type`, `id` and optional `name`. Necessary if a permitted component declares an authorship slot. |
| `values` | An object. Each key is a binding name, and each value is a value that the page checked (see "The meaning of a bound value"). 100 values at most. Optional, and experimental in release 1.3. |

A region has these keys:

| Key | Value |
|---|---|
| `name` | A lowercase name of 1 to 40 characters, for example `answer`. Each region has a different name. |
| `allow` | The list of the permitted components. Each must have a contract in the registry with `ai_content: true`, or be `action-button`. A different component with no model content, for example `steps`, `badge` or `empty-state`, shows its text as content of the page with no actor, so a model cannot arrange it. |
| `max` | The maximum number of items, an integer from 1 to 20. |
| `width` | The declared width of the region: `narrow`, `medium` or `wide`. Optional. The rule `grid-columns` of the [composition rules](composition.md) reads it. |
| `bound` | An object that maps `<component>.<field>` to a list of 1 to 20 meanings, for example `{ "fact.value": ["amount-due"] }`. In this region, the field takes only a bound value with one of these meanings. It needs `values`. Optional, and experimental in release 1.3. |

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

## The surface policy of Compose (draft)

For Compose, the policy also gives the maximum depth of the tree, the maximum number of nodes, the permitted children of each layout part, the fixed regions and the fallback view. A tree for Compose has a root node. A node has the keys `component`, `data`, `children` and `view`. A field value can be a reference to a value, a data source or an action that the page bound:

| Value | Meaning |
|---|---|
| `{ "bind": "<name>" }` | A value that the page bound in code. The kit shows the full binding: the value, its label, its unit, its subject and its citation. |
| `{ "source": "<name>", "columns": ["<column>", ...] }` | A data source that the page bound in code, and the columns to show. The tree does not copy the rows. |

A tree cannot hide, move or replace a fixed region. A tree has no pixel value and no color. The [composition rules](composition.md) apply to each node, and the optional key `width` of the policy gives the declared width.

## The meaning of a bound value

This section applies to Arrange from release 1.3. The keys `values`, `bound`, `bind` and `model_text` are experimental.

The page binds each checked value with its label, its meaning, its unit and its subject, and with its citation where one applies. A fill names the binding as `{ "bind": "<name>" }`. The kit shows that binding as one unit, from a frozen copy. A fill cannot place the value alone under a different label. [The adaptive screens guide](../guides/adaptive.md#bind-a-checked-value) gives the keys and the limits of a binding.

A contract field declares with `bind` that it takes a bound value, and with `model_text: false` that it takes no model text ([the contract format](../../catalog/schema/README.md#model-text-and-bound-values)). In the kit catalog, only `fact.value` declares `bind`. The meanings that a field accepts come from the `bound` map of the region, else from the contract. The kit refuses the full fill if one of these is true:

| Condition | Code |
|---|---|
| The field takes only a bound value, and the fill gives text. | `model-text-not-allowed` |
| The page did not bind a value with the name. | `unknown-binding` |
| The meaning of the binding is not in the list of the field, or the field has no list. | `meaning-mismatch` |
| The fill gives a label beside the binding that is not the label of the binding. An absent label is valid. | `label-mismatch` |
| The bind object has a key other than `bind`. | `unknown-field` |
| The field takes no bound value, and the fill gives a bind object. | `type-mismatch` |

Example: a page binds `fee_before_waiver` with the label "Fee before waiver" and the meaning `fee-before-waiver`. The kit refuses that binding in a field that accepts only `amount-due`.

Two bindings can have the same meaning, for example the amount due of two loans. The kit cannot know which loan the text of a card names. Thus if two or more bindings have the same meaning, the page sets `subject` on each, and the kit always shows the subject with the value.

In a surface with `values`, a card shows the caption "Model text" before its summary, its status, its collapsed summary and each fact that is not bound. A bound value has no caption. This also applies to each card that a fill puts in a `card-grid`. A surface with no `values` shows no caption.

The bound values of a surface do not change. For a new value, the page calls `surface()` again. The page owns the correctness of each value and the access check before it binds the value.

## View operations

A component declares a closed list of view operations on a bound source: `sort`, `filter`, `group`, `expand` and `page` (mohanraj00/mugham#278). A `tabs` fill names its start tab in the field `selected`, and the person then selects a tab with no model call. A tree can set the start state of each declared operation. A person can then change the state with the controls of the component.

`table`, `data-grid`, `chart` and `card-grid` declare `sort`, `filter` and `page`. `table` and `data-grid` also declare `group` and `expand`. Only a source with a key column permits `expand`. [The adaptive screens guide](../guides/adaptive.md#bind-a-data-source) gives the fill field `source` and the controls. A view operation only narrows or orders the rows that the page resolved. It never reads rows that the page did not resolve. The page checks the access of the person when it resolves a source.

The fill check refuses text that looks like an expression, a formula or a function name in source names, column names, filter values, sort settings and operation names. The view compares the literal row key in `expand.key` and the literal values in `group.collapsed` only with the resolved rows.

## Actions and follow-ups

An action runs only after a person selects its control. It shows `Done` only after its receipt.

A follow-up is a page-bound action that sends a message from the person to the agent (mohanraj00/mugham#279). The event gives the reference of the component and the row. The model does not write the message. The application checks the access of the person to that row before it sends the message.

## Replay

The message keeps the tree, the version of each bound source and the producer record ([envelope](envelope.md), "The producer record"). The same tree, source versions and producer record give the same screen. [Replay](replay.md) gives the record and the read-only render.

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
