# The Mugham book

Build a library loan desk one step at a time. Start with the first chapter and read the chapters in order. Use the [glossary](glossary.md) for terms and the [operation pages](../guides/README.md#operations) for API details. The [loan desk example](../../examples/book/README.md) lists the files of each step.

To write the code yourself, use the [tutorial](../../examples/tutorial/README.md). It builds a loan desk in nine steps, and each step links to the chapters that explain it.

The book has seven parts. First you learn how the page shows one answer. Then you use answers in a conversation, let a person act on them, and add data from the application. With those parts in place, you can let the model arrange part of a screen and check how the result looks and works. The last part applies these lessons to a deployed application.

## Part 1. Foundations

1. [The page keeps control](01-the-page-keeps-control.md). Learn why the page chooses the card and its position while the model supplies the answer data.
2. [The catalog and its contracts](02-the-catalog-and-its-contracts.md). Learn how to read a component contract and find the fields that an answer can supply.
3. [Fills and refusals](03-fills-and-refusals.md). Learn how to read a refusal, use the error codes and give a correction message.
4. [Actors and envelopes](04-actors-and-envelopes.md). Learn how an envelope identifies the actor and carries the parts of a message.

## Part 2. Conversations

5. [A thread for the loan desk](05-a-thread-for-the-loan-desk.md). Learn how the thread shows messages from people and agents in order.
6. [Partial and final messages](06-partial-and-final-messages.md). Learn how a stream updates an open message and when the thread marks the message as final.
7. [Provenance and citations](07-provenance-and-citations.md). Learn how to show who wrote an answer and where a person can check its source.
8. [The producer record](08-the-producer-record.md). Learn how the thread can show which producer made an answer and which model and content it used.

## Part 3. Actions

9. [A button with a binding](09-a-button-with-a-binding.md). Learn how page code sets the tool and arguments that a loan renewal can send.
10. [Receipts and retry](10-receipts-and-retry.md). Learn when a renewal shows Done and how the service uses the same idempotency key to avoid a second renewal on retry.
11. [A confirm step](11-a-confirm-step.md). Learn how a person can review the renewal before the kit sends the request.
12. [A form with typed edits](12-a-form-with-typed-edits.md). Learn how a form records what a person changed and the type of each edit.

## Part 4. Data

13. [A source for the loan table](13-a-source-for-the-loan-table.md). Learn how the page supplies a checked figure and rows, and how the table changes its view without changing the source.
14. [A follow-up from a row](14-a-follow-up-from-a-row.md). Learn how the page uses a template to send a question about one loan and marks the row values as data.
15. [An offline source](15-an-offline-source.md). Learn how the application supplies saved loan data and how the kit marks old data as stale.

## Part 5. Adaptive screens

16. [Fill, Arrange and Compose](16-fill-arrange-and-compose.md). Learn what the page keeps under its control and how to choose the lowest level the answer needs.
17. [A policy for the answer area](17-a-policy-for-the-answer-area.md). Learn how the page declares the limits of a tree and what the kit shows when it refuses an answer.
18. [Cases for model answers](18-cases-for-model-answers.md). Learn how to score two fixed answers with the same case and read the result of each check.

## Part 6. Look and access

19. [Tokens and scales](19-tokens-and-scales.md). Learn how one named value gives related parts of the page and its components the same space or type.
20. [Themes and density](20-themes-and-density.md). Learn how to change colors and spacing while the loan data and actions keep their meaning.
21. [Access in different modes](21-access-in-different-modes.md). Learn which access rules the kit provides and how to check the whole desk by hand.

## Part 7. Production

22. [The offline queue](22-the-offline-queue.md). Learn how a pending action stays with its principal and how the age limit and retention control stored records.
23. [The trust boundary](23-the-trust-boundary.md). Learn which inputs the kit checks, which claims the application must verify, and what happens to a late result after a session change.
24. [Check the actor](24-check-the-actor.md). Learn how `requireActor` makes an actor check necessary for each message.
25. [Versions, upgrades and conformance](25-versions-upgrades-and-conformance.md). Learn which contracts stay stable and how to check an upgrade with versioned test cases.

## Function imports

The chapters import the modules of a repository checkout. If your page [includes the kit from the CDN](../guides/one-file.md), import the kit functions from `mugham`. Three names are different there:

- `define` of the components is `defineComponents`.
- `define` of the thread is `defineThread`.
- `read` of the offline source is `readOfflineSource`.

The paths in this table start at the repository root. From a script in `examples/book/`, use `../../src/` for kit modules and `./` for a module in the same directory. The thread module's `define` also defines the kit components. Browser methods and methods on an object such as a thread or queue need no separate import.

| Functions | Module |
| --- | --- |
| `bindFollowUp`, `bindSession`, `bindSource`, `brief`, `checkFill`, `correction`, `createKit`, `fill`, `mount`, `onAction`, `queueActions`, `surface`, `validateArrange`, `validateCompose` | [`src/kit.js`](../../src/kit.js) |
| `define` | [`src/components/index.js`](../../src/components/index.js) |
| `define` | [`src/thread/index.js`](../../src/thread/index.js) |
| `loanService` | [`examples/book/09-renewal-service.js`](../../examples/book/09-renewal-service.js) |
| `makeLoanQueue` | [`examples/book/22-queue.js`](../../examples/book/22-queue.js) |
| `memoryStore`, `openQueue`, `queueFill` | [`src/offline/queue.js`](../../src/offline/queue.js) |
| `read`, `statusFill` | [`src/offline/source.js`](../../src/offline/source.js) |
| `readEnvelope` | [`src/envelope/envelope.js`](../../src/envelope/envelope.js) |
| `readFileSync` | `node:fs` |
| `renewalHandler` | [`examples/book/10-receipts.js`](../../examples/book/10-receipts.js) |
| `showLoanData` | [`examples/book/13-loan-data.js`](../../examples/book/13-loan-data.js) |
| `showLoanSource` | [`examples/book/07-cited-card.js`](../../examples/book/07-cited-card.js) |
| `trustedActor` | [`examples/book/05-events.js`](../../examples/book/05-events.js) |
