# Composition tree, version 1

A model can compose a screen from declared components. The page sets the bounds in a surface declaration, and the kit checks the full fill against the declaration before it shows any part of it. [Decision 0014](../decisions/0014-composed-screens.md) gives the reasons.

The Arrange level is the first level with code: `surface` and `validateArrange` in [the kit helpers](../../src/kit.md), the check in `src/render/arrange.js`, the schema [arrange-v1.schema.json](arrange-v1.schema.json) and the conformance cases in `conformance/v1/arrange/`. The sections "Arrange", "The surface declaration" and "The checks of an arrange fill" give its rules. The other sections give the rules of the later steps. They are a draft, and each item in them can change.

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
| `action` | The id of an action that the page bound in the surface declaration. Necessary for an item of an action component: `action-button`, `editable-form`, `form-card`, `data-grid` or `upload`. Not permitted for an item of a different component. |

An item has no `authorship` slot. The page gives the actor of the surface, and the kit puts it in each item that declares the slot. A model cannot set the actor.

An arrange fill never carries an expression, a formula, a script, a function, markup or a style. A value of model text shows only as text.

## The surface declaration

The page declares a surface in code, with `surface(root, { regions, actions, actor })`:

| Key | Value |
|---|---|
| `regions` | A list of 1 to 20 regions. Necessary. |
| `actions` | An object. Each key is an action id, a lowercase name of 1 to 40 characters, and each value is an action binding (`tool`, `label` and the other keys of a binding). 40 actions at most. Optional. |
| `actor` | The trusted actor of the model, with its `type`, `id` and optional `name`. Necessary if a permitted component declares an authorship slot. |

A region has these keys:

| Key | Value |
|---|---|
| `name` | A lowercase name of 1 to 40 characters, for example `answer`. Each region has a different name. |
| `allow` | The list of the permitted components, each with a contract in the registry. |
| `max` | The maximum number of items, an integer from 1 to 20. |

Each region is one element below `root` with the attribute `data-mu-region` and the name of the region. The children of that element are the default content of the page. An invalid declaration, or a region with no element or with more than one element, causes a `TypeError`. The kit keeps a copy of the declaration, so a later change of the page object does not change the bounds.

## The checks of an arrange fill

`surface.arrange(value)` and `validateArrange(value, declaration)` check the full fill before the kit shows any item. The fill is refused if one of these is true:

- The fill is not an object, or it has a key that is not in this contract.
- `arrange` is missing or does not name a declared region.
- `items` is missing, is empty or has more items than the `max` of the region.
- An item names a component that the region does not permit.
- An item sets the `authorship` slot.
- An item is not a valid fill of its contract, with the actor of the page in its authorship slot.
- An item of an action component has no `action`, or names an action id that the page did not bind.
- An item of a component that takes no action has an `action`.
- The `label` of an `action-button` item is not equal to the label of its bound action.

A refused fill gives a list of errors. Each error starts with its path, for example `items[1].data.value: a required field is missing`. Stable error codes come later (mohanraj00/mugham#272).

If the fill is valid, the kit puts the items in the region in their order, in place of the earlier content. Each item of an action component gets its bound action. If the fill is refused, the region keeps its earlier content: the content of the last valid fill, or the default content of the page before the first valid fill. The kit never shows a part of a refused fill.

## The surface policy of Compose (draft)

For Compose, the policy also gives the maximum depth of the tree, the maximum number of nodes, the permitted children of each layout part, the fixed regions and the fallback view. A tree for Compose has a root node. A node has the keys `component`, `data`, `children` and `view`. A field value can be a reference to a value, a data source or an action that the page bound:

| Value | Meaning |
|---|---|
| `{ "bind": "<name>" }` | A value that the page bound in code. The kit shows the full binding: the value, its label, its unit, its subject and its citation. |
| `{ "source": "<name>", "columns": ["<column>", ...] }` | A data source that the page bound in code, and the columns to show. The tree does not copy the rows. |

A tree cannot hide, move or replace a fixed region. A tree has no pixel value and no color.

## The meaning of a bound value

The page binds each checked value with its label, its unit and its subject, and with its citation where one applies. A tree places that binding as one unit. It cannot place the value alone under a different label. Each component field declares the meaning that it accepts.

Example: a page binds `fee_before_waiver` with the label "Fee before waiver". The kit refuses that binding in a field that expects "Amount due".

## View operations

A component declares a closed list of view operations on a bound source: `tab`, `sort`, `filter`, `group`, `expand` and `page` (mohanraj00/mugham#278). A tree can set the start state of each declared operation. A person can then change the state with the controls of the component.

A view operation only narrows or orders the rows that the page resolved. It never reads rows that the page did not resolve. The page checks the access of the person when it resolves a source.

## Actions and follow-ups

An action runs only after a person selects its control. It shows `Done` only after its receipt.

A follow-up is a page-bound action that sends a message from the person to the agent (mohanraj00/mugham#279). The event gives the reference of the component and the row. The model does not write the message. The application checks the access of the person to that row before it sends the message.

## Replay

The message keeps the tree, the version of each bound source and the producer record ([envelope](envelope.md), "The producer record"). The same tree, source versions and producer record give the same screen.

## A session change

The page can tell the thread that the person or the tenant changed, or that the person signed out. The thread then discards each pending source result, each pending snapshot and each pending replay of the old session. Before the thread shows or keeps a late result, it checks that the result belongs to the current session.

## Example

A synthetic library desk page declares the region `answer`. It permits `card`, `data-grid`, `chart` and `steps`, with 4 items at most, and it binds the action `renew-all`:

```js
const desk = surface(document.querySelector('main'), {
  regions: [{ name: 'answer', allow: ['card', 'data-grid', 'chart', 'steps'], max: 4 }],
  actions: { 'renew-all': { tool: 'loans.renew', label: 'Renew all', arguments: { scope: 'due-this-week' } } },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
});
```

For "How do I renew a loan?", the model gives one `steps` item:

```json
{
  "arrange": "answer",
  "items": [
    {
      "component": "steps",
      "version": "1.0.0",
      "data": {
        "label": "Renew a loan",
        "labels": ["Find the loan", "Select Renew", "Read the new date"],
        "current": 0
      }
    }
  ]
}
```

`desk.arrange(value)` gives an empty list and shows the steps. A fill with a `badge` item gives `items[0].component: the region answer does not permit badge`, and the region keeps the steps. The [arrange example](../../examples/screens/arranged-answers.html) gives two questions with two arrangements.
