# Chapter 17. A policy for the answer area

The loan desk can show two cards in a list. Now the person asks to see the open loan count together with the dates in the register. The page can let the answer group a card and a table. It still needs the source note to stay visible and the table to use the columns that the page chose. If a new answer asks for a column that the page does not give it, the old answer should stay readable while the page handles the error.

## Declare what the area can show

A [policy](glossary.md#policy) is a declaration in page code. The developer reviews that declaration when they set up the page. The kit uses it to check each answer. This means the developer can choose what the answer can change before any answer arrives. The same sets of components, data and actions apply to each new answer while the declaration stays in use.

For this desk, `allow` permits a stack, card or table. The stack puts its children in one column here. Its list in `children` permits a card or table inside the stack. It does not permit a stack inside a stack. The tree has at most two levels and three nodes. The root counts as one node at depth one. The card and table count as two more at depth two. The fact belongs to a card field, so it does not count as a node of the tree.

Use this small tree to see what the kit checks at each level. If the desk only needs to show two items in order, Arrange is sufficient. Compose is useful when the group itself matters, for example when the answer needs to put a group of related cards under one tab.

The page declares a [fixed region](glossary.md#fixed-region) for the source note. Put it outside the answer area. A valid tree replaces the children of the answer area and leaves the source note in place. The renewal and edit controls also stay outside the area. This declaration gives no action binding to the tree, so the answer cannot add a new Renew control.

The `sources` part of the declaration names the columns a tree can request. It has no rows. The page also calls `bindSource` to supply the two columns from the register. The card uses the open loan count from chapter 13. The area allows only the meaning `open-count` where the card uses `fact.value`. The model can request that binding by name. The page keeps the figure and its context.

## Give the model the rules it needs

A [model brief](glossary.md#model-brief) is text made by `brief` from the component contracts that page code selects. It gives the versions, field rules and limits. It includes the contracts for parts that the selected fields need, such as the fact in the card. With the value options in this example, it names the bindings the fields accept, with their labels and meanings. The page can also give it the visible labels of action components when those components are in the list.

The brief contains no tool names, source rows or contents of bound values. It does not give the tree limits or the list of permitted source columns from the surface by itself. The application supplies those parts of the policy separately when it asks for a tree. The brief helps a model write fields that fit. The surface still checks the answer against the page's policy. The `brief` helper is experimental. [Brief a model](../guides/operations/brief-a-model.md) gives the options.

## Make and check the area

Copy the chapter 16 page to `17-loan-desk.html` and change the module path. Keep the adaptive answer section after the saved record. Replace everything below its heading and before the closing section tag with these lines. The buttons select the two fixed trees. The status shows the result. The area starts with a fallback paragraph, and the fixed source note sits outside the area.

<!-- source: examples/book/17-loan-desk.html -->
```html
      <button type="button" id="show-answer">Show valid tree</button>
      <button type="button" id="try-refused">Try refused tree</button>
      <pre id="adaptive-result" role="status"></pre>
      <div id="adaptive-area" data-mu-region="loan-answer">
        <p id="answer-fallback">Use the loan register while there is no adaptive answer.</p>
      </div>
      <p id="adaptive-source" data-mu-fixed="source-note">Source: Loan register fixture.</p>
```

Create `17-loan-policy.js` beside the page script. Import `bound`, `helper` and `values` from the chapter 13 data file to reuse the same meaning rule, actor and count. The policy supplies the trusted actor. The two trees have no authorship slots of their own.

<!-- source: examples/book/17-loan-policy.js -->
```js
import { bound, helper, values } from './13-loan-data.js';

export const policy = {
  compose: [{
    name: 'loan-answer',
    allow: ['stack', 'card', 'table'],
    children: { stack: ['card', 'table'] },
    max_depth: 2,
    max_nodes: 3,
    width: 'narrow',
    bound,
  }],
  fixed: ['source-note'],
  sources: { loans: ['title', 'due'] },
  values,
  actor: helper,
};
```

Copy `16-loan-desk.js` to `17-loan-desk.js`. Keep its first import, which loads the chapter 15 desk. Replace the other imports with the lines below. They supply the Compose helpers, the loan rows, the policy, and the two fixed trees that you save in this chapter.

<!-- source: examples/book/17-loan-desk.js -->
```js
import { bindSource, brief, correction, surface } from '../../src/kit.js';
import { loans } from './13-loan-data.js';
import { policy } from './17-loan-policy.js';
import accepted from './17-accepted.json' with { type: 'json' };
import refused from './17-refused.json' with { type: 'json' };
```

Keep the `root` declaration from chapter 16 and replace the code after it. Bind the rows on the section that contains the area before calling `surface`. Give the source only the title and due date from each loan. The error check stops setup if the source does not bind.

<!-- source: examples/book/17-loan-desk.js -->
```js
const { errors: sourceErrors } = bindSource(root, 'loans', {
  columns: [{ name: 'title', type: 'text' }, { name: 'due', type: 'date' }],
  rows: loans.map(({ title, due }) => ({ title, due })),
});
if (sourceErrors.length) throw new Error(sourceErrors.join('; '));
```

The script builds a brief from the permitted components and the restrictions on the bound value. It uses the two fixed trees in this chapter without a model call.

<!-- source: examples/book/17-loan-desk.js -->
```js
const desk = surface(root, policy);
export const modelBrief = brief(policy.compose[0].allow, { values: policy.values, bound: policy.compose[0].bound });
```

Handle the card's **Open source** event on the adaptive section. As in chapter 7, cancel the default open so the fixture can show its own record. This handler puts the two loan IDs in the fixed source note.

<!-- source: examples/book/17-loan-desk.js -->
```js
const source = document.getElementById('adaptive-source');
root.addEventListener('mu-open', (event) => {
  event.preventDefault();
  if (event.detail.locator === policy.values.open_count.citation.locator) {
    source.textContent = 'Source: Loan register fixture. Open loans: L-1 and L-3.';
  }
});
```

Keep the `result` declaration from chapter 16 below this handler. Replace the old `show` function and button handlers with these lines. Each button passes its tree to the same function. Pass the original error objects to `correction`, as in chapter 3.

<!-- source: examples/book/17-loan-desk.js -->
```js
function show(tree) {
  const errors = desk.compose(tree);
  const details = errors.map(({ code, message }) => `${code}: ${message}`);
  result.textContent = [...details, correction(errors)].filter(Boolean).join('\n');
}

document.getElementById('show-answer').addEventListener('click', () => show(accepted));
document.getElementById('try-refused').addEventListener('click', () => show(refused));
```

Save the [accepted tree](../../examples/book/17-accepted.json) beside the script. It names the area and gives a stack as the root. The card names the checked count. The table names the register and the two columns.

<!-- source: examples/book/17-accepted.json -->
```json
{
  "compose": "loan-answer",
  "root": {
    "component": "stack",
    "version": "1.1.0",
    "data": { "label": "Loan dates and count" },
    "children": [
      {
        "component": "card",
        "version": "1.1.0",
        "data": {
          "title": "Loans at this desk",
          "facts": [{ "component": "fact", "version": "1.0.0", "data": { "value": { "bind": "open_count" } } }]
        }
      },
      {
        "component": "table",
        "version": "1.2.0",
        "data": {
          "label": "Loan dates",
          "columns": ["Title", "Due"],
          "source": { "source": "loans", "columns": ["title", "due"], "view": { "sort": { "column": "due", "order": "ascending" } } }
        }
      }
    ]
  }
}
```

## Limits and common errors

A name can make sense to the reader and still break the policy. Save the [refused tree](../../examples/book/17-refused.json) beside the script. In this tree the table asks for `shelf` and the card has no title. The tree fits the depth and node limits. It still fails because the card contract requires a title and the page did not declare that column.

<!-- source: examples/book/17-refused.json -->
```json
{
  "compose": "loan-answer",
  "root": {
    "component": "stack",
    "version": "1.1.0",
    "data": { "label": "Loan dates and count" },
    "children": [
      {
        "component": "card",
        "version": "1.1.0",
        "data": {
          "facts": [{ "component": "fact", "version": "1.0.0", "data": { "value": { "bind": "open_count" } } }]
        }
      },
      {
        "component": "table",
        "version": "1.2.0",
        "data": {
          "label": "Loan dates",
          "columns": ["Title", "Shelf"],
          "source": { "source": "loans", "columns": ["title", "shelf"] }
        }
      }
    ]
  }
}
```

Open `/examples/book/17-loan-desk.html` and select **Try refused tree** before any valid answer. You see the fallback with the errors and the two correction lines. Select **Show valid tree** to replace the fallback with the stack and clear the status. Select **Try refused tree** again. The same errors appear and the last valid stack stays in place with its card and table. The fixed note stays in both cases. The [test fixture](../../examples/book/17-refusal.txt) gives the exact output.

<!-- source: examples/book/17-refusal.txt -->
```text
missing-required: root.children[0].data.title: a required field is missing
unknown-column: root.children[1].data.source.columns[1]: the source loans has no column shelf
root.children[0].data.title (missing-required): Give text of 1 to 120 characters.
root.children[1].data.source.columns[1] (unknown-column): Use one of these names: title, due.
```

`validateCompose` checks the tree and the declaration without a page. `surface().compose` also checks that the area and bindings are in place. For example, the page call can refuse to remove a pending action. It gives `page-state` for that error. A result from an earlier session can give `late-result`. The correction helper gives no line for either code, because a new tree from the model cannot fix the state of the page or the session. See [the Compose checks](../contracts/tree.md#the-checks-of-a-compose-tree) for these conditions.

## What you know now

The page declares the choices before it reads the answer. The model can group components within that declaration. A refusal leaves the current answer in place.

[Chapter 18](18-cases-for-model-answers.md) checks the same trees against the same rules without opening the page.
