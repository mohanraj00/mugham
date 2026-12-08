# Compose an area

Release: v1.3.0

## Purpose

Let a model select the layout of an area of the page for each question, inside bounds that the page sets. The [tree contract](../../contracts/tree.md#compose) gives the rules. This operation is experimental in release 1.3.

## API call

`surface(root, { compose, fixed, sources, values, actions, actor })` from `src/kit.js`. Each area of `compose` is `{ name, allow, children, max_depth, max_nodes, width, bound }`. Its element below `root` has the attribute `data-mu-region` with the name. Each fixed region has the attribute `data-mu-fixed` with its name. `surface.compose(value)` checks the tree `{ compose, root }` and gives a list of errors `{ path, code, message }`. With no error, the area shows the tree. `validateCompose(value, declaration)` gives the same errors with no page.

`brief` and `toolSchema` describe a full fill of one component, not a tree. A node has the same two differences as [an arrange item](brief-a-model.md#an-arrange-item), and a layout part also has the key `children`. Give the names of the area, its sources, its columns and its actions in your instructions.

## Example

<!-- source: examples/screens/composed-answer.js -->
```js
  fixed: ['sources'],
  // The columns that a tree can name. The page keeps the key column for itself.
  sources: { payments: ['due', 'amount', 'status'] },
```

<!-- source: examples/screens/composed-answer.js -->
```js
    node('grid', { label: 'Balance of the loan' }, [
      node('card', { title: 'Balance', summary: 'The amount includes the open payments.', facts: [bound('amount_due')] }),
      node('card', { title: 'Payments', facts: [bound('open_payments')] }),
    ]),
```

<!-- source: examples/screens/composed-answer.js -->
```js
    const errors = desk.compose(tree);
```

Open `http://localhost:8000/examples/screens/composed-answer.html` after `python3 tools/serve.py`.

## Result

- "What do I owe?" gives a grid with two cards and an action button. "How do the payments change?" gives two tabs, a table and a chart of one source.
- The sources stay in their place after each tree, also after a refused tree.
- A node keeps its element and its state if the next tree has the same node at the same path. A node with an action also keeps its element at a different path.

## Security

A model sends data only: no markup, no style, no script and no tool. The page declares the source columns, the bound values and the actions that a tree can name. The page checks the access of the person before it binds them. Put content that each answer must show in a fixed region.

## Errors

- If one check fails, the kit refuses the full tree and shows no node of it. The area keeps the last valid tree, or the fallback view of the page before the first valid tree. Example: the code `too-deep` for a tree with five levels in an area with `max_depth: 4`.
- To ask the model for a new tree, send `correction(errors)`.
- Discard a tree with the code `late-result`. A tree with the code `page-state` can be valid later, for example after a pending action ends or after the page binds a source.
- Bind each source and each follow-up at or above the area before you show a tree. If the fetch of a source fails later, only that component shows a refusal.
- An invalid declaration, or an area or a fixed region that does not have exactly one element, causes a `TypeError`.
