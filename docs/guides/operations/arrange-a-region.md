# Arrange a region

Release: v1.1.0

## Purpose

Let a model pick and order the components of a region of the page, inside bounds that the page sets. The [tree contract](../../contracts/tree.md) gives the rules.

## API call

`surface(root, { regions, actions, actor })` from `src/kit.js`. Each region is `{ name, allow, max }`, and its element below `root` has the attribute `data-mu-region` with the name. `actions` maps each action id to a binding. `actor` is the trusted actor of the model. `surface.arrange(value)` checks the arrange fill `{ arrange, items }` and gives a list of errors. With no error, the region shows the items in their order. `validateArrange(value, declaration)` gives the same errors with no page.

## Example

<!-- source: examples/screens/arranged-answers.js -->
```js
const desk = surface(document.getElementById('main'), {
  regions: [{ name: 'answer', allow: ['card', 'table', 'steps', 'action-button'], max: 4 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans', arguments: { due: 'this-week' } } },
  actor: HELPER,
});
```

<!-- source: examples/screens/arranged-answers.js -->
```js
    items: [item('steps', { label: 'Renew a loan', labels: ['Find the loan', 'Select Renew', 'Read the new date'],
      current: 0 })],
```

<!-- source: examples/screens/arranged-answers.js -->
```js
    const errors = desk.arrange(value);
```

Open `http://localhost:8000/examples/screens/arranged-answers.html` after `python3 tools/serve.py`.

## Result

- "Which loans are due this week?" gives a card, a table and an action button. "How do I renew a loan?" gives one steps list in place of them.
- The action button sends `loans.renew` with the arguments of the binding. A fill gives only the action id `renew-due`, never a tool.
- The kit puts the actor of the page in each authorship slot.

## Security

A model sends data only: no markup, no style, no script and no tool. The page binds each action in code, and the label of an action button must be equal to the label of its binding. Give `actor` from trusted page data. A fill cannot set the actor.

## Errors

- If one check fails, the kit refuses the full fill and shows no item. The region keeps its earlier content: the items of the last valid fill, or the default content of the page before the first valid fill. Example: `items[1].component: the region answer does not permit badge`.
- An invalid declaration, or a region with no element or with more than one element, causes a `TypeError` from `surface` or `validateArrange`.
