# Chapter 9. A button with a binding

The loan desk answers a question about the return date of *Tide tables*. Now a person wants to renew the loan. The answer card can say that a renewal is possible. The page also needs to let the person request one. This adds a different job for the page. A wrong date in a card can mislead the reader. A wrong request can change the record of a loan.

Suppose the answer gives a button with the words `View return date`. A person expects that button to show information. If the same answer also specifies the operation of the button, it can ask the button to renew the loan. A person can then change the loan when they only wanted to read it. The developer needs to know which operations the page can request and what the person sees before each request.

## Page code binds the tool

A [tool](glossary.md#tool) is a named operation. The desk uses `loan.renew` to request a new return date. The [arguments](glossary.md#arguments) give the inputs of that operation. This desk uses the loan ID `L-1`. The title helps a person recognize the book, but two loans can have the same title. The page takes the ID from the loan that it opened.

The page sets the tool, arguments and button label in an [action binding](glossary.md#action-binding). The arguments go to the service. [Chapter 13](13-a-source-for-the-loan-table.md) shows a binding whose value goes to the display. A [fill](glossary.md#fill) gives the button data and never names a tool. This keeps model output on the same side of the page boundary as the title and summary in chapter 1. The developer can review the operation and its label together in code. A person sees the label and can choose whether to make the request.

The kit checks the same label in two places. The button contract needs a `label` in the fill so it can check the shape of the data. The binding supplies the exact words that the application permits. `Renew` is valid text for the label field, and so is `View return date`. Only `Renew` matches this binding.

This is a case where the contract check from chapter 3 and the check on the element answer different questions. `checkFill` can tell you that `View return date` is text of the permitted length. It does not have the binding of this element. The element checks whether the label disagrees with the operation bound to it. Test the button with its binding when you want to know what a person can actually press.

## How the request leaves the button

The catalog component for this control is `action-button`. When a person presses the button, the kit sends a `mu-action` event. The event carries the [action request](glossary.md#action-request), with the tool and arguments from the binding. Page code can listen with `onAction`. The handler calls the [service](glossary.md#service), which can apply or refuse the renewal. In this lesson a [fixture](glossary.md#fixture) takes the place of that service. It checks that the request names `loan.renew` with `L-1`, and it changes a date from its fixed list when it accepts a renewal. The renewal makes no network request.

`onAction` calls the handler with `(tool, args, id, request, element)`. The first two parameters give the tool and its arguments. The third, `id`, is the request ID for this attempt. The fourth is the full request. The last is the element that sent the request.

The handler gives back a [receipt](glossary.md#receipt). Its required field `ok` is a boolean that reports success or refusal. The optional `message` gives text to show the person. The optional `reference` names a service record. The optional `key` identifies the action across attempts. If the receipt gives a key, it must match the request key. The first fixture uses `ok`, `message` and, on success, `reference`.

<!-- diagram -->
```text
Page binds tool, loan ID and label
              |
              v
Kit checks the button fill and matches its label to the binding
              |
              v
Person presses Renew -> Kit sends the bound request -> Page calls the service
```

The page binds the tool, loan ID and label. The kit checks the button fill and matches its label to the binding. When the person presses Renew, the kit sends the bound request and the page calls the service.

## Add Renew to the loan desk

Copy `04-loan-desk.html` from [chapter 4](04-actors-and-envelopes.md) to `09-loan-desk.html` and change the script path to `09-loan-desk.js`. Keep the chapter 8 thread as its own example. This step uses the standalone page, where the button sits beside the answer card. In the [full page](../../examples/book/09-loan-desk.html), add this element at the end of the answer section, after `message-status`. It is the place for the renewal button.

<!-- source: examples/book/09-loan-desk.html -->
```html
      <div id="renewal"></div>
```

In `09-loan-desk.js`, import the chapter 4 script to show the answer. The loan service is a local [renewal fixture](../../examples/book/09-renewal-service.js). Copy the whole file beside your script. The [full script](../../examples/book/09-loan-desk.js) imports that function. Put the binding in the `action` option of `mount`. Give the button its fill data as the second argument. Page code sets both labels in this example.

<!-- source: examples/book/09-loan-desk.js -->
```js
import './04-loan-desk.js';
import { mount, onAction } from '../../src/kit.js';
import { loanService } from './09-renewal-service.js';
```

<!-- source: examples/book/09-loan-desk.js -->
```js
const binding = {
  tool: 'loan.renew',
  arguments: { loan_id: 'L-1' },
  label: 'Renew',
};
const renew = mount('action-button', { label: 'Renew' }, {
  parent: document.getElementById('renewal'),
  action: binding,
});

const service = loanService();
onAction(renew, (tool, args) => service.renew(tool, args));
```

Open `/examples/book/09-loan-desk.html`. The answer still gives the original date. Select **Renew**. The fixture returns a [receipt](glossary.md#receipt), which reports the result of the request. The button shows `Done: Return Tide tables by 2026-05-20.` The answer card still shows the date from the message that the page loaded. Chapter 10 explains how the button uses the receipt.

## Limits and common errors

The first case in this [test fixture](../../examples/book/09-refusals.json) puts a tool in the button data. The second gives the label `View return date` to the same button with its `Renew` binding. The test assigns each fill to the real button.

<!-- source: examples/book/09-refusals.json -->
```json
{
  "withTool": {
    "component": "action-button",
    "version": "1.0.0",
    "data": { "label": "Renew", "tool": "loan.renew" }
  },
  "withOtherLabel": {
    "component": "action-button",
    "version": "1.0.0",
    "data": { "label": "View return date" }
  }
}
```

In both cases the person sees the [refusal from chapter 1](01-the-page-keeps-control.md#limits-and-common-errors) in place of the button. **Technical details** gives the reason. In the first case the contract does not declare `tool` in the data. In the second case the contract accepts the shape, but the element has a binding with a different label.

<!-- source: examples/book/09-refusals.txt -->
```text
action-button: data.tool: the contract does not declare this field

action-button: data.label: the label is not the label of the application
```

The binding stops a fill from choosing another operation. The service still has to check that the person can renew this loan and that the loan can be renewed. The fixture only checks the tool, the loan ID and how many fixed dates remain. [Send an action](../guides/operations/send-an-action.md) gives the public calls and their errors.

If you add another button for a different loan, give that button its own binding with the correct loan ID. The two buttons can have the same short label. Keep each beside the loan it acts on so the person can tell which record it will change.

## What you know now

The page binds the tool and its arguments in code. The button fill gives display data. The kit checks the visible label against the binding before the person can make the request.

[Chapter 10](10-receipts-and-retry.md) follows the request to the service and shows what happens when the reply is lost.
