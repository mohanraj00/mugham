# Queue an action offline

Release: v1.5.0

## Purpose

Keep each action on the device while the device is offline. Show it as pending, and send it after the device reconnects.

## API call

- `openQueue({ send, principal, name, store, timeout, maxAge, retention })` from `src/offline/queue.js` opens the queue. `send(request, { signal, principal, queued })` is your transport. `queued` is the time when the action came into the queue. With `maxAge`, the queue does not send an action that is older than that number of milliseconds. This limit does not apply to an action for which `send` returned an unknown outcome, so `send` must check `queued` itself. With `retention`, the queue removes each record that is older than that number of milliseconds, also a record of a different person on a shared device. `principal` names the person whose credentials `send` uses. The default store is IndexedDB.
- `queueActions(root, queue)` from `src/kit.js` sends each action below `root` through the queue, online and offline.
- `queueFill(label, entries)` from `src/offline/queue.js` makes a fill of `mu-action-queue` from `queue.entries`.

## Example

<!-- source: examples/cards/queue.js -->
```js
  const options = { name: 'tool-library', principal: 'member-1', send, online, events: network.events, timeout: 4000 };
  let queue;
  try {
    queue = await openQueue(options);
  } catch {
    queue = await openQueue({ ...options, store: memoryStore() });
    kept.textContent = 'This device cannot keep the pending actions. A reload loses them.';
  }
```

<!-- source: examples/cards/queue.js -->
```js
  queueActions(main, queue);
```

Run it with `python3 -B tools/queue_server.py`, then open the URL that the server prints.

## Result

1. Offline, a press shows `Pending`. The action stays in the queue.
2. After the device reconnects, the queue sends the actions in order.
3. The button shows `Done` only after the receipt comes back.

To load a new version of the page files with no cut of an action, use [the update helper](../../contracts/offline-queue.md#the-update-helper).

## Security

The queue does not check the session. Your application must do these steps:

1. In `send`, read the active session at the time of each try. Compare it with the `principal` argument. If a different person is signed in, throw an error and send nothing.
2. Before a sign-out or an account change, call `queue.close()`. To remove the waiting actions, call `await queue.clear()` first.
3. After the next sign-in, open a new queue with the new principal.
4. Keep credentials out of the arguments and out of `principal`. The service does an action only one time for each key.
5. List in the service worker only files that are public to all principals.

[SECURITY.md](../../../SECURITY.md#what-the-application-must-do) and [the principal rules](../../contracts/offline-queue.md#the-principal) give these duties.

## Errors

- `openQueue` throws a `TypeError` if `send` is not a function, `principal` is not a text of 1 to 128 characters, `name` is not 1 to 64 characters of `a-z`, `0-9`, `-` and `_`, `timeout` is not a number above 0, `maxAge` or `retention` has a value that is not a number above 0, or `retention` is not more than `maxAge`.
- The promise of `openQueue` rejects if the store cannot give its records. The example then uses `memoryStore()`.
- A `send` that throws means that no receipt came back. The action stays in the queue, and the queue stops. Its state is `queued` offline and `stalled` online. The queue sends it again with the same key after an `online` event, a retry of a person, or a new action.

- If the action is about a saved result that can change, `send` first asks the service for the outcome of the key. It returns `{ outcome: 'unknown', reason }` while the outcome is not known, and `{ outcome: 'stopped', reason }` if no try had an effect and the result changed. [A result that changed](../../contracts/offline-queue.md#a-result-that-changed) gives the steps.

[docs/contracts/offline-queue.md](../../contracts/offline-queue.md) gives the queue rules.
