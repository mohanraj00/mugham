# Step 4. An action with a receipt

## Goal

Let a person renew Tide tables and see the result when the service returns a receipt.

## Concept

An [action](../../../docs/book/glossary.md#action) calls a [tool](../../../docs/book/glossary.md#tool), a named operation. The page gives the button an [action binding](../../../docs/book/glossary.md#action-binding) with the tool, the label and the [arguments](../../../docs/book/glossary.md#arguments) that identify the loan. The kit shows [Pending](../../../docs/book/glossary.md#pending) while it waits. It shows [Done](../../../docs/book/glossary.md#done) after it accepts a [receipt](../../../docs/book/glossary.md#receipt) that reports success.

The kit makes an [idempotency key](../../../docs/book/glossary.md#idempotency-key) for each new renewal request and keeps it on a retry. If the service renews the loan and its reply gets lost, it can use the same key to find the first receipt and avoid a second renewal. If a receipt includes `key`, the kit checks that it matches the request key.

Read more in [A button with a binding](../../../docs/book/09-a-button-with-a-binding.md) and [Receipts and retry](../../../docs/book/10-receipts-and-retry.md).

## Code to write

In `loan-desk.html`, add this section immediately before the Checkpoint section. The **Deliver receipt** button lets you choose when the fixture sends its reply.

<!-- source: index.html -->
```html
    <section id="renewal" aria-labelledby="renewal-heading">
      <h2 id="renewal-heading">Renew Tide tables</h2>
      <button id="deliver-receipt" type="button">Deliver receipt</button>
    </section>
```

In the module script, replace the import of `defineThread` from `mugham` with this line. Keep the checkpoint import and the call to `defineThread()`.

<!-- source: index.html -->
```js
import { defineThread, mount, onAction } from 'mugham';
```

At the end of the module script, before the closing script tag, mount the action button. The fill gives the text to show. The binding gives the tool, the loan ID and the label that the page permits for the tool. The kit checks that the two labels match.

<!-- source: index.html -->
```js
const renewal = document.getElementById('renewal');
mount('action-button', { label: 'Renew' }, {
  parent: renewal,
  action: { tool: 'loan.renew', label: 'Renew', arguments: { loan_id: 'L-1' } },
});
```

After that code, add the fixture service and the receipt control. `onAction` gives the fixture the tool, arguments, ID of this attempt and full request. The fixture checks the loan and stores one result per key. The promise waits until **Deliver receipt** releases that result.

<!-- source: index.html -->
```js
const receipts = new Map();
let deliver;
onAction(renewal, (tool, args, id, { key }) => {
  if (tool !== 'loan.renew' || args.loan_id !== 'L-1') {
    return { ok: false, message: 'This fixture cannot renew that loan.' };
  }
  if (!receipts.has(key)) {
    receipts.set(key, { ok: true, key, message: 'Return Tide tables by 2026-05-20.' });
  }
  return new Promise((resolve) => {
    deliver = () => resolve(receipts.get(key));
  });
});
document.getElementById('deliver-receipt').addEventListener('click', () => deliver?.());
```

Set the checkpoint button's `data-checkpoint` to `4` and its text to **Check step 4**.

## Expected result

Save and reload. Under **Renew Tide tables**, select **Renew**. The action shows `Pending`. Select **Deliver receipt**. It shows `Done: Return Tide tables by 2026-05-20.`. The conversation card still shows the original record from step 1. The new date is in the receipt. Reload to start with a new fixture before you run the checkpoint.

## Break it

In the `mount` call, replace the fill data `{ label: 'Renew' }` with `{ label: 'Renew', tool: 'loan.renew' }`. Keep the binding as it is. Save and reload. The fill contract has no tool field, so the kit refuses the button.

```text
This content did not show because it did not match the rules of the application.
Ask for this content again. If the refusal shows again, tell the owner of the application.
```

Open **Technical details**.

```text
action-button: data.tool: the contract does not declare this field
```

Restore the fill data, save and reload.

## Checkpoint

On the fresh page, select **Check step 4**. It checks Pending before it selects **Deliver receipt**, then checks Done. The renewal stays complete. You can select the checkpoint again to see the result, or reload to run a new renewal.

## Full solution

Compare your page with the [full solution](index.html).

You can now bind a tool in page code and show its result when the service supplies a receipt.
