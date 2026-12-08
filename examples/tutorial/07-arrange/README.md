# Step 7. An arranged region

## Goal

Let a person show a list of suggestions that fits the rules of one region.

## Concept

A [region](../../../docs/book/glossary.md#region) is a named part of the page. A level sets what an answer can control on the page. At the [Arrange](../../../docs/book/glossary.md#arrange) level, an answer can choose permitted items and their order in the region. The page sets a [policy](../../../docs/book/glossary.md#policy) for the region. The kit checks the whole list before it changes the region. A refusal keeps the earlier content in place.

Read more in [Fill, Arrange and Compose](../../../docs/book/16-fill-arrange-and-compose.md) and [A policy for the answer area](../../../docs/book/17-a-policy-for-the-answer-area.md).

## Code to write

In `loan-desk.html`, add the Desk suggestions section immediately before the Checkpoint section. The `data-mu-region` value names the place for the cards. The paragraph below it will show a refusal if the kit returns one.

<!-- source: index.html -->
```html
    <section id="suggestions" aria-labelledby="suggestions-heading">
      <h2 id="suggestions-heading">Desk suggestions</h2>
      <button id="show-suggestions" type="button" aria-pressed="false">Show suggestions</button>
      <div id="suggestion-cards" data-mu-region="loan-suggestions"></div>
      <p id="suggestion-result" role="status"></p>
    </section>
```

In the module script, replace the line that imports from `mugham` with this line.

<!-- source: index.html -->
```js
import { bindFollowUp, bindSource, defineThread, mount, onAction, surface } from 'mugham';
```

At the end of the module script, add the region policy and the fixture fills. The call to `surface` associates the named region with its container and permits at most two cards. The fills stand for the suggestions an agent could supply.

<!-- source: index.html -->
```js
const suggestions = document.getElementById('suggestions');
const desk = surface(suggestions, {
  actor: helper,
  regions: [{ name: 'loan-suggestions', allow: ['card'], max: 2 }],
});
const hints = [
  { component: 'card', version: '1.1.0', data: { title: 'Return dates', summary: 'Read the Due column in the register.' } },
  { component: 'card', version: '1.1.0', data: { title: 'Renewal', summary: 'Use Renew in the loan section.' } },
];
```

After the fills, add the code that gives the list to the kit. Start with only the first card. The button switches between one card and both cards. Change its pressed state only when the kit accepts the list.

<!-- source: index.html -->
```js
function arrangeSuggestions(items) {
  return desk.arrange({ arrange: 'loan-suggestions', items });
}
arrangeSuggestions(hints.slice(0, 1));

const showSuggestions = document.getElementById('show-suggestions');
showSuggestions.addEventListener('click', () => {
  const show = showSuggestions.getAttribute('aria-pressed') === 'false';
  const errors = arrangeSuggestions(show ? hints : hints.slice(0, 1));
  document.getElementById('suggestion-result').textContent = errors.join(' ');
  if (!errors.length) showSuggestions.setAttribute('aria-pressed', String(show));
});
```

Set the checkpoint button's `data-checkpoint` to `7` and its text to **Check step 7**.

## Expected result

Save and reload. **Desk suggestions** shows **Return dates**. Select **Show suggestions**. **Renewal** appears after **Return dates**. Select the same button again to show one card.

## Break it

Replace the second object in `hints`, the one with `title: 'Renewal'`, with `{ component: 'fact', version: '1.0.0', data: { label: 'Loan', value: 'L-1' } },`. Save, reload and select **Show suggestions**. A fact is a kit component that gives a label and a value. This region permits cards, so the first card stays in place and the paragraph shows this text.

```text
items[1].component: the region loan-suggestions does not permit fact
```

Restore the Renewal object, save and reload.

## Checkpoint

Select **Check step 7**. It checks the order of the two cards and the view with one card. It puts the region back in the view you started with.

## Full solution

Compare your page with the [full solution](index.html).

You can now give an answer control over one region within the limits of page code.
