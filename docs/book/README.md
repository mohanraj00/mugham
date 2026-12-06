# The Mugham book

Build a library loan desk one step at a time. Start with the first chapter and read the chapters in order. Use the [glossary](glossary.md) for terms and the [operation pages](../guides/README.md#operations) for API details. The [loan desk example](../../examples/book/README.md) gives the planned steps.

The book keeps the seven parts in the issue order. First you learn how the page shows one answer. Then you use answers in a conversation, let a person act on them, and add data from the application. With those parts in place, you can let the model arrange part of a screen and check how the result looks and works. The last part applies these lessons to a deployed application.

## Part 1. Foundations

1. [The page keeps control](01-the-page-keeps-control.md). Learn why the page chooses the card and its position while the model supplies the answer data.
2. The catalog and its contracts (not written yet). Learn how to read a component contract and find the fields that an answer can supply.
3. Fills and refusals (not written yet). Learn how the kit checks a fill and what the card shows when a check fails.
4. Actors and envelopes (not written yet). Learn how an envelope identifies the actor and carries the parts of a message.

## Part 2. Conversations

1. A thread for the loan desk (not written yet). Learn how the thread shows messages from people and agents in order.
2. Partial and final messages (not written yet). Learn how a stream updates an open message and when the thread marks the message as final.
3. Provenance and citations (not written yet). Learn how to show who wrote an answer and where a person can check its source.
4. The producer record (not written yet). Learn how the thread can show which producer made an answer and which model and content it used.

## Part 3. Actions

1. A button with a binding (not written yet). Learn how page code sets the tool and arguments that a loan renewal can send.
2. Receipts and retry (not written yet). Learn when a renewal shows Done and how the service uses the same idempotency key to avoid a second renewal on retry.
3. A confirm step (not written yet). Learn how a person can review the renewal before the kit sends the request.
4. A form with typed edits (not written yet). Learn how a form records what a person changed and the type of each edit.

## Part 4. Data

1. A source for the loan table (not written yet). Learn how the page supplies rows and how the table sorts, filters and pages them.
2. A follow-up from a row (not written yet). Learn how the page uses a template to send a question about one loan and marks the row values as data.
3. An offline source (not written yet). Learn how the application can supply saved loan data when a fetch fails and how the kit marks old data as stale.

## Part 5. Adaptive screens

1. Fill, Arrange and the Compose draft (not written yet). Learn when to keep a fixed card, when to allow an ordered list in one region and what the Compose draft proposes.
2. A policy for the answer region (not written yet). Learn how the page limits the components and actions in a region and how the kit checks the arrangement.
3. Cases for model answers (not written yet). Learn how to use the same cases to score outputs against the rules of the page.

## Part 6. Look and access

1. Tokens and scales (not written yet). Learn how to use the kit spacing and type scales to give related items a consistent look.
2. Themes and density (not written yet). Learn how page code sets the colors and spacing of the loan desk.
3. Access in different modes (not written yet). Learn how to check the desk with a keyboard, a screen reader, forced colors and reduced motion.

## Part 7. Production

1. The offline queue (not written yet). Learn how a pending action stays with its principal and how the age limit and retention control stored records.
2. The trust boundary (not written yet). Learn which inputs the kit checks and which claims and requests the application must verify.
3. Check the actor (not written yet). Learn how `requireActor` makes an actor check necessary for each message.
4. Versions, upgrades and conformance (not written yet). Learn which contracts stay stable and how to check an upgrade with versioned test cases.
