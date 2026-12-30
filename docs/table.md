# Table

Release: v1.5.0

[table.json](../catalog/table.json) declares `mu-table`. [table-row.json](../catalog/table-row.json) declares each nested row. A row has no separate element, the same as a fact in a card. [examples/tables/table.html](../examples/tables/table.html) shows synthetic rows and an empty table.

The table has a required `label`, one to 12 text headers in `columns`, and zero to 500 fills in `rows`. Each row has a `cells` list with one text value per column, in column order. A cell can be blank. A header cannot be blank. All values show as text.

The optional `status_values` list declares up to 20 allowed status texts. If it is not empty, the table adds a column with the header `Status`. Each row can have one `status` from this list. A row with no status has a blank status cell. The application or the connected service decides each status. The kit shows the supplied text. It makes no decision from a cell value.

The optional `sort_key` is a zero-based index in `columns`. The optional `sort_direction` is `ascending` or `descending`. It needs a sort key and defaults to `ascending`. Without a sort key, the rows keep their input order. Sorting compares the cell strings in JavaScript string order. It does not convert text to numbers or dates. Equal cells keep their input order in each direction. Sorting changes no fill data. A new fill resets the sort to the values in that fill.

Instead of `rows`, a fill can give `source`: the name of a source that the page bound with `bindSource`, the source columns to show and a start view. A fill gives exactly one of the two fields. Then the labels in `columns` are the labels of the source columns, in the same order, and the fill has no `sort_key`, `sort_direction` or `status_values`. The table shows the state `loading` until the rows come. A column header sorts the source, and the bar above the table has a select for each `enum` column and the Previous page and Next page buttons. The table shows 25 rows on each page if the fill gives no page. A table with a source that has a key column can also give `follow_up`: each row then has a follow-up button in a last column. A table with `rows` and a follow-up is refused with `data.follow_up: a table gives a follow-up only with a source that has a key column`. A view change calls no model and fetches no rows again. [docs/guides/adaptive.md](guides/adaptive.md#bind-a-data-source) gives the rules.

The optional `narrow` gives the layout in a narrow element. With `scroll`, the default, the table keeps a minimum width for each column and scrolls in its own area. With `rows`, a table narrower than 32rem shows each row as one group. Each value has its own line, with the name of its column before it, in the column order. The value of the first column names the row. A blank cell shows `No value`. The width of the element selects the layout, not the width of the window.

The row layout keeps each part of the table. The header row holds the sort buttons in a line that wraps. The status, the `Source` button of a cited cell, the details and the follow-up button stay with their row. The order of the rows does not change, and no value is cut. A screen reader gets the column name in each cell. In an element of 32rem or more, the same fill shows the table. With `rows`, the column of the `Details` buttons is the last column in the two layouts, so the name of the row comes first.

Each data column header has a native button with the header text and a sort mark. The mark shows up, down, or no sort. Tab and Shift+Tab move between buttons. Enter or Space sorts the column. A press on an unsorted column starts in ascending order. A press on the sorted column changes the direction. Only the sorted header has `aria-sort`. A polite status gives the header and direction as text. Focus stays on the button. The status column has no sort button.

The named group holds a native table with a caption, `thead`, `th` with `scope="col"`, and `tbody`. Thus each data cell has a column header. The group can take focus so that a keyboard can scroll a wide table. Forced colors keep the borders and buttons visible. The table has no motion. A table of more than 30rem scrolls in the group, and the column headers stay in view. The author stays in view at the bottom of the group.

The `default` state shows rows. The `empty` state shows `No rows. Change the request, or try again later.`, the caption, the headers and the author. The `refused` state shows a status with the reason and the next step, and no table. [Interaction details](../src/components/interaction.md) gives the rules for each component. Besides the field limits, the element refuses an empty column list, a row with the wrong cell count, a sort key outside the columns, a direction with no key, or a status outside `status_values`. The element checks these relations because contract format 2 cannot compare fields.

The required authorship slot follows the actor rule of the kit. Only the outer table fill has slots. A thread binds its envelope actor before it fills the table.

`MuTable` is exported from [src/components/table.js](../src/components/table.js) and [src/components/index.js](../src/components/index.js). Another component can call `define()`, create `mu-table`, bind its `actor`, and set its `fill`. A chart can use this element for its table view.
