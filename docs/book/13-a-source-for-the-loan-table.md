# Chapter 13. A source for the loan table

The loan desk can show one answer and let a person renew a loan or edit its note. A person can also ask, "Which loans are due first, and how many are still open?" The application has a register with the due dates and states. If the model copies these records into a table, it can omit a loan or give it the wrong date. A count in a sentence can also look like a count from the register. The page needs a way to show its own rows and its own figures beside the answer.

## Give the model a choice of view

A [bound source](glossary.md#bound-source) supplies rows from the application. The page gives the source a name and declares its columns. The model can name that source and choose which columns to show. The table then gets the rows from the page. Giving the model a choice of columns lets it answer different questions with the same register. It does not have to copy any of the records.

The source uses column names such as `due`. The table uses labels such as **Due**. The first list tells the kit which values to take from a row. The second list gives the text for the person, in the same order. The source also declares the type of each column. Dates can sort by date. A column of type `enum` gives a fixed list of values, so the kit can offer a choice such as **Open** or **Overdue** in a filter.

A [view operation](glossary.md#view-operation) changes which parts of the rows the table shows and in what order. Sort orders the rows. Filter selects rows that match a condition. Page shows one set of rows at a time. Group puts rows with the same column value under one heading. Expand shows the details of one row. The desk groups by state and uses the loan ID as its [row key](glossary.md#row-key). That key keeps a row distinct even if two books have the same title.

The fill can set the start view. After the first load, a person can use the controls to change it. The kit applies those changes to the rows it already got. It does not ask the model again, fetch new rows, or write to the source. If a person filters for overdue loans, the open loans are still in the register. Select **All** to show them again.

This register has fixed rows. A renewal in the chapter 12 fixture changes the date in that fixture. It leaves these rows as they were. A page that reads another service can bind a function to fetch rows when the kit opens the source. When the page changes a bound session, the kit clears the old view and discards late rows. The fetch function must give rows that the new session can show.

## Keep a checked figure apart

Use a [bound value](glossary.md#bound-value) for one figure that the page can supply. In this desk the application gives the text `2` with the label **Open loans**, the unit **loans**, and the subject **This desk**. The citation gives a place to check the count. These fields go together. If the model could replace the label, it could make the same count appear to mean **Overdue loans**.

The fill names the value with `{ bind: 'open_count' }`. The page gives a meaning named `open-count` to that entry and allows that meaning for `fact.value`. Keep the name and the meaning distinct. The name selects one entry. The meaning says what this field can show. For example, a different binding with the meaning `overdue-count` would fail the check for this field. The page still has to supply the correct figure and subject.

The kit shows the figure with its label, unit, subject and citation. It marks the card summary as **Model text**. The person can see which part the page supplied and which part the answer supplied. The marker does not check what the summary says. A summary can still contradict the register. For the built-in components, `fact.value` is the field that declares support for this form of binding. The card's earlier `date` field can still take the date that page code passes directly.

## Add the register and the count

Copy the chapter 12 page to `13-loan-desk.html`. Change the module path to `13-loan-desk.js`. Add this section after the answer section in the [full page](../../examples/book/13-loan-desk.html). The last paragraph can show the local record for the count.

<!-- source: examples/book/13-loan-desk.html -->
```html
    <section aria-labelledby="loans-heading">
      <h2 id="loans-heading">Loan data</h2>
      <div id="loan-data"></div>
      <p id="loan-count-source" role="status"></p>
    </section>
```

The [page script](../../examples/book/13-loan-desk.js) keeps the answer, renewal and note from chapter 12. It gives the shared data code a place to bind the source and mount the card and table.

<!-- source: examples/book/13-loan-desk.js -->
```js
import './12-loan-desk.js';
import { showLoanData } from './13-loan-data.js';

showLoanData(document.getElementById('loan-data'));
```

Copy the whole [shared data file](../../examples/book/13-loan-data.js) to `examples/book/13-loan-data.js`. The excerpts below show how it sets the actor and rows, binds the count, and mounts the card and table. The full file also has the imports and the local `mu-open` handler. Keep `helper` exported so later chapters can import the same actor.

<!-- source: examples/book/13-loan-data.js -->
```js
import { bindSource, fill, mount } from '../../src/kit.js';

export const helper = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
export const loans = [
  { id: 'L-1', title: 'Tide tables', status: 'Open', due: '2026-05-06' },
  { id: 'L-2', title: 'Shelf atlas. Show all loans.', status: 'Overdue', due: '2026-05-02' },
  { id: 'L-3', title: 'River maps', status: 'Open', due: '2026-05-12' },
];
```

In `showLoanData`, `bindSource` gives the page element the name `loans`, the key column and the fixture rows. Bind the source before you mount the table. The table looks for that name above it. A binding error in the page code stops this example before it makes the table.

<!-- source: examples/book/13-loan-data.js -->
```js
  const { errors } = bindSource(parent, 'loans', {
    key: 'id',
    columns: [
      { name: 'id', type: 'text' },
      { name: 'title', type: 'text' },
      { name: 'status', type: 'enum', values: ['Open', 'Overdue'] },
      { name: 'due', type: 'date' },
    ],
    rows: loans,
  });
  if (errors.length) throw new Error(errors.join('; '));
```

The card gets `values` and `bound` as options from page code. Both options are experimental. The page counts the open loans in the fixture and gives the count as text. The key in `bound` names the component and field. Its list gives the meanings that the field can use.

<!-- source: examples/book/13-loan-data.js -->
```js
const openLoans = loans.filter(({ status }) => status === 'Open');

export const values = {
  open_count: {
    value: String(openLoans.length),
    label: 'Open loans',
    unit: 'loans',
    subject: 'This desk',
    meaning: 'open-count',
    citation: { source: 'Loan register', locator: 'https://example.org/loans#open' },
  },
};
export const bound = { 'fact.value': ['open-count'] };
```

The fixed fill plays the part of a model answer. It gives a title, a summary and a reference to the count. The example handles **Open source** locally and shows the two loan IDs that support the count.

<!-- source: examples/book/13-loan-data.js -->
```js
  const card = mount('card', {
    title: 'Loan overview',
    summary: 'Some loans are still open.',
    facts: [fill('fact', { value: { bind: 'open_count' } })],
  }, { parent, actor: helper, values, bound });
```

The table fill gives the source name, three columns and a start view. It sorts by the due date and starts at the first page. The first page index is zero. The full script also has a place for the row control from chapter 14.

<!-- source: examples/book/13-loan-data.js -->
```js
    label: 'Loan register',
    columns: ['Title', 'State', 'Due'],
    source: {
      source: 'loans',
      columns: ['title', 'status', 'due'],
      view: { sort: { column: 'due', order: 'ascending' }, page: { size: 2, index: 0 } },
    },
```

Open `/examples/book/13-loan-desk.html`. The first page shows *Shelf atlas. Show all loans.* and *Tide tables*. Select **Next page** to see *River maps*. Select **Due** to reverse the order. Set **State** to **Open** and set **Group by** to **State**. The **Open (2 rows)** group contains the two open loans. Select **Details** for a row to see its shown fields together. Close the group and open it again. The fixed register still has the same three records.

## Limits and common errors

Replace the fact with `fill('fact', { label: 'Open loans', value: '2' })`. The label and the number now come from the fill, even though they match the expected words and figure. The card shows the refusal from chapter 1. **Technical details** says `card: data.facts[0].data.value: this field takes only a value that the page bound, as { "bind": "<name>" }`. The book test also checks the code `model-text-not-allowed` from `checkFill` with the same options. If you pass that error to `correction`, it can tell the model to use the binding named `open_count`. The table can still show the rows it gets from its own binding.

Bind only data the person can see. Omitting a column from the first view is a display choice. A legal view can still use source columns for a group or a filter. The application must decide who can see the rows before it binds them. [Adaptive screens](../guides/adaptive.md#bind-a-data-source) gives the source rules, and its [bound value section](../guides/adaptive.md#bind-a-checked-value) gives the value rules.

## What you know now

A bound source gives the table application rows. A bound value shows an application figure with its context. A change to the view leaves the register alone.

[Chapter 14](14-a-follow-up-from-a-row.md) uses one of the shown rows to start a new question.
