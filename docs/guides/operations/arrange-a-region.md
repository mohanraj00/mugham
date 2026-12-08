# Arrange a region

Release: v1.3.0

## Purpose

Let a model pick and order the components of a region of the page, inside bounds that the page sets. The [tree contract](../../contracts/tree.md) gives the rules.

## API call

`surface(root, { regions, actions, actor })` from `src/kit.js`. Each region is `{ name, allow, max }`. Each permitted component must have model content (`ai_content: true`) or be `action-button`, and its element below `root` has the attribute `data-mu-region` with the name. `actions` maps each action id to a binding. `actor` is the trusted actor of the model. `surface.arrange(value)` checks the arrange fill `{ arrange, items }` and gives a list of errors. With no error, the region shows the items in their order. `validateArrange(value, declaration)` gives the same errors with no page.

## Example

<!-- source: examples/screens/arranged-answers.js -->
```js
const desk = surface(document.getElementById('main'), {
  regions: [{ name: 'answer', allow: ['card', 'table', 'editable-form'], max: 4 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans', title: 'Renew the due loans',
    arguments: { due: 'this-week' }, editable: { note: 'Note to the desk' } } },
  actor: HELPER,
});
```

<!-- source: examples/screens/arranged-answers.js -->
```js
      item('editable-form', { title: 'Renew the due loans', submit_label: 'Renew the due loans',
        fields: [fill('field', { name: 'note', label: 'Note to the desk', value: '' })] }, { action: 'renew-due' }),
```

<!-- source: examples/screens/arranged-answers.js -->
```js
    const errors = target.arrange(value);
```

Open `http://localhost:8000/examples/screens/arranged-answers.html` after `python3 tools/serve.py`.

## Result

- "Which loans are due this week?" gives a card, a table and a form. "How do I renew a loan?" gives one card in place of them.
- The form sends `loans.renew` with the arguments of the binding. A fill gives only the action id `renew-due`, never a tool.
- An element keeps its node, and its state, if the next fill has the same item. Thus a second press cannot send the action again with a new key, and a data grid keeps the values that a receipt confirmed. A new `surface()` over the same root does not keep the elements of the earlier surface, because its bindings can be different.
- The kit refuses a fill that removes a pending action or an open confirm step, at any depth of the region. This includes the default content of the page and an action that the page put in an arranged card.
- An item uses only a binding whose keys its component uses. A form binding or an upload binding cannot go on an action button.
- One bound operation, a tool with its bound arguments, has one element. A fill names each operation one time, also with two action ids, and the kit refuses a new action item if another element below the surface root has the same operation.
- The kit puts the actor of the page in each authorship slot.

## Security

A model sends data only: no markup, no style, no script and no tool. The page binds each action in code, and the label of an action item must be equal to the label of its binding. A component with no model content, for example `steps` or `badge`, shows its text as content of the page, so a region cannot permit it. The one exception is `action-button`, because its binding fixes its texts: its `label` must be equal to the label of the binding, and it gives a `description` only if that is the description of the binding. Give `actor` from trusted page data. A fill cannot set the actor.

## Errors

- If one check fails, the kit refuses the full fill and shows no item. The region keeps its earlier content: the items of the last valid fill, or the default content of the page before the first valid fill. Example: `items[1].component: the region answer does not permit badge`.
- If the region has a pending action or an open confirm step that the fill does not keep, `surface.arrange` refuses the fill.
- An invalid declaration, or a region with no element or with more than one element, causes a `TypeError` from `surface` or `validateArrange`.
