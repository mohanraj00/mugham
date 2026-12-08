# Step 5. A bound source with view operations

## Goal

Show three loan records in a table that a person can sort and page.

## Concept

A [bound source](../../../docs/book/glossary.md#bound-source) is a named set of rows and column definitions that the page gives to the kit. The page supplies the records. The table fill names the source and selects columns. A [view operation](../../../docs/book/glossary.md#view-operation) changes which rows the person sees or their order. Sorting and paging leave the loan records as they are.

Read more in [A source for the loan table](../../../docs/book/13-a-source-for-the-loan-table.md).

## Code to write

Add this section immediately before the Checkpoint section of `loan-desk.html`. The table goes here.

<!-- source: index.html -->
```html
    <section id="register" aria-labelledby="register-heading">
      <h2 id="register-heading">Loan register</h2>
    </section>
```

In the module script, replace the line that imports from `mugham` with this line.

<!-- source: index.html -->
```js
import { bindSource, defineThread, mount, onAction } from 'mugham';
```

At the end of the module script, add the binding. The column types give the table text for the title and a date for the due date. The [row key](../../../docs/book/glossary.md#row-key) identifies one record. Use the loan ID so that two loans with the same title can still have different keys.

<!-- source: index.html -->
```js
const register = document.getElementById('register');
bindSource(register, 'loans', {
  key: 'id',
  columns: [
    { name: 'id', type: 'text' },
    { name: 'title', type: 'text' },
    { name: 'due', type: 'date' },
  ],
  rows: [
    { id: 'L-1', title: 'Tide tables', due: '2026-05-06' },
    { id: 'L-2', title: 'Shelf atlas', due: '2026-05-02' },
    { id: 'L-3', title: 'River maps', due: '2026-05-12' },
  ],
});
```

After the binding, mount the table. The first `columns` list gives the headings, in the same order as the column names in `source.columns`. The view starts with the earliest date and two rows on page 1. The index `0` means the first page. The table supplies the sort and page controls. The table needs an author, and `actor: helper` tells the kit to show Loan helper. The action button in step 4 has no author field in its contract.

<!-- source: index.html -->
```js
mount('table', {
  label: 'Loan register',
  columns: ['Title', 'Due'],
  source: {
    source: 'loans',
    columns: ['title', 'due'],
    view: { sort: { column: 'due', order: 'ascending' }, page: { size: 2, index: 0 } },
  },
}, { parent: register, actor: helper });
```

Set the checkpoint button's `data-checkpoint` to `5` and its text to **Check step 5**.

## Expected result

Save and reload. The first page shows Shelf atlas and Tide tables, in that order. Select **Due** in the table heading to put River maps first. Select **Due** again to restore the order. Select **Next page** to show River maps alone, then **Previous page** to return. The table also supplies **Group by** and row details. Leave those controls at their starting values for this exercise. On a narrow screen, scroll within the table to reach its columns.

## Break it

In the table's `source`, replace `columns: ['title', 'due'],` with `columns: ['branch', 'due'],`. Save and reload. The kit cannot find a branch column in the bound source, so it refuses the table.

```text
This content did not show because it did not match the rules of the application.
Ask for this content again. If the refusal shows again, tell the owner of the application.
```

Open **Technical details**.

```text
table: data.source.columns[0]: the source loans has no column "branch"
```

Restore the column list, save and reload.

## Checkpoint

Start on the first page in ascending Due order. Reload if you need to restore that view. Select **Check step 5**. It changes the sort and page in turn and restores the starting view. All checks must show Pass.

## Full solution

Compare your page with the [full solution](index.html).

You can now give a table records from page code and let the person change the view of those records.
