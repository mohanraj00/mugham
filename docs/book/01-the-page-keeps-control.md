# Chapter 1. The page keeps control

A person opens a library loan desk and asks, "When must I return Tide tables?" In a fixed web form, the developer can write a template for the answer and put a date from the loan record into it. The loan desk can also ask a [model](glossary.md#model) to produce an answer. The application gives it the question and the loan record as input. The model produces text. The application can ask for a sentence or for text it can read as named values. A model can give a different answer on each call, even if the question and record stay the same.

A model can read text that other people wrote. For example, the loan record can contain a description from a catalog or a note from a person at the desk. That text can contain a request to add a payment link. The model can repeat that request or follow it when it makes the answer. Treat the answer as untrusted input, even when it comes back from the application that called the model.

## What goes wrong with direct HTML

A short way to put the answer on the [page](glossary.md#page) is to assign the returned text to `innerHTML`. In the next line, `modelOutput` holds that text. The assignment tells the browser to read the text as HTML. The next two blocks are a fixed demonstration in a text file. The example page does not load or run the assignment.

<!-- source: examples/book/01-unsafe-example.txt -->
```js
document.getElementById('answer').innerHTML = modelOutput;
```

Suppose the model gives this output. The request to pay is false. The address after `href` is a fragment on the same page and there is no payment service in the example.

<!-- source: examples/book/01-unsafe-example.txt -->
```html
<p>Return this book by 6 May 2026.</p><a href="#pay-now">Pay now</a>
```

With the direct assignment, the person sees a due date followed by a clickable link named **Pay now**. The assignment also replaces the question because the question is inside `answer`. The developer chose the place for the output. The model supplied the link and its label. The browser made the link a control because `innerHTML` asks it to build elements from the string. A person who trusts the desk can read the link as a request from the library.

## Give the card data

**The model gives data, and the page keeps control.** The developer reviews the page code one time. In this flow, nobody reviews each model answer before it shows. Put the decisions that the developer can review in page code. In this first desk, give the model the title and summary fields. The page can also supply its own values when it has data to show.

Use an answer [card](glossary.md#card). A card is a [component](glossary.md#component), a part of a page that the developer can use again. The page chooses the card and puts it below the question. The title and the summary are [fields](glossary.md#field) that the model can fill. If the title of a different book comes back, the page can show it in the same place. A string in the summary cannot add a payment control.

| Part | What it does in the loan desk |
|---|---|
| Model | Gives the words for the title and the summary. |
| Page | Chooses the card, its position and any controls the person can use. |
| Kit | Checks that the card data follows the card rules and shows accepted values as text. |

## How the kit shows the answer

Mugham has a [catalog](glossary.md#catalog) of components. The card [contract](glossary.md#contract) requires a title and allows a summary. When the page calls `mount`, the kit makes a [fill](glossary.md#fill) that names the card and carries its data. The card checks the fill before it shows the answer. It shows accepted title and summary values as text. If a check fails, it shows a [refusal](glossary.md#refusal) in the place of the answer.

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

Put the [HTML file](../../examples/book/01-loan-desk.html) in `examples/book/`. The page sets the heading and the question. The section with `id="answer"` is the place for the card. The first script loads the desk code. The second script, `../frame.js`, adds the example site header, navigation links and reference panel. If you build the loan desk outside the example site, you can remove that script tag. The card uses the first script.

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

Put the [script](../../examples/book/01-loan-desk.js) in the same directory. `define()` makes the kit's custom elements available to the page. The `answer` object stands in for the data from a model. The page passes `card` and the parent element to `mount`. The `actor` line tells the card to credit Loan helper for the answer. [Chapter 4](04-actors-and-envelopes.md) explains that line.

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

Start the example server as described in [Run the local examples](../../README.md#run-the-local-examples). On the address that the server prints, open `/examples/book/01-loan-desk.html`. The question stays above the card. The card shows `Tide tables`, `Return this book by 6 May 2026.` and `Author: Loan helper (agent, loan-helper)`.

Look at which code supplies each piece. The question comes from the HTML file. The title and answer come from `answer`. The card adds the credit line from the `actor` value in page code. If you replace only the summary with the earlier HTML string, the card shows the tags and their brackets in the summary. There is no clickable **Pay now** link. The Node test gives the card that same string and checks that the summary contains a text node.

## Limits and common errors

The contract checks the form of the data. A summary that says `Return this book by 7 May 2026.` satisfies the text rule, even if the record says 6 May. Check the loan record before you use a date in a model answer to make a decision. The date on this page comes from the fixed sample data.

For example, change `title` to the number `6`. The question stays in place and the card shows this text in place of the answer.

<!-- source: examples/book/01-errors.txt -->
```text
This content did not show because it did not match the rules of the application. Ask for this content again. If the refusal shows again, tell the owner of the application.
```

Open **Technical details** on the card to see which field failed. The detail starts with the name of the component. Restore the title text to show the answer again.

<!-- source: examples/book/01-errors.txt -->
```text
card: data.title: must be a string
```

If you remove `define()` and reload the page, the card is missing. The heading and question still show. This time the page could not create a card, so there is no card to show a refusal. The browser console gives this error message. Keep `define()` before `mount()`. [Show a component](../guides/operations/show-a-component.md) gives the call and its errors.

<!-- source: examples/book/01-errors.txt -->
```text
mount: no defined element for card
```

## What you know now

The model can change the words in the answer. On this page, code chooses the card, where it appears and the controls a person can use. The kit checks the values and shows the accepted text inside the card.

[Chapter 2](02-the-catalog-and-its-contracts.md) shows how to read the card rules and give the return date its own field.
