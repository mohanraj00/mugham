# Chapter 3. Fills and refusals

The loan desk can show a return date from its own field. Suppose an answer gives `6 May 2026` for that field and gives no title. You can see what the answer meant, but the card needs a title and a date in `YYYY-MM-DD` form. If the desk silently shows the pieces that it can use, a person can see a date with no book name and link it to the wrong loan. The desk needs to refuse the answer and tell the application which rules the answer broke.

## Check a whole fill

A [fill](glossary.md#fill) gives values for one component. The contract gives the rules. `mount` made the fill for you in the first two chapters. In this step you can see its keys. `component` selects the contract. `version` is the [contract version](glossary.md#contract-version) the fill uses. `data` carries the field values. `slots` carries information about the content. This card needs an [authorship slot](glossary.md#authorship-slot) to say who wrote the answer. The sample uses the same helper identity as the page. Chapter 4 explains why that identity comes from the application.

The same rules serve two readers. The person at the desk needs to know why the answer is missing and what to do next. The code that handles the answer needs to know which fields failed so it can ask for new values. The card gives the person a [refusal](glossary.md#refusal). The page can call `checkFill` on the same data to get an error object for each problem the check reports. Each object has an [error path](glossary.md#error-path) to the value, a stable [error code](glossary.md#error-code) and a `message` for display.

Use the code to count or handle the kind of error. Use the path to find the field. Two errors can have the same code when they occur in different fields. The text in `message` gives more detail for a developer. It can contain input from the fill, such as the name of an undeclared field. Use `correction` for instructions based on the rules that apply to the fill. It omits input values and undeclared names. When the page supplies extra rules, the instructions can also use names from the page. [Chapter 13](13-a-source-for-the-loan-table.md) shows a correction with a name from the page.

Pass the error objects from `checkFill` directly to `correction`. The kit keeps the rules for those objects separately, so a copy of an error object does not give a line of correction text. [Validation error codes](../contracts/composition.md#validation-error-codes) lists the stable codes.

<!-- diagram -->
```text
Page gets a fill
      |
      +--> checkFill gives error paths and codes to page code
      |      |
      |      +--> correction gives instructions for a new fill
      |
      +--> Card checks the fill and shows the answer or a refusal
```

The page gets a fill. The `checkFill` call gives any error paths and codes to page code. The page can give those errors to `correction` for instructions for a new fill. The card checks the fill it gets and shows the answer or a refusal.

## Show the refusal and the correction

Copy chapter 2 to `03-loan-desk.html` and `03-loan-desk.js`. Update the module path as shown in the [full page](../../examples/book/03-loan-desk.html). Add the card and the correction controls below the question. The page makes the card directly this time so the script can give that element two fills in turn.

<!-- source: examples/book/03-loan-desk.html -->
```html
      <mu-card id="loan-card"></mu-card>
      <p id="codes"></p>
      <pre id="correction"></pre>
      <button type="button" id="repair">Show corrected answer</button>
```

Save this [refused fill](../../examples/book/03-refused.json) in the same directory. It has no `title` and the date is in the wrong form. Its component name, version and authorship slot stay the same in both fixtures.

<!-- source: examples/book/03-refused.json -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": { "date": "6 May 2026", "date_label": "Due" },
  "slots": { "authorship": { "type": "agent", "id": "loan-helper", "name": "Loan helper" } }
}
```

In the [full script](../../examples/book/03-loan-desk.js), replace the `mount` import with the check helpers and import both fixtures. The `with { type: 'json' }` part of each import tells the browser to read that file as JSON. Keep `define()` and set the card's `actor` before you give it content. Replace the `answer` object and `mount` call with code that shows the result of the check and gives the original fill to the card. This lets you read both the correction and the card's refusal on the same page.

<!-- source: examples/book/03-loan-desk.js -->
```js
import { checkFill, correction } from '../../src/kit.js';
import refused from './03-refused.json' with { type: 'json' };
import corrected from './03-corrected.json' with { type: 'json' };
```

<!-- source: examples/book/03-loan-desk.js -->
```js
const card = document.getElementById('loan-card');
card.actor = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
const codes = document.getElementById('codes');
const hint = document.getElementById('correction');
```

<!-- source: examples/book/03-loan-desk.js -->
```js
function showAnswer(value) {
  const errors = checkFill(value);
  codes.textContent = errors.map(({ code }) => code).join(', ');
  hint.textContent = correction(errors);
  card.fill = value;
}

showAnswer(refused);
document.getElementById('repair').addEventListener('click', () => showAnswer(corrected));
```

Open `/examples/book/03-loan-desk.html`. The card shows the refusal from chapter 1 and the page shows the codes `missing-required, invalid-format`. The first code refers to `data.title`. The second refers to `data.date`. Under the codes, the page shows the [correction message](glossary.md#correction-message).

<!-- source: examples/book/03-correction.txt -->
```text
data.title (missing-required): Give text of 1 to 120 characters.
data.date (invalid-format): Give a date as YYYY-MM-DD.
```

The first line tells you to add the title. The second line tells you to give the date in the form that the contract expects. Save the [corrected fill](../../examples/book/03-corrected.json). In this step it comes from a fixed [fixture](glossary.md#fixture). A model call is not necessary to show either result.

<!-- source: examples/book/03-corrected.json -->
```json
{
  "component": "card",
  "version": "1.1.0",
  "data": { "title": "Tide tables", "date": "2026-05-06", "date_label": "Due" },
  "slots": { "authorship": { "type": "agent", "id": "loan-helper", "name": "Loan helper" } }
}
```

Select **Show corrected answer**. The page clears the codes and the correction text because the check returns an empty list. The card checks the second fill and shows the book and the date. It uses the same element and position below the question. If the second fill still has an error, the code follows the same path and the card shows a refusal again.

## Limits and common errors

`correction` gives instructions. It cannot fill the missing title or find the date in the record. If you ask a model for a new fill, check the new data before you use it. If the page can read approved values from the record, it can build the fill from those values.

An empty list from `checkFill` means the data fits the contract. A card also checks whether the author in a fill matches the actor it got from the page. Keep that page setting when you replace one fill with another. If the new fill credits a different actor, the card can refuse it even when the field and slot shapes pass `checkFill`.

## What you know now

A fill carries data for one declared component. A check can tell your code which field broke a rule, and a refusal tells the person that the answer could not show. A correction gives rules for a new attempt.

[Chapter 4](04-actors-and-envelopes.md) puts the checked card in a message and shows how to keep the identity of its author with it.
