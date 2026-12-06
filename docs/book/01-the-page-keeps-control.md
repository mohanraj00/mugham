# The page keeps control

A library loan desk must show an answer to a question such as "When must I return Tide tables?" A [model](glossary.md#model) can generate an answer from a question and a loan record. The [page](glossary.md#page) still needs to decide where that answer goes and which controls the person can use. If you insert HTML from the model, its answer can add a link or a button that the developer did not choose. The desk needs a way to show an answer inside a screen that the developer controls.

## Give the card data

Choose an answer [card](glossary.md#card) in page code. A card is one kind of [component](glossary.md#component). The page sets its position below the question. The model supplies values for the title and summary. Each named value has a [field](glossary.md#field) in the card's data.

This lets the answer change with the loan while the question and the card's position stay in the same place. The developer sets the card and the way it works once. The model can then use the same card for another loan by supplying new values.

## How the kit shows the answer

Mugham has a [catalog](glossary.md#catalog) of components. The card [contract](glossary.md#contract) requires a title and allows a summary. The page calls `mount` with the component name, the data and the place for the card. The kit uses those values to make a [fill](glossary.md#fill). The card checks the fill before it shows the answer. It shows accepted title and summary values as text. If a check fails, it shows a [refusal](glossary.md#refusal) in the place of the answer.

<!-- diagram -->
```text
Model gives title and summary values
                |
                v
Page chooses the card and its place below the question
                |
                v
Card checks the fill against its contract
                |
                +--> Check passes: show title and summary as text
                |
                +--> Check fails: show a refusal
```

The model gives title and summary values to the page. The page chooses the card and its place below the question. The card checks the fill against its contract. If the check passes, the card shows the title and summary as text. If the check fails, it shows a refusal.

## Build the first loan desk page

Put the [HTML file](../../examples/book/01-loan-desk.html) in `examples/book/`. The page sets the heading and question. The section with `id="answer"` is the place for the card.

<!-- source: examples/book/01-loan-desk.html -->
```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'">
  <title>Loan desk</title>
  <link rel="stylesheet" href="../../src/tokens/tokens.css">
  <link rel="stylesheet" href="../../src/styles/page.css">
  <script type="module" src="01-loan-desk.js"></script>
  <script type="module" src="../frame.js"></script>
</head>
<body>
  <main>
    <h1>Loan desk</h1>
    <section id="answer" aria-labelledby="question">
      <h2 id="question">When must I return Tide tables?</h2>
    </section>
  </main>
</body>
</html>
```

Put the [script](../../examples/book/01-loan-desk.js) in the same directory. `define()` makes the kit's custom elements available to the page. The `answer` object stands in for the data from a model. The page passes the component name and the parent element to `mount`. The page also supplies the [actor](glossary.md#actor) that the card credits as the [author](glossary.md#author). In this example, the actor is a synthetic [agent](glossary.md#agent) called Loan helper.

<!-- source: examples/book/01-loan-desk.js -->
```js
import { define } from '../../src/components/index.js';
import { mount } from '../../src/kit.js';

define();

const answer = {
  title: 'Tide tables',
  summary: 'Return this book by 6 May 2026.',
};

mount('card', answer, {
  parent: document.getElementById('answer'),
  actor: { type: 'agent', id: 'loan-helper', name: 'Loan helper' },
});
```

Start the example server as described in the [quickstart](../../README.md#quickstart). On the address that the server prints, open `/examples/book/01-loan-desk.html`. The question stays above the card. The card shows `Tide tables`, `Return this book by 6 May 2026.` and `Author: Loan helper (agent, loan-helper)`.

## Limits and common errors

The contract checks the form of the data. It cannot tell if the return date is correct. Check the loan record before you use a date from the answer to make a decision. The date in this example comes from the fixed sample data.

Use text for the title and summary. If you put `<strong>Tide tables</strong>` in the title, the card shows the angle brackets and tag names as text. To see a different kind of error, give `title` a number. The card shows a refusal because the contract requires text there. Restore the text to show the answer again.

Keep `define()` before `mount()`. If you call `mount()` first on a page that has no definition for the card, it throws an error before it can add a card. The [Show a component](../guides/operations/show-a-component.md) operation page gives the API details and the errors.
