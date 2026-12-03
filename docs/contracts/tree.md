# Composition tree, version 1 (draft)

A model can compose a screen from declared components. A tree is the JSON value that gives the screen. The page sets the bounds in a surface policy, and the kit checks the full tree against the policy before it shows the tree. [Decision 0014](../decisions/0014-composed-screens.md) gives the reasons.

This contract is a draft. The kit has no code for it yet. Arrange (mohanraj00/mugham#277) adds the first code, the JSON schema and the conformance cases. Until a release has that code, each item here can change. The [compatibility statement](../COMPATIBILITY.md) does not list it.

## Levels

| Level | What the tree gives | Status |
|---|---|---|
| Fill | The data of one component that page code placed. This is the current form, and it does not change. | Stable |
| Arrange | For each region that the page declares, an ordered list of permitted components. | Next: mohanraj00/mugham#277 |
| Compose | A nested tree of layout parts and components. | After a release with Arrange |

## The tree

A tree is a JSON object with these keys. The kit refuses each other key.

| Key | Value |
|---|---|
| `tree` | The format version, the number `1`. Necessary. |
| `surface` | The name of the surface that the page declared, 1 to 64 characters. Necessary. |
| `regions` | For Arrange. An object. Each key is the name of a region of the surface, and each value is a list of nodes. |
| `root` | For Compose. One node. |

A tree has `regions` or `root`, never the two together. A tree for a surface of the Arrange level has `regions`.

## A node

| Key | Value |
|---|---|
| `component` | The name of a component that the surface policy permits. Necessary. |
| `data` | An object. Each key is a field of the component contract. Each value is one of the values in "Field values". |
| `children` | For a layout part only. A list of nodes. The policy gives the permitted children of each layout part. |
| `view` | The start state of the declared view operations of the component. See "View operations". |

## Field values

A field value is one of these:

| Value | Meaning |
|---|---|
| A JSON text, number, boolean or list | Model text or a model value. The kit accepts it only in a field that the contract declares for model content. |
| `{ "bind": "<name>" }` | A value that the page bound in code. The kit shows the full binding: the value, its label, its unit, its subject and its citation. |
| `{ "source": "<name>", "columns": ["<column>", ...] }` | A data source that the page bound in code, and the columns to show. The tree does not copy the rows. |
| `{ "action": "<id>", "label": "<label>" }` | An action that the page bound in code. The label must be equal to the label of the binding. |

A value is never an expression, a formula, a script, a function, markup or a style. A tree has no pixel value and no color. A component uses the tokens of the kit.

## The surface policy

The page declares a policy for each surface in code. The policy gives:

- the permitted components;
- the maximum depth of the tree and the maximum number of nodes;
- the permitted children of each layout part;
- for Arrange, the regions, their order and the permitted components of each region;
- the fixed regions, which a tree cannot hide, move or replace;
- the fallback view of the surface, and for Arrange the default content of each region;
- the bound values, the bound data sources and the bound actions that a tree can name.

## The checks

The kit checks the full tree before it shows any part of it. The kit refuses the tree if one of these is true:

- A key or a value is not in this contract.
- A component is not permitted in the surface, the region or the layout part.
- The tree is deeper than the maximum depth or has more nodes than the maximum.
- A value is model content in a field that does not accept model content.
- A `bind` names a binding that the page did not make, or the meaning of the binding is not the meaning that the field accepts.
- A `source` names a source that the page did not bind, or a column that the source does not have.
- An `action` names an action that the page did not bind, or its label is not equal to the label of the binding.
- A `view` names an operation that the component does not declare, or a column that the source does not have.
- The tree names a fixed region.

A refused tree gives an error with a stable code and a path (mohanraj00/mugham#272). The surface then shows its fallback view. The kit never shows a part of a refused tree.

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

This synthetic page declares the surface `answer` with the regions `summary` and `detail`, and the fixed region `sources`. The tree puts a fact card in `summary`, and a table and a follow-up action in `detail`:

```json
{
  "tree": 1,
  "surface": "answer",
  "regions": {
    "summary": [
      {
        "component": "fact",
        "data": {
          "label": "Library fee",
          "value": { "bind": "fee_before_waiver" }
        }
      }
    ],
    "detail": [
      {
        "component": "table",
        "data": {
          "label": "Open loans",
          "rows": { "source": "loans", "columns": ["title", "due", "fee"] }
        },
        "view": { "sort": { "column": "due", "order": "ascending" }, "page": { "size": 10 } }
      },
      {
        "component": "action-button",
        "data": {
          "action": { "action": "ask-about-loan", "label": "Ask about this loan" }
        }
      }
    ]
  }
}
```

The kit shows `fee_before_waiver` with its label "Fee before waiver", its unit and its citation, as the page bound it. The table shows only the rows that the page resolved for `loans`. The region `sources` shows as the page declared it.

The example is a sketch. The field names of `table` and `action-button` in a tree can change in mohanraj00/mugham#277 and mohanraj00/mugham#278.
