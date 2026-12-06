# The loan desk example

The [book](../../docs/book/README.md) builds a library loan desk with synthetic data. The first loan is `L-1`, for the book *Tide tables*. Each step adds to the same desk.

## Part 1. Foundations

1. [Show the answer card](../../docs/book/01-the-page-keeps-control.md). Put a fixed question on the page and show the answer in a card. The [page](01-loan-desk.html) loads the [script](01-loan-desk.js) for this step.
2. Read the card contract. Add a date with the label `Due` to the same answer. Show the date from its declared field.
3. Check a fill. Use an answer with a missing title to show a refusal. Then give the card a valid fill and show the answer again.
4. Give the answer a message. Put the answer card in an envelope with the helper as its actor. Check the envelope before it goes to the thread in Part 2.

## Part 3. Actions

1. Add a Renew button. Bind it to the renewal tool and the loan ID in page code.
2. Add a fixture for the renewal service. Make one reply fail to reach the page. Retry with the same key, and show one renewal after the receipt comes back.
3. Add a confirm step. Show the loan and the renewal the person is about to request. Check that Cancel sends no request.
4. Add a loan note form. Give one field an edit type. Check that the request records the old value, the new value and the editor, and that the form saves the edit after an accepted receipt.

## Part 6. Look and access

1. Use the kit spacing and type scales for the heading, answer and controls. Check that related items use the same space.
2. Add page controls for light and dark mode and for comfortable and compact density. Apply the settings to the desk and check that the controls keep their labels.
3. Move through the desk with the keyboard, check the names and status text with a screen reader, and check that the controls and status stay clear in forced colors and reduced motion.
