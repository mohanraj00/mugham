# The loan desk example

The [book](../../docs/book/README.md) builds a library loan desk with synthetic data. The first loan is `L-1`, for the book *Tide tables*. Each step adds to the same desk.

## Part 1. Foundations

1. [Show the answer card](../../docs/book/01-the-page-keeps-control.md). Put a fixed question on the page and show the answer in a card. The [page](01-loan-desk.html) loads the [script](01-loan-desk.js) for this step.
2. [Read the card contract](../../docs/book/02-the-catalog-and-its-contracts.md). The [page](02-loan-desk.html) and [script](02-loan-desk.js) give the answer a date field with the label `Due`.
3. [Check a fill](../../docs/book/03-fills-and-refusals.md). The [page](03-loan-desk.html) and [script](03-loan-desk.js) show a refusal and a correction message, then show the corrected answer.
4. [Give the answer a message](../../docs/book/04-actors-and-envelopes.md). The [page](04-loan-desk.html) and [script](04-loan-desk.js) show the actor and answer from a checked envelope. Part 2 will put messages in a thread.

## Part 3. Actions

9. Add a Renew button. Bind it to the renewal tool and give the loan ID as an argument in page code.
10. Add a fixture for the API of the renewal service. Make one reply fail to reach the page. Show Pending. Retry with a new request ID and the same idempotency key. Show Done after the receipt comes back.
11. Add a confirm step. Show the loan and the renewal the person is about to request. Check that Cancel sends no request.
12. Add a loan note form. Give an editable field a correction edit, a judgment or an override. Check which values the typed edit records and when the form saves the edit.

## Part 6. Look and access

19. Use the kit spacing and type scales for the heading, answer and controls. Check the CSS custom properties for the tokens you use.
20. Apply a theme pack. Add page controls for light and dark mode and for comfortable and compact density. Check that the controls keep their labels.
21. Move through the desk with the keyboard and check the focus mark. Check accessible names and status text with a screen reader. Check the controls and status in forced colors and reduced motion.
