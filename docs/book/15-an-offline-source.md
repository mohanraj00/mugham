# Chapter 15. An offline source

The loan desk can show a register and let a person ask about a row. Now suppose the desk cannot reach the service that keeps the loan record. The application has a saved copy that says *Tide tables* is due on 6 May. That copy can help the person, but the due date could have changed since the desk checked it. If the desk shows the saved date with no time or state, the person can read it as a new answer.

The time of the last successful check is part of the information the person needs. When a new check is not possible, keep the earlier time with the record. The application can choose how old the saved record can be before it must say **Stale**. The person can then decide whether to use the date or wait for a new check.

## Give the saved data a state

An [offline source](glossary.md#offline-source) is a source that the application can use to read saved records. The application owns the storage and decides when it can try its service or use a saved copy. The kit gives the application a `read` helper that checks the request and the result. It can read one key with `get` or read a list with a filter and a limit. This desk reads one loan by key.

A result that has records can be `ready` or [`stale`](glossary.md#stale). It gives the time the source checked the records. If the application passes a maximum age, the helper compares the time of that check with the time of the answer. It changes a `ready` result to `stale` if the difference is more than the maximum. The records and their checked time stay the same. A source can also return `stale` itself, for example when a check fails and it can still give a saved record.

An `empty` result has no record. An `error` result gives a reason without a record for the page to display. These states tell the person different things. For example, a saved date with **Stale** can help the person plan a visit. **Error** gives no date for that purpose. The kit checks the form of the result. The application must still make sure the time means when it checked the record.

## Choose how to show the data

<!-- diagram -->
```text
Fill           -> Component shows checked fields from the answer
                  Field checks cannot confirm a claim about a loan

Bound value    -> Page entry supplies one figure and its context
                  The fill can name the entry, but cannot rewrite it

Bound source   -> Page supplies rows, fill names the source and columns
                  Table controls change the view, and do not write to the source

Offline source -> Application reads saved records and the checked time
                  The kit can mark old data as Stale, but cannot refresh it
```

A fill gives the component fields from the answer. The kit checks those fields, but the checks cannot confirm a claim about a loan. A bound value gives one figure with its context. The fill can name the entry, but it cannot rewrite that entry. A bound source supplies rows from the page. The fill names the source and columns, and the table controls change the view without writing to the source. An offline source lets the application read saved records with their checked time. The kit can mark old data as **Stale**, but it cannot refresh a saved record.

These paths can work together. The bound count and table can help a person decide which loan to look at. An offline source can supply rows to a page that binds a table. In that case the page must also show the age or state of those rows. The binding for the table does not carry an offline status to the person. This example puts the saved record and its status together in a separate section so you can compare it with the register.

## Add the saved record and its checked time

Copy the chapter 14 page to `15-loan-desk.html` and change the module path to `15-loan-desk.js`. Add this section after the follow-up section in the [full page](../../examples/book/15-loan-desk.html). The button changes the example clock at the time of the next read. No time needs to pass while you look at the page.

<!-- source: examples/book/15-loan-desk.html -->
```html
    <section aria-labelledby="saved-heading">
      <h2 id="saved-heading">Saved loan record</h2>
      <button type="button" id="check-later">Read one hour later</button>
      <mu-source-status id="saved-status"></mu-source-status>
      <p id="saved-loan"></p>
    </section>
```

Start `15-loan-desk.js` with the chapter 14 import so the answer, register and follow-up stay on the page. Import `read` to check the local source result and `statusFill` to give that result to the status component. The source returns the same record and original checked time on each read of `L-1`. This simulates the application storage. The source itself does not recalculate age or try a service. The button causes a read with a later time while leaving the stored result alone.

<!-- source: examples/book/15-loan-desk.js -->
```js
import './14-loan-desk.js';
import { read, statusFill } from '../../src/offline/source.js';

const saved = { key: 'L-1', title: 'Tide tables', due: '2026-05-06' };
const checked = '2026-05-01T10:00:00Z';
const source = {
  get(key) {
    if (key !== saved.key) return { state: 'empty', records: [] };
    return { state: 'ready', records: [saved], checked };
  },
};
```

Set `start` to the checked time as a number of milliseconds since 1 January 1970 UTC. Set `minute` to 60,000 milliseconds so the code can express the age limit and the later read in minutes. The `now` function returns a number in the same units. Give `read` this fixed clock and the limit of 15 minutes. Use the result from the helper for both parts of the display. `statusFill` makes the fill for the status component. Page code puts the record beside it when there is a record and clears the text when there is none.

<!-- source: examples/book/15-loan-desk.js -->
```js
const start = Date.parse(checked);
const minute = 60_000;
const status = document.getElementById('saved-status');
const record = document.getElementById('saved-loan');

export async function showSavedLoan(time, key = 'L-1') {
  const result = await read(source, { get: key }, {
    now: () => time,
    maxAge: 15 * minute,
  });
  status.fill = statusFill('Saved loan', result);
  const [loan] = result.records;
  record.textContent = loan ? `${loan.title}: due ${loan.due}` : '';
}

document.getElementById('check-later').addEventListener('click', () => showSavedLoan(start + 60 * minute));
await showSavedLoan(start);
```

Open `/examples/book/15-loan-desk.html`. The saved section shows **Ready**, `Checked: 2026-05-01T10:00:00Z` and the due date. Select **Read one hour later**. Now it shows **Stale**, `Last checked: 2026-05-01T10:00:00Z` and `The data is older than the limit.` The date stays on the screen with the warning.

## Limits and common errors

A common error is to use the latest read time as `checked` on each copy from storage. That gives the record a new time even though nobody checked it. Another way to make an old record look new is to show the source's `ready` state before the helper applies the age limit. The book test makes the second read one hour later and checks the exact words, the original time and the unchanged date. It also reads a missing key and checks that **Empty** replaces the stale state and the old date clears.

The read helper does not know the current session. The application must authorize the read, keep each saved copy with the person who can use it, and check that the result still belongs on the page before it displays it. The fixed record in this desk has no sign-in.

A date shown from a saved copy does not say that a renewal went through. The renewal still needs a receipt from its service. The [offline source operation](../guides/operations/read-an-offline-source.md) gives the request and result rules and the ways a read can fail.

## What you know now

A saved record keeps the time of the last check. When the record is too old, the person sees its state next to the data.

[Chapter 16](16-fill-arrange-and-compose.md) shows how the page can give the model more choices about how to show the answer.
