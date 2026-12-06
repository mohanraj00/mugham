# The loan desk example

The [book](../../docs/book/README.md) builds a library loan desk with synthetic data. The first loan is `L-1`, for the book *Tide tables*. Each step adds to the same desk.

## Part 1. Foundations

1. [Show the answer card](../../docs/book/01-the-page-keeps-control.md). Put a fixed question on the page and show the answer in a card. The [page](01-loan-desk.html) loads the [script](01-loan-desk.js) for this step.
2. [Read the card contract](../../docs/book/02-the-catalog-and-its-contracts.md). The [page](02-loan-desk.html) and [script](02-loan-desk.js) give the answer a date field with the label `Due`.
3. [Check a fill](../../docs/book/03-fills-and-refusals.md). The [page](03-loan-desk.html) and [script](03-loan-desk.js) show a refusal and a correction message, then show the corrected answer.
4. [Give the answer a message](../../docs/book/04-actors-and-envelopes.md). The [page](04-loan-desk.html) and [script](04-loan-desk.js) show the actor and answer from a checked envelope. Part 2 will put messages in a thread.

## Part 3. Actions

9. [Bind a renewal](../../docs/book/09-a-button-with-a-binding.md). The [page](09-loan-desk.html) and [script](09-loan-desk.js) send the bound tool and loan ID to a [local service fixture](09-renewal-service.js). The [test fills](09-refusals.json) give a tool or the wrong label. The [refusal text](09-refusals.txt) records the expected details.
10. [Lose a reply and retry](../../docs/book/10-receipts-and-retry.md). The [page](10-loan-desk.html) and [script](10-loan-desk.js) use a [handler](10-receipts.js) that keeps the first receipt under the key and returns it on Retry.
11. [Ask for confirmation](../../docs/book/11-a-confirm-step.md). The [page](11-loan-desk.html) and [script](11-loan-desk.js) show the effect of the renewal and check that a person accepts it before the request goes out.
12. [Record a typed edit](../../docs/book/12-a-form-with-typed-edits.md). The [page](12-loan-desk.html) and [script](12-loan-desk.js) send the chosen edit type with the note and show the result of the receipt.

## Part 6. Look and access

19. Use the kit spacing and type scales for the heading, answer and controls. Check the CSS custom properties for the tokens you use.
20. Apply a theme pack. Add page controls for light and dark mode and for comfortable and compact density. Check that the controls keep their labels.
21. Move through the desk with the keyboard and check the focus mark. Check accessible names and status text with a screen reader. Check the controls and status in forced colors and reduced motion.
