# The loan desk example

The [book](../../docs/book/README.md) builds a library loan desk with synthetic data. The first loan is `L-1`, for the book *Tide tables*. Each step adds to the same desk.

## Part 1. Foundations

1. [Show the answer card](../../docs/book/01-the-page-keeps-control.md). Put a fixed question on the page and show the answer in a card. The [page](01-loan-desk.html) loads the [script](01-loan-desk.js) for this step.
2. [Read the card contract](../../docs/book/02-the-catalog-and-its-contracts.md). The [page](02-loan-desk.html) and [script](02-loan-desk.js) give the answer a date field with the label `Due`.
3. [Check a fill](../../docs/book/03-fills-and-refusals.md). The [page](03-loan-desk.html) and [script](03-loan-desk.js) show a refusal and a correction message, then show the corrected answer.
4. [Give the answer a message](../../docs/book/04-actors-and-envelopes.md). The [page](04-loan-desk.html) and [script](04-loan-desk.js) show the actor and answer from a checked envelope.

## Part 2. Conversations

5. [Show the question and answer in a thread](../../docs/book/05-a-thread-for-the-loan-desk.md). The [page](05-loan-desk.html) and [script](05-loan-desk.js) read [local events](05-events.js) for a person's question and the helper's card. The [refusal fixture](05-refusal.txt) gives the result for a missing actor.
6. [Finish a partial answer](../../docs/book/06-partial-and-final-messages.md). The [page](06-loan-desk.html) and [script](06-loan-desk.js) split the [reply events](06-events.js) so that the person can see the partial text before they finish it.
7. [Give the card a source](../../docs/book/07-provenance-and-citations.md). The [page](07-loan-desk.html) and [script](07-loan-desk.js) use a [cited card](07-cited-card.js) and show a local record when the person selects Open source.
8. [Name two producers](../../docs/book/08-the-producer-record.md). The [page](08-loan-desk.html) and [script](08-loan-desk.js) give the helper's text and card their own producer records. The [refusal fixture](08-refusal.txt) gives the result of a record on a person's message.

## Part 3. Actions

Chapter 9 starts from the single answer page of chapter 4 so the page can bind and send the renewal beside that card.

9. [Bind a renewal](../../docs/book/09-a-button-with-a-binding.md). The [page](09-loan-desk.html) and [script](09-loan-desk.js) send the bound tool and loan ID to a [local service fixture](09-renewal-service.js). The [test fills](09-refusals.json) give a tool or the wrong label. The [refusal text](09-refusals.txt) records the expected details.
10. [Lose a reply and retry](../../docs/book/10-receipts-and-retry.md). The [page](10-loan-desk.html) and [script](10-loan-desk.js) use a [handler](10-receipts.js) that keeps the first receipt under the key and returns it on Retry.
11. [Ask for confirmation](../../docs/book/11-a-confirm-step.md). The [page](11-loan-desk.html) and [script](11-loan-desk.js) show the effect of the renewal and check that a person accepts it before the request goes out.
12. [Record a typed edit](../../docs/book/12-a-form-with-typed-edits.md). The [page](12-loan-desk.html) and [script](12-loan-desk.js) send the chosen edit type with the note and show the result of the receipt.

## Part 4. Data

13. [Show the loan register](../../docs/book/13-a-source-for-the-loan-table.md). The [page](13-loan-desk.html) and [script](13-loan-desk.js) add a table and an open loan count from the [local data fixture](13-loan-data.js).
14. [Ask about one row](../../docs/book/14-a-follow-up-from-a-row.md). The [page](14-loan-desk.html) and [script](14-loan-desk.js) add a row control and show the follow-up template and row value separately.
15. [Read a saved loan](../../docs/book/15-an-offline-source.md). The [page](15-loan-desk.html) and [script](15-loan-desk.js) add a saved record, a fixed clock and a status that shows when the record is too old.

## Part 5. Adaptive screens

16. [Choose a level of control](../../docs/book/16-fill-arrange-and-compose.md). The [page](16-loan-desk.html) and [script](16-loan-desk.js) add a fixed card and replace it with an arranged list of two cards.
17. [Declare an answer area](../../docs/book/17-a-policy-for-the-answer-area.md). The [page](17-loan-desk.html) and [script](17-loan-desk.js) use the [surface policy](17-loan-policy.js) to show the [accepted tree](17-accepted.json) and keep the current answer when they get the [refused tree](17-refused.json).
18. [Score the fixed answers](../../docs/book/18-cases-for-model-answers.md). The [case](18-cases/loan-answer.json) scores both trees through a [local command](18-fixed-answer.mjs). The [page](18-loan-desk.html) and [script](18-loan-desk.js) display the checked scores.

## Part 6. Look and access

19. [Use the space and type scales](../../docs/book/19-tokens-and-scales.md). The [page](19-loan-desk.html) and [style sheet](19-loan-desk.css) group the answer and note form with one spacing token. The [script](19-loan-desk.js) loads the chapter 12 desk.
20. [Change the look and density](../../docs/book/20-themes-and-density.md). The [page](20-loan-desk.html) loads a theme pack and the [script](20-loan-desk.js) sets the color mode and density from the page controls.
21. [Check access in different modes](../../docs/book/21-access-in-different-modes.md). The [page](21-loan-desk.html) adds a route to the loan actions. The [script](21-loan-desk.js) keeps the same desk for the keyboard, screen reader, forced colors and reduced motion checks.

## Part 7. Production

22. [Keep a renewal pending](../../docs/book/22-the-offline-queue.md). The [page](22-loan-desk.html) and [script](22-loan-desk.js) use a [local queue fixture](22-queue.js) and a fixed clock to show pending, expired and accepted requests.
23. [Switch readers](../../docs/book/23-the-trust-boundary.md). The [page](23-loan-desk.html) and [script](23-loan-desk.js) show the new reader's thread and queue and discard the old reader's late answer.
24. [Require the actor hook](../../docs/book/24-check-the-actor.md). The [page](24-loan-desk.html) and [script](24-loan-desk.js) compare an answer from the checked helper with a refusal when the hook is missing.
25. [Check an upgrade](../../docs/book/25-versions-upgrades-and-conformance.md). The [complete page](25-loan-desk.html) and [script](25-loan-desk.js) try three card fill versions. The [checked command](25-conformance.txt) runs the selected conformance cases.
