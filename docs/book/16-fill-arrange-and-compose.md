# Chapter 16. Fill, Arrange and Compose

The loan desk has one card for the return date and one table for the register. These places work when the page knows what a person will ask. A person can also ask for the return date and how to renew in one question. The answer can need two cards, in an order that depends on the question. A question about several loans can need a count and a table shown together. The page needs a way to give the model these choices while keeping its own controls in place.

## Give the model the smallest choice it needs

[Fill](glossary.md#fill-level) is the level you used in chapter 1. The page chooses a component and a place for it. The answer supplies the fields. If a date and a title answer the question, give the data to one card. The model does not need to decide which component will show it. The person can find the answer in the same place each time.

[Arrange](glossary.md#arrange) lets the model choose which permitted components to use and the order to show them in. The page declares a [region](glossary.md#region) with a name, a list of components and an item limit. For a question about a return date and a renewal, the model can give one card for each subject. The kit puts the cards in that region in the order of the answer. The renewal button beside the original answer still comes from page code.

[Compose](glossary.md#compose) lets the model group permitted components inside a declared [area](glossary.md#area). The output is a [tree](glossary.md#tree). A tree starts with a root and can give it children. A stack, grid or tabs can hold children. A card or table can be a child. The page decides which groups the model can use and what each group can hold. This lets the answer show a count and a table as one group when a flat list is insufficient. Chapter 17 shows how to set those limits.

Choose the lowest [level of control](glossary.md#level-of-control) that can answer the question. If all you need is a different date, Fill has enough choice. If the answer needs a variable list, Arrange lets the model choose the list without choosing groups. Use Compose when the groups do work for the reader, such as putting two different views behind tabs. Each choice that the page keeps makes the result easier for the developer to review. The page still chooses which part of the screen can change.

<!-- diagram -->
```text
Fill     Page places one component
         Model supplies the fields

Arrange  Page declares a region, permitted items and an item limit
         Model supplies the items in order

Compose  Page declares an area, permitted children and tree limits
         Model supplies the tree of layout parts and components
```

At Fill, the page places a component and the model supplies its fields. At Arrange, the page declares a region, permitted items and an item limit. The model supplies the items in order. At Compose, the page declares an area, permitted children and tree limits. The model supplies a tree of layout parts and components. Each step gives the model another choice inside limits that the page sets.

## Compare the three levels

| Level | What the page declares | What the model gives | What the kit checks | When to use it |
| --- | --- | --- | --- | --- |
| Fill | The component, its place and any bindings. | Data for that component. | Its fill contract. The element also checks its own rules and any applicable bindings. | The page knows which component must show the answer. |
| Arrange | A named region, permitted components, an item limit and any action bindings. | The region name and an ordered list of items. An action item names a binding ID. | The list, each fill, the permitted components, action bindings and composition rules. The page call checks its region and elements too. | The answer needs a list whose contents or order can vary. |
| Compose | A named area, permitted components and children, depth and node limits, and any fixed content or bindings. | The area name and a tree with a root. The tree can name permitted bindings. | The tree, its limits, each node and the rules for its bindings. The page call also checks its area and the state of the page. | The answer needs groups or tabs inside the area. |

The basic Fill contract is stable. Arrange uses `surface().arrange` and `validateArrange` and is in release 1.2.0. The Compose method `surface().compose`, the check `validateCompose`, and the declaration keys `compose`, `fixed` and `sources` are experimental in release 1.3. The Compose schema is also experimental. Its error codes are stable. The bound value options `values` and `bound` from chapter 13 are experimental where the kit helpers accept them. [Kit helpers](../../src/kit.md) and the [tree contract](../contracts/tree.md#levels) give the API details and status.

## Add a region for the answer

Copy the chapter 15 page to `16-loan-desk.html` and change the module path. Add the adaptive section inside `main`, after the saved record section. The button labels are from page code. They choose which fixed fixture to give the kit.

<!-- source: examples/book/16-loan-desk.html -->
```html
    <section id="adaptive-screen" aria-labelledby="adaptive-heading">
      <h2 id="adaptive-heading">Adaptive answer</h2>
      <button type="button" id="show-answer">Show list answer</button>
      <button type="button" id="try-refused">Try a long list</button>
      <p id="adaptive-result" role="status"></p>
      <div id="adaptive-area" data-mu-region="loan-answer"></div>
    </section>
```

Start `16-loan-desk.js` with the imports below. The chapter 15 import keeps the loan desk and its saved record on the page. Use the kit helpers and the shared helper actor to mount a fixed card in the new region, as at Fill. It calls `surface` after the card is in the region so the card is the default content. The region name in the declaration must match the name in the HTML. The page supplies the actor for both cards in the list, so their fills give no authorship slot.

<!-- source: examples/book/16-loan-desk.js -->
```js
import './15-loan-desk.js';
import { fill, mount, surface } from '../../src/kit.js';
import { helper } from './13-loan-data.js';

const root = document.getElementById('adaptive-screen');
const parent = document.getElementById('adaptive-area');
mount('card', { title: 'Return date', date: '2026-05-06', date_label: 'Due' }, { parent, actor: helper });

const desk = surface(root, {
  regions: [{ name: 'loan-answer', allow: ['card'], max: 2 }],
  actor: helper,
});
```

After the declaration, give the valid answer as an ordered list. The **Show list answer** button passes that list to `show`. **Try a long list** passes the same two cards with a third card added. Both buttons use the same `arrange` call and put its errors in `adaptive-result`.

<!-- source: examples/book/16-loan-desk.js -->
```js
const items = [
  fill('card', { title: 'Return dates', summary: 'Use the Due column in the loan register.' }),
  fill('card', { title: 'Renewal', summary: 'Use Renew next to the original answer.' }),
];

const result = document.getElementById('adaptive-result');
function show(items) {
  const errors = desk.arrange({ arrange: 'loan-answer', items });
  result.textContent = errors.join('\n');
}

document.getElementById('show-answer').addEventListener('click', () => show(items));
document.getElementById('try-refused').addEventListener('click', () =>
  show([...items, fill('card', { title: 'Extra card' })]));
```

Open `/examples/book/16-loan-desk.html`. First you see the single date card in the adaptive section. Select **Show list answer**. The two cards replace it. Renew and the note form still have their places outside this section.

## Limits and common errors

Select **Try a long list**. The fixture adds a third card to a region with room for two. You see `items: must be a list of 1 to 2 fills` in the status above the region. The earlier answer stays. If you try the long list first, the fixed date card stays. The book test checks both cases. A limit applies to the answer as a whole, even when each card has valid data.

## What you know now

Fill varies the fields. Arrange varies a list. Compose varies a tree. The page sets the places and limits at each level.

[Chapter 17](17-a-policy-for-the-answer-area.md) shows how the page declares an area and checks a tree before it replaces the answer.
