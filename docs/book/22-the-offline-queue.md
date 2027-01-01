# Chapter 22. The offline queue

A person selects Renew just as the device loses its connection. If the desk drops the request, the person must remember to renew later. If the desk shows Done, the person can leave with a date that the service never confirmed. The desk needs to keep the request and tell the person it is still pending.

## Give each pending action one owner

An [offline queue](glossary.md#offline-queue) keeps requests until it can send them. A [principal](glossary.md#principal) identifies the person whose credentials the application uses to send those requests. A queue has one principal. If one person queues a renewal and another person later uses the same device, the second person's queue does not take the first renewal. Use an identifier that also distinguishes tenants if the application has them. Keep credentials out of the identifier and the request record.

The queue checks and stores a request before it sends it. It uses the same path for online and offline actions. Within one queue it sends one try at a time in order. If a try gets no receipt, the queue stops that pass. A later try uses the same idempotency key and a new request ID. The service must still use the key to keep a repeat from applying the action twice.

The queue can keep records in IndexedDB, the browser's local database, so a reload can preserve a pending request. This lesson uses a memory store, so a reload starts with an empty queue. A record of a different principal stays out of the list. This separation does not make the device store private from someone with access to the browser profile.

## Show what the device knows

<!-- diagram -->
```text
Valid request saved -> queued (Pending) -> sent (Pending)
                                          |-> no receipt -> stalled online or queued offline (Pending)
                                          |                 retry keeps the key and starts a new try
                                          |-> outcome unknown -> unresolved (Pending), Retry asks again
                                          |-> stopped by the send function -> Stopped, with no send
                                          |-> success receipt -> remove entry, action control shows Done
                                          +-> refusal receipt -> Not done
Queued or stalled -> Cancel removes the record if storage removal succeeds
Too old -> Not done
Not done -> rejected if no attached control can show the refusal -> Dismiss
Unusable saved record of this principal -> unreadable -> Dismiss
```

A saved request starts queued and shows Pending. A try in flight is sent and is still Pending. With no receipt it is stalled online or queued offline. A retry keeps the key and starts another try. A success receipt removes the entry and lets the action control show Done. A refusal or an action that is too old shows Not done. If there is no attached action control to show the refusal, the rejected entry stays for Dismiss. Cancel on a queued or stalled action first removes its record. If storage removal fails, the action is still pending. An unusable saved record of this principal is unreadable and can only be dismissed. If the send function says that the outcome of an earlier try is unknown, the action is unresolved. It stays pending, and it offers Retry but no Cancel. If the send function stops an action because its saved result changed, the action control shows Stopped, and the person must confirm a new action. [A result that changed](../contracts/offline-queue.md#a-result-that-changed) gives the steps. Done belongs to the action control after the receipt, so there is no Done entry in the queue.

An [age limit](glossary.md#age-limit) controls how long an action can wait before the device refuses to send it. The limit uses the device clock. The send function also gets the queue time, so the service can check age for itself. Age does not itself remove an old record of another principal. [Retention](glossary.md#retention) controls when the queue can remove old records. This can include old records of other principals. The queue keeps the current principal's pending actions and records that a live queue of another page still holds under a lock. Choose retention longer than the age limit if you use both.

The application chooses how long to keep data on a shared device. If the application must remove waiting actions at sign-out, use `queue.clear()` before closing the queue. Wait for storage to finish. A try already in flight is outside that clear. Its result still depends on the service. Close the queue before changing the credentials used to send requests.

## Add an offline renewal to the desk

Use the chapter 21 page for the appearance and answer sections. Copy the five sections after the answer from the chapter 18 page: Loan data, Ask about a loan, Saved loan record, Adaptive answer, and Scores for the fixed answers. The table lists every section of the finished page. Keep the IDs as they appear in the [full page](../../examples/book/22-loan-desk.html). The scripts and headings use them.

| Section | IDs to keep |
| --- | --- |
| Appearance | `appearance-heading`, `color-mode`, `density` |
| Original answer | `answer`, `question`, `message`, `speaker`, `message-text`, `loan-card`, `message-status` |
| Loan actions | `renewal-heading`, `renewal`, `renewal-events` |
| Edit the loan note | `note-heading`, `note-editor`, `fixture-note`, `edit-record` |
| Loan data | `loans-heading`, `loan-data`, `loan-count-source` |
| Ask about a loan | `follow-up-heading`, `row-thread`, `sent-parts` |
| Saved loan record | `saved-heading`, `check-later`, `saved-status`, `saved-loan` |
| Adaptive answer | `adaptive-screen`, `adaptive-heading`, `show-answer`, `try-refused`, `adaptive-result`, `adaptive-area`, `answer-fallback`, `adaptive-source` |
| Scores for the fixed answers | `score-heading`, `case-results` |
| Renew River maps offline | `production-root`, `queue-heading`, `connection-state`, `go-online`, `age-queue`, `queued-renewal`, `pending-actions` |

Change the page to load the [chapter 22 script](../../examples/book/22-loan-desk.js) and add the new renewal section after the score section. The earlier renewal for *Tide tables* still uses the fixture from part 3.

<!-- source: examples/book/22-loan-desk.html -->
```html
    <section class="loan-group" id="production-root" aria-labelledby="queue-heading">
      <h2 id="queue-heading">Renew River maps offline</h2>
      <p id="connection-state" role="status">Offline fixture</p>
      <button id="go-online" type="button">Connect fixture</button>
      <button id="age-queue" type="button">Advance the clock one hour</button>
      <div id="queued-renewal"></div>
      <mu-action-queue id="pending-actions"></mu-action-queue>
    </section>
```

<!-- source: examples/book/22-loan-desk.js -->
```js
import './18-loan-desk.js';
import './21-loan-desk.js';
import { makeLoanQueue } from './22-queue.js';

const queues = makeLoanQueue(document.getElementById('production-root'));
await queues.openFor('desk-reader');
```

Copy the whole [queue fixture file](../../examples/book/22-queue.js) to `examples/book/22-queue.js`. It contains the imports, time unit and `makeLoanQueue` function. The function binds the loan ID and connects the action below the production section with `queueActions`. The store and the fixture service are local. The queue calls `send(request, { signal, principal, queued })`. The second argument gives a signal the transport can use to stop waiting, the principal of the queue, and the time the action entered the queue. This fixture reads only `principal` from that argument. It compares it with the active principal and saves the result by principal and key. In an application, use trusted session information for that check and have the service authorize the renewal. The watcher gives the queue component a new fill as the entries change.

<!-- source: examples/book/22-queue.js -->
```js
  async function openFor(principal) {
    stopWatching?.();
    queue?.close();
    activePrincipal = principal;
    queue = await openQueue({
      principal, store, send, online: () => online, now: () => time,
      maxAge: 15 * minute, retention: 24 * 60 * minute,
    });
    queueActions(root, queue);
    stopWatching = queue.watch((entries) => { pending.fill = queueFill('Pending renewals', entries); });
    pending.fill = queueFill('Pending renewals', queue.entries);
  }
```

When you select **Advance the clock one hour**, the handler changes the clock and calls `queue.flush()`. The flush checks age even while the fixture is offline. **Connect fixture** also calls `queue.flush()` so the queue can send waiting actions.

<!-- source: examples/book/22-queue.js -->
```js
  document.getElementById('go-online').addEventListener('click', () => {
    online = true;
    connection.textContent = 'Connected fixture';
    return queue.flush();
  });
  document.getElementById('age-queue').addEventListener('click', () => {
    time += 60 * minute;
    return queue.flush();
  });
```

Open `/examples/book/22-loan-desk.html`. Select **Renew River maps**. The button and the list show `Pending: Waiting for a connection.` Select **Connect fixture**. The connection status changes to `Connected fixture`. The local service answers, the list becomes empty and the button shows `Done: Return River maps by 2026-05-26.` The page does not wait on a real network.

## Limits and common errors

An offline request can remain on a device long after the person meant to renew. Reload, select **Renew River maps**, and select **Advance the clock one hour** while the fixture is offline. The queue checks the fifteen minute limit when the fixture flushes. The button shows `Not done: The action waited too long. The device did not send it.` The list shows `No pending actions.` The book test checks both messages. An earlier try with a missing receipt would get a different message, because the device cannot say whether that try reached the service.

A cancel after a try with no receipt cannot undo a change at the service. A service worker can keep listed page files for offline use, but it does not keep or send the renewal requests. The [queue operation](../guides/operations/queue-an-action-offline.md) gives the calls, and the [queue contract](../contracts/offline-queue.md) gives the rules for storage, age and retention.

## What you know now

The queue keeps a pending action with one principal. Pending means the desk has no accepted receipt for the outcome. The age limit controls sends and retention controls storage.

[Chapter 23](23-the-trust-boundary.md) shows what the desk must check before and after it changes readers.
