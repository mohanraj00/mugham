# Step 9. The offline queue

## Goal

Keep a renewal pending while a fixture is offline and show Done when its receipt comes back.

## Concept

An [offline queue](../../../docs/book/glossary.md#offline-queue) holds requests until it can send them. A [principal](../../../docs/book/glossary.md#principal) identifies the person whose requests the queue holds. The queue gives an unsent request an [age limit](../../../docs/book/glossary.md#age-limit) if the page sets one. It refuses to send an unsent request that waits too long.

This step uses an in-memory store and a simulated connection. A real application needs a store that keeps requests after a reload and a service worker from the page's origin to keep page files available offline. See [The offline queue](../../../docs/book/22-the-offline-queue.md) and [Queue an action offline](../../../docs/guides/operations/queue-an-action-offline.md).

## Code to write

In `loan-desk.html`, add the offline section immediately before the Checkpoint section. Its connection status starts at **Offline fixture**. The queue list will show the requests that wait there.

<!-- source: index.html -->
```html
    <section id="offline" aria-labelledby="offline-heading">
      <h2 id="offline-heading">Renew River maps offline</h2>
      <p id="connection" role="status">Offline fixture</p>
      <button id="connect-fixture" type="button">Connect fixture</button>
      <mu-action-queue id="pending-renewals"></mu-action-queue>
    </section>
```

In the module script, replace the line that imports from `mugham` with this line.

<!-- source: index.html -->
```js
import { bindFollowUp, bindSource, defineThread, memoryStore, mount, onAction, openQueue, queueActions, queueFill, surface } from 'mugham';
```

At the end of the module script, mount the action for River maps. The Tide tables renewal still goes through the handler in step 4. This button is in a different section so you can bind a different handler.

<!-- source: index.html -->
```js
const offline = document.getElementById('offline');
mount('action-button', { label: 'Renew River maps' }, {
  parent: offline,
  action: { tool: 'loan.renew', label: 'Renew River maps', arguments: { loan_id: 'L-3' } },
});
```

After that code, open the queue. Use the reader's ID as its principal. A lock keeps two pages that share a store from sending the same queued request at the same time. This memory store belongs to one page, so it needs no lock. The fixture starts offline and gives the queue its own clock. The send function supplies the River maps receipt. Its `key` field is optional because the queue adds the request key before it returns the receipt. `queueActions` connects the new button to this queue.

<!-- source: index.html -->
```js
let connected = false;
let clock = Date.parse('2026-05-01T10:00:00Z');
const queue = await openQueue({
  principal: reader.id,
  store: memoryStore(),
  locks: null,
  online: () => connected,
  now: () => clock,
  maxAge: 15 * 60_000,
  send: () => ({ ok: true, message: 'Return River maps by 2026-05-26.' }),
});
queueActions(offline, queue);
```

Add these lines after the call to `queueActions`. Each time the queue changes, give the queue list a new fill. Give it the first fill so it shows the empty queue before the person makes a request.

<!-- source: index.html -->
```js
const pending = document.getElementById('pending-renewals');
function showPending(entries) {
  pending.fill = queueFill('Pending renewals', entries);
}
queue.watch(showPending);
showPending(queue.entries);
```

Add the connection handler at the end of the script. It advances the fixture clock by one minute, changes the simulated connection, and asks the queue to send its waiting requests.

<!-- source: index.html -->
```js
document.getElementById('connect-fixture').addEventListener('click', () => {
  if (connected) return;
  connected = true;
  clock += 60_000;
  document.getElementById('connection').textContent = 'Connected fixture';
  queue.flush();
});
```

Set the checkpoint button's `data-checkpoint` to `9` and its text to **Check step 9**.

## Expected result

Save and reload. Select **Renew River maps**. Wait until it shows `Pending: Waiting for a connection.` and the list shows `1 pending.`. Select **Connect fixture**. The action shows `Done: Return River maps by 2026-05-26.` after the receipt arrives, and the list shows `No pending actions.`.

## Break it

Change `maxAge: 15 * 60_000,` to `maxAge: 30_000,`. Save and reload. Select **Renew River maps** and wait for `1 pending.`. Then select **Connect fixture**. The clock moves forward one minute. The unsent request exceeds the 30 second age limit, so the kit refuses to send it. The action shows this text and the queue becomes empty.

```text
Not done: The action waited too long. The device did not send it.
```

Restore the 15 minute limit, save and reload.

## Checkpoint

On the fresh page, select **Check step 9**. It queues the renewal offline, then connects and checks the receipt. It leaves the fixture connected and the renewal complete. A second check shows the result of that run. Reload to start offline again.

## Full solution

Compare your page with the [full solution](index.html).

You built a loan desk with a sourced conversation, a register, a region for suggestions and renewals that wait for receipts. Next, read the [book](../../../docs/book/README.md) and the [operation pages](../../../docs/guides/README.md#operations), or learn to write [cases for model answers](../../../docs/book/18-cases-for-model-answers.md).
