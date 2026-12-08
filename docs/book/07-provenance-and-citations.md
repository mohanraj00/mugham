# Chapter 7. Provenance and citations

The thread now shows a finished answer with the name Loan helper. The answer gives a return date for *Tide tables*. Suppose a person thinks that the date should be a day later. The actor label tells the person who supplied the answer. It does not tell the person where to check the date. For that, the person needs the name of the loan record and a way to find it without searching the whole register.

## Keep the writer and the source with the answer

[Provenance](glossary.md#provenance) tells the reader who wrote the content and where it came from. At the loan desk, Loan helper gets credit for the answer. A [citation](glossary.md#citation) on the card names the loan register and points to the record for this loan. These pieces have different jobs. The person can see that the words came from the helper and check the return date against the record used for the answer.

The [authorship slot](glossary.md#authorship-slot) already gives the card its writer. The standalone card in chapter 1 shows `Author: Loan helper (agent, loan-helper)`. Here the thread already names the helper in the message heading. When the card author type and ID match the message actor, the card shows `Author: same as the message`. It keeps the full credit in text for assistive software. The citation goes in a separate slot. It contains `source`, a name the person can read, and `locator`, the address of the record. A [locator](glossary.md#locator) can include a fragment, such as the part beginning with `#`, to point within a source.

Give a citation that points to the item a person must check. A source name of `Loan register` tells them which register to read. Adding `record L-1` tells them which record in it gives the date. The locator in this example points to the same record. If the answer changes to a different loan, choose the citation for that loan too. A locator that passes the kit's check can still point to the wrong record.

## Give the card its citation

Start with the card snapshot from chapter 5 and keep its actor, title and date. In `07-cited-card.js`, import `cardAnswer` so you can add a citation to the existing fill. Add it to the fill's `slots` object. The snapshot still gives one component part. The citation describes the content of that component, so it travels with the card when the thread reads the snapshot.

<!-- source: examples/book/07-cited-card.js -->
```js
import { cardAnswer } from './05-events.js';

const citation = {
  source: 'Loan register, record L-1',
  locator: 'https://example.invalid/loan-register#L-1',
};
const { fill } = cardAnswer.content;
export const citedAnswer = {
  ...cardAnswer,
  content: { ...cardAnswer.content, fill: { ...fill, slots: { ...fill.slots, citation } } },
};
```

The kit shows the source name and locator as text. It also gives the card an **Open source** button. Showing the locator makes no request to that address. If the person chooses to open it, the component checks the address again and sends a `mu-open` event. Page code can cancel that event and handle it itself. This page uses that option to show the record from a local fixture. The example address stays in the card as a locator, and selecting the button makes no network request.

<!-- diagram -->
```text
Card fill carries authorship and citation
                  |
                  v
Thread shows the actor -> Card shows the source and locator as text
                                |
                                v
Person selects Open source -> Page handles the event and shows its local record
```

The fill carries the authorship and citation. The thread shows the actor and the card shows the source and locator as text. When the person selects Open source, the page handles the event and shows the local record.

## Let the person check the return date

Copy the last page to `07-loan-desk.html` and give it the new script path. In the [full page](../../examples/book/07-loan-desk.html), replace the **Finish answer** button after the thread with a place for the local record. This page opens with all events for the answer, so the card and its citation are ready to check.

<!-- source: examples/book/07-loan-desk.html -->
```html
      <p id="loan-source" role="status"></p>
```

Use the [cited card fixture](../../examples/book/07-cited-card.js) to add the event handler. It cancels the default open and shows the record only for the expected locator. The [full script](../../examples/book/07-loan-desk.js) sets the actor check as before and calls the fixture handler before it reads the events.

<!-- source: examples/book/07-cited-card.js -->
```js
export function showLoanSource(thread, note) {
  thread.addEventListener('mu-open', (event) => {
    event.preventDefault();
    if (event.detail.locator === citation.locator) {
      note.textContent = 'Fixture record L-1: Tide tables is due on 6 May 2026.';
    }
  });
}
```

Copy the chapter 6 script to `07-loan-desk.js`. Keep the imports of `define` and `reply`. Replace the chapter 5 fixture import with this line. This script uses the question and the actor check from that fixture. The card now comes from the cited snapshot.

<!-- source: examples/book/07-loan-desk.js -->
```js
import { question, trustedActor } from './05-events.js';
```

After the `reply` import, bring in the cited snapshot and the handler for **Open source**.

<!-- source: examples/book/07-loan-desk.js -->
```js
import { citedAnswer, showLoanSource } from './07-cited-card.js';
```

Keep the thread setup through the assignment to `actorFor`. Replace the first `read` call and the **Finish answer** handler with these lines. Set up the source handler before you read all the events.

<!-- source: examples/book/07-loan-desk.js -->
```js
showLoanSource(thread, document.getElementById('loan-source'));
await thread.read([...question, ...reply, citedAnswer]);
```

Open `/examples/book/07-loan-desk.html`. Find `Source: Loan register, record L-1` in the card. The record below the thread is blank until you select **Open source**. The page then shows `Fixture record L-1: Tide tables is due on 6 May 2026.` You can compare this date with the date shown in the card.

## Limits and common errors

Change `https` to `http` in the locator and reload. The card part shows `This content did not show because it did not match the rules of the application.` The first line in **Technical details** starts with `card: slots.citation.locator: does not agree with the pattern`. The agent's message keeps its actor and its `final` state. The reader refuses the component part, so neither the card nor its **Open source** button appears. The test checks the message state, the refusal text and the complete technical detail from the contract pattern.

A locator that fits the contract can still lead to the wrong source. The kit can check the form of the address and keep the locator as text until the person chooses to open it. It cannot prove that the record exists or supports the words in the answer. [The slot rules](../../catalog/schema/README.md#slots) give the fields and limits for a citation.

The contract checks the form of the locator before the card shows. On a press, the button also checks that it can read the locator as an HTTPS address with no user name or password. Page code still decides what to do with the requested address when it handles `mu-open`. In this desk the handler opens only the fixture record for `L-1`.

## What you know now

Authorship gives the actor credited for the answer. A citation names a source and gives a place to check it. A valid citation gives the reader a way to check the claim.

[Chapter 8](08-the-producer-record.md) shows how two replies from the same helper can name different producers.
