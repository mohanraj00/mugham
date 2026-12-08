# Chapter 10. Receipts and retry

A person selects **Renew** for *Tide tables*. The service changes the return date. Then the page loses the reply. The person still sees a button and wants to know if the loan is renewed. If the desk shows **Done** when it sends the request, the person can rely on a change the service did not make. If it shows that the renewal failed when the reply goes missing, the person can start another renewal even though the first one went through.

## A receipt tells the page what happened

The kit shows [Pending](glossary.md#pending) as it sends the request. The request tells the service what the person wants to do. It carries no proof that the service did it. A [receipt](glossary.md#receipt) tells the page what the service reports for that action. The renewal button shows [Done](glossary.md#done) after it accepts a receipt with `ok: true`. A receipt with `ok: false` shows **Not done** and can give the reason. Without a receipt the outcome is still unknown.

A [request ID](glossary.md#request-id) identifies one attempt. The kit makes a new ID when the person selects [Retry](glossary.md#retry). It keeps the same [idempotency key](glossary.md#idempotency-key) for both attempts of this action. The key means that the person still wants the first renewal. A new renewal of the same book can use the same loan ID and tool, so neither the book title nor the loan ID can take the place of the key.

The receipt uses `ok` for the result, `message` for the words to show, and `reference` for the service record. The fixture also sets `key` to the action key in the request. A receipt can use that key to identify the action, or give `id` to identify an attempt. If it supplies both, both must match. The fixture stores the key and the result, with no request ID in the stored receipt. `onAction` adds the ID of the attempt for which it got the reply before it gives that reply to the button. The result can stay the same while the two request IDs differ.

The kit makes the IDs and keeps the key across retries. The service must use that key to make sure that it applies the renewal only once. When the service gets the first request, it records the result under the key. When it gets the second request with the same key, it finds that result and gives it back. If the service runs the renewal again for each new request ID, keeping the key in the browser cannot protect the loan from a second change.

## Follow the lost reply

The first renewal moves the return date from `2026-05-06` to `2026-05-20`. The next date in the fixture is `2026-06-03`. You can see why a second renewal would matter. This is the sequence for the two attempts. `K` stands for the key. `A` and `B` stand for two request IDs.

<!-- diagram -->
```text
Person              Loan desk and kit                 Fixture service
  |                         |                                 |
  |-- Select Renew -------> |   Show Pending                  |
  |                         |-- Send ID A and key K ---------> |
  |                         |                                 | Apply renewal once
  |                         |                                 | Store receipt R-1 under K
  |                         |          Reply lost             |
  |                         |   Stay Pending, offer Retry     |
  |-- Select Retry -------> |-- Send ID B and key K ---------> |
  |                         |                                 | Find R-1 under K
  |                         | <------- Return R-1 for K ------|
  |                         |   Accept receipt, show Done     |
```

The person selects Renew. The kit shows Pending and sends request ID A with key K. The fixture applies one renewal and stores receipt R-1 under K. The reply is lost, so the kit stays Pending and offers Retry. The person selects Retry. The kit sends request ID B with the same key K. The fixture finds R-1 under K and returns it. The kit accepts that receipt and shows Done.

## Lose a reply on purpose

Copy the chapter 9 page and change the script path to `10-loan-desk.js`. In the [full page](../../examples/book/10-loan-desk.html) add a list after the button for the events in the fixture.

<!-- source: examples/book/10-loan-desk.html -->
```html
      <ol id="renewal-events" aria-label="Renewal events"></ol>
```

The [full script](../../examples/book/10-loan-desk.js) keeps the binding and gives `onAction` the new handler. The handler receives `(tool, args, id, request, element)`, as in chapter 9. It names the third parameter `_id` because it does not use the request ID. It takes `key` from the fourth parameter, the full request. It has no use for the fifth parameter, the action element. In the [fixture handler](../../examples/book/10-receipts.js), the lookup happens before the call that changes the date. The handler stores the receipt before it simulates a lost reply by rejecting the first call. It uses no timer of its own.

<!-- source: examples/book/10-receipts.js -->
```js
export function renewalHandler(service, log) {
  const receipts = new Map();
  let attempts = 0;

  return async (tool, args, _id, { key }) => {
    attempts += 1;
    log(`Request ${attempts} reached the service.`);
    const earlier = receipts.get(key);
    if (earlier) {
      log(`The service found the same key and returned receipt ${earlier.reference}.`);
      return earlier;
    }

    const receipt = { ...service.renew(tool, args), key };
    if (!receipt.ok) return receipt;
    receipts.set(key, receipt);
    log(`The service changed the return date to ${service.due}.`);
    if (attempts === 1) {
      log('The first reply did not reach the page.');
      throw new Error('The fixture lost the reply.');
    }
    return receipt;
  };
}
```

Start the [full page script](../../examples/book/10-loan-desk.js) with the imports of chapter 9 and add `renewalHandler`.

<!-- source: examples/book/10-loan-desk.js -->
```js
import './04-loan-desk.js';
import { mount, onAction } from '../../src/kit.js';
import { loanService } from './09-renewal-service.js';
import { renewalHandler } from './10-receipts.js';
```

Replace the chapter 9 `onAction` call with the event log code and the new handler. The new call makes the loan service, so remove the `service` constant of chapter 9.

<!-- source: examples/book/10-loan-desk.js -->
```js
const events = document.getElementById('renewal-events');
function log(text) {
  const item = document.createElement('li');
  item.textContent = text;
  events.append(item);
}
onAction(renew, renewalHandler(loanService(), log));
```

Open `/examples/book/10-loan-desk.html` and select **Renew**. The events show that the service changed the date. The button shows `Pending: No receipt came back.` Select **Retry**. The events show that the service found the key. The button shows `Done: Return Tide tables by 2026-05-20.` and `Reference: R-1`. The events contain only one date change.

The event list shows what the fixture saw, including the change made before it lost the reply. This is information for the reader of the example. The button cannot use that list as its result. In a real desk the page can lose contact with the service at the same point and see only that the reply failed to arrive.

## Limits and common errors

Keep the result and the change together in the real service. The fixture uses one in-memory `Map` for one desk page. It loses its records on reload. A real service must keep results where each retry can find them, even if a different service process handles that request. It must check that the retry has the same caller and operation as the request that used the key. It must also handle two attempts that arrive close together. If it records the key after the change in a separate step, it can fail between those steps and apply the renewal again on retry.

If a receipt gives the wrong key, the kit cannot use it to complete the renewal. If you select **Cancel** after the reply is lost, the kit ends the wait. The service can already have renewed the loan, so canceling the wait cannot undo the change.

If the page changes a bound session while a renewal is pending, the old receipt cannot update the button. A service may already have changed the record. Keep the receipt and the key at the service so it can recognize a repeat of that request.

## What you know now

The kit shows Done after it accepts a receipt that reports success. A retry carries the same key and a new request ID. The service must use the key to return the first result without applying another renewal.

[Chapter 11](11-a-confirm-step.md) gives the person a decision before the first request leaves the desk.
