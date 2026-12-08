# Step 1. A card and its fill

## Goal

Show the return date of loan `L-1` on a card below the question.

## Concept

A [card](../../../docs/book/glossary.md#card) is a [component](../../../docs/book/glossary.md#component), a reusable part of a page. Your page chooses where the card goes. The [fill](../../../docs/book/glossary.md#fill) supplies its data. A [model](../../../docs/book/glossary.md#model) can generate data for a fill. In this step you write a [fixture](../../../docs/book/glossary.md#fixture), a fixed sample that gives you the same values on each reload.

The [contract](../../../docs/book/glossary.md#contract) gives the rules for the card. It comes from the [catalog](../../../docs/book/glossary.md#catalog), the set of contracts that the kit supplies. Each [field](../../../docs/book/glossary.md#field) is a named value in the fill. The card needs a text title and takes a date in year, month, day order. These rules give the date its own place on the card. When a value fails a rule, the card shows a [refusal](../../../docs/book/glossary.md#refusal) that tells the person what to do next.

Read more in [The page keeps control](../../../docs/book/01-the-page-keeps-control.md), [The catalog and its contracts](../../../docs/book/02-the-catalog-and-its-contracts.md) and [Fills and refusals](../../../docs/book/03-fills-and-refusals.md).

## Code to write

Open your `loan-desk.html` in a text editor. Add the card after the heading with `id="loan-heading"`, inside the same section. The page now gives the answer a fixed place.

<!-- source: index.html -->
```html
      <mu-card id="loan-card"></mu-card>
```

The page has two `script` elements. The first one, in the head, has `type="importmap"`. It tells the browser where to find `mugham`. It holds only JSON, so leave it as it is. If you add code to it, no script on the page can load.

Find the second one, with `type="module"`, near the bottom of the file. It is below the comment `Write your JavaScript in the script below.` Each step puts its JavaScript there. Keep the line that imports `tutorial-checkpoint`. Add this code below it. The call registers the kit's custom elements so the browser can use `mu-card`.

<!-- source: index.html -->
```js
import { defineComponents } from 'mugham';

defineComponents();
```

Add this code below `defineComponents()`. The [contract version](../../../docs/book/glossary.md#contract-version) tells the kit which version the fill uses. Set `date_label` to `Due` and `collapsible` to `true`. This gives the person a control that hides or shows the date.

An [actor](../../../docs/book/glossary.md#actor) identifies a writer by type and ID. Our sample [agent](../../../docs/book/glossary.md#agent) represents the program that gives the answer. Its name is Loan helper. The fill's [authorship slot](../../../docs/book/glossary.md#authorship-slot) gives the same identity as credit for the card.

<!-- source: index.html -->
```js
const helper = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
const answer = {
  component: 'card',
  version: '1.1.0',
  data: {
    title: 'Tide tables',
    date: '2026-05-06',
    date_label: 'Due',
    collapsible: true,
  },
  slots: { authorship: helper },
};
```

Add these lines after the `answer` declaration, before the closing script tag. Give the card the actor from page code first. The card can then check that the author in the fill agrees with that actor. When you assign the fill, the card checks the data and shows the result.

<!-- source: index.html -->
```js
const card = document.getElementById('loan-card');
card.actor = helper;
card.fill = answer;
```

## Expected result

Save the file and reload your page. Below **When must I return Tide tables?**, the card shows **Tide tables**, `Due: 2026-05-06` and `Author: Loan helper (agent, loan-helper)`. Select the arrow button on the card to hide the date. Select it again to show the date.

## Break it

In the module script, replace `title: 'Tide tables',` with `title: 6,`. Save the file and reload. The title must be text, so the kit refuses the card and shows this status in its place.

```text
This content did not show because it did not match the rules of the application.
Ask for this content again. If the refusal shows again, tell the owner of the application.
```

Open **Technical details** to see the field and the rule it broke.

```text
card: data.title: must be a string
```

Restore `title: 'Tide tables',`, save and reload.

## Checkpoint

Select **Check step 1**. The checkpoint looks for the question, the card title and the return date. It operates the card control and restores the starting position. All checks must show Pass.

## Full solution

Compare your page with the [full solution](index.html). The head of the solution uses the local files of the repository.

You now know how to put a card on a page and give it data that follows its contract. You can find the field that the kit refused.
