# Chapter 2. The catalog and its contracts

The loan desk now shows a title and a summary. A summary such as `Return this book by 6 May 2026.` answers the question, but it gives the date as part of a sentence. A second answer can say `Due next Wednesday.` The person has to work out the date, and the page would have to read the sentence to find it. The desk has a date in the loan record already. We need a way to give that date to the card as a separate value.

## Choose a field by its meaning

A [contract](glossary.md#contract) tells both sides of an exchange what data the component can show. The page chooses a component with fields that fit the answer. The program that supplies the data knows which names, types and limits to use. If you choose a `date` field for the return date, the page can pass the value in a fixed form each time. The card gives it a label and a place of its own.

Choose the field from the component contract before you ask a model for a value. A name that sounds right to a person can still be wrong for the card. For example, `due_date` makes sense as a key in a loan record, but the card declares `date`. Your page can read `due_date` from its record and supply the value as `date`. This lets you use the same card for other dates without making a special card that knows the fields of the loan database.

## Read the catalog entry

The [catalog](glossary.md#catalog) gives you the list of components. To answer one question about one loan, use the card. Open its [contract file](../../catalog/card.json), then find the component name and the `data` object. The name is `card`. These are the fields you need in this step.

| Field | Rule | Use in the loan desk |
|---|---|---|
| `title` | Required text, from 1 to 120 characters. | Give the book title. The card also uses it as its [accessible name](glossary.md#accessible-name), the name the browser gives to assistive software. |
| `summary` | Optional text, up to 1,000 characters. | Leave it out in this step. |
| `date` | Optional date in `YYYY-MM-DD` form. | Give `2026-05-06`. |
| `date_label` | Optional text of up to 40 characters. | Give `Due` so the person knows what the date means. |

The card contract uses the named size `title` for the title field. The [catalog defaults](../../catalog/schema/defaults.json) give that size a limit of 120 characters. A field with no `required` setting uses the default for fields, which is `false`. The kit applies these defaults before it checks the values. Read the defaults with the contract when a rule is not written out in the file.

The contract also lists what the component exposes to the person. The [accessibility](glossary.md#accessibility) section names the card's [role](glossary.md#role) as `article` and takes its accessible name from `title`. The role tells the browser what kind of element the card is. A [state](glossary.md#state) names a condition of the card. The `states` list includes conditions such as when the card is collapsed. The `tokens` list names design values, such as the space around the title. [Chapter 19](19-tokens-and-scales.md) explains tokens. For a date change, you need the rules in `data`.

The date field illustrates the difference between the rules and what the person sees. The `date` rule checks that the input has a year, a month and a day in the stated form and that the date exists. The card then shows the accepted value with the label. The code uses `Date` as the label if you leave `date_label` out. The library can use the word `Due` while the card continues to use the same date rule.

<!-- diagram -->
```text
Loan record has a return date
              |
              v
Page gives the date as date and the label as date_label
              |
              v
Card checks the fill against the contract
              |
              v
Card shows the label and the accepted date
```

The page takes the return date from the loan record, gives it as `date` and gives the label as `date_label`. The card checks the fill against the contract and shows the label and the accepted date.

## Add the return date

Copy the page and script from chapter 1 to `02-loan-desk.html` and `02-loan-desk.js` in the same directory. Change the script name in the [full page](../../examples/book/02-loan-desk.html).

<!-- source: examples/book/02-loan-desk.html -->
```html
  <script type="module" src="02-loan-desk.js"></script>
```

In the [full script](../../examples/book/02-loan-desk.js), keep `title` in the `answer` object. Replace `summary` with these two lines. The page still calls `mount` with `card` and the same place for the answer.

<!-- source: examples/book/02-loan-desk.js -->
```js
  date: '2026-05-06',
  date_label: 'Due',
```

With the example server from chapter 1, open `/examples/book/02-loan-desk.html`. The card shows `Tide tables` and `Due: 2026-05-06`. The earlier sentence is gone because the new data has no `summary` field. Change the label to `Return by` and the card shows `Return by: 2026-05-06`. You changed the words for the person while the `date` field kept its meaning. In an application, choose `date_label` in page code if the words must stay the same for every loan.

## Limits and common errors

Use `date` for the key in the data you give the card. If you change the key to `due_date`, the card refuses the fill. The optional date is absent, but the undeclared key is still an error. If you keep `date` and give `6 May 2026`, the card also refuses the fill. A field that takes a date can refuse a string that a text field would accept. Leave `date` out to show a card without a date when the record has none.

A valid date is still a claim about the loan. The check can reject a nonexistent date such as `2026-05-40`. It cannot reject `2026-05-07` just because the record says `2026-05-06`. Give the component the date from the record when the application has it. This avoids asking the model to copy or calculate a value that the application can already supply.

## What you know now

The catalog helps you choose a component. Its contract gives the field names and rules that the component uses. A value that follows those rules can still be wrong for the loan.

[Chapter 3](03-fills-and-refusals.md) shows how to find the rules that a fill breaks and how to give a correction.
