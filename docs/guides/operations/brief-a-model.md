# Brief a model

Release: v1.3.0

## Purpose

Tell a model how to fill the components that the page permits. `brief` gives a short text for the instructions. `toolSchema` gives the JSON Schema for the tool definition. Both come from the contracts, so they agree with each other and with the fill check. The helper `brief` and the options `values` and `bound` are experimental. They are new in release 1.3.0.

## API call

All helpers are in `src/kit.js`:

- `brief(names, { labels, values, bound })` gives one text for a list of components.
- `toolSchema(name, { values, bound })` gives the schema of a full fill of one component.
- `describe(name, { values, bound })` gives the schema of its `data`.

`labels` gives the visible label of each action. `values` and `bound` are the bound values of the page and the fields that take only a binding, as in [Bind a checked value](../adaptive.md#bind-a-checked-value). Give the same `values` and `bound` to each helper and to the fill check.

## Example

A synthetic library page permits a card and a button:

<!-- source: tests/brief.test.mjs -->
```js
  const instructions = brief(['card', 'action-button'], { labels: { 'action-button': 'Renew loan' }, values, bound });
  const tools = ['card', 'action-button'].map((name) => ({ name, schema: toolSchema(name, { values, bound }) }));
```

Put `instructions` in the instructions of the model. Put each schema in the definition of a tool. The instructions tell the model when and how to use a field, and the schema lets a strict tool refuse a wrong shape.

## Result

This is a part of the text:

<!-- source: tests/brief.test.mjs -->
```text
action-button 1.0.0
A button that can ask for confirmation. A pending action can offer retry and cancel. The icon and display must match the binding. The icon display shows the label on hover and focus. After a successful receipt, the button shows Done and uses a check in an icon display.
- label: required, text, 1 to 40 characters
- description: optional, text, at most 200 characters
- icon: optional, one of check, cross, edit, delete, send, retry
- display: optional, one of text, icon, both
The label must be exactly "Renew loan".

fact 1.0.0 (part)
A label and a value in a card.
- value: required, only a bound value, no text: { "bind": "amount_due" }

Bound values
- amount_due: "Amount due", meaning amount-due
```

- The text has only the components in `names` and their parts. A part is a component that a field of a selected component needs, for example `fact` in a card.
- If a field accepts several components, put the ones that you want in `names`. For example, `brief(['editable-form', 'field', 'date-field'])` gives a form with only these two fields. The schema of the form still accepts each field.
- With `bound`, the schema of `fact` accepts `{ "bind": "amount_due" }` and refuses text.
- The schema is stricter than the fill check in one point: it refuses a label next to a binding, also if the label is correct.

Always check the fill with `validateFill` or `checkFill`. The fill check has more rules than the schema. For example:

- Each id in a list is unique. The text does not have this rule.
- With `source`, a `chart` or a `card-grid` needs one item in `labels` for each column. In a chart, the first column has no item. The text has this rule, but the schema says that `labels` is optional.

### Clear binding names

The text gives the name, the label and the meaning of a binding, but not its value or its subject. If two bindings have the same meaning, the name must show the difference:

<!-- source: tests/brief.test.mjs -->
```text
Bound values
- amount_due_l1: "Amount due", meaning amount-due
- amount_due_l2: "Amount due", meaning amount-due
```

Do not put private data in a binding name, because the model gets it.

### An arrange item

The text and the schema are for a full fill. An item of an [arrange fill](arrange-a-region.md) has two differences:

- The page gives the actor, so an item must not have the slot `authorship`. After the text, add this sentence: "In an arrange item, do not give the slot authorship. The page gives the actor." For a strict tool, remove the slot from the schema.
- An item of an action component also has the key `action` with the id of a bound action. Add this key to the schema, and give the ids in your instructions. A `data-grid` with `source` is read-only, so its item has no key `action`.

<!-- source: tests/brief.test.mjs -->
```js
    const schema = toolSchema(name, context);
    const { slots } = schema.properties;
    delete slots.properties.authorship;
    slots.required = (slots.required ?? []).filter((key) => key !== 'authorship');
    schema.required = schema.required.filter((key) => key !== 'slots' || slots.required.length);
```

For a full fill, `createKit({ actor })` puts the trusted actor in the slot. It replaces the actor that a model gives.

## Security

The text has no tool name, no row and no bound value. It has the labels, the binding names and the meanings that you give, so do not put a secret in them. A label goes into the text as a JSON string, and the description and the field labels of a registered contract show on one line, so they cannot add a line. The text does not control a model. The fill check and the page bindings refuse a wrong fill.

## Errors

- `brief` throws `TypeError: component: no contract has the name <name>` for an unknown name, as `describe` does.
- `brief` throws a `TypeError` if `names` is not a list with one or more names, for an unknown option, and for a label that is not valid or that has no component in `names`.
- The three helpers throw a `TypeError` for `bound` with no `values`, and for a binding that is not valid.
- `describe` and `toolSchema` throw a `TypeError` if the bindings give a component more than 64 forms.

[Kit helpers](../../../src/kit.md) gives each option.
