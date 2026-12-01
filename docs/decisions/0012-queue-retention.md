# 0012: A retention time for the records of the offline queue

Status: proposed, 2026-12-01. Issue: mohanraj00/mugham#265.

## Context

A record of the offline queue stays in the store of the device until its queue sends it, a person cancels or dismisses it, or the application calls `queue.clear()` ([offline queue contract](../contracts/offline-queue.md), "The principal"). A queue reads and changes only the records of its principal. Thus, on a shared device, the records of a person who does not come back stay in IndexedDB with no time limit. Each record holds the tool name, the arguments, the typed edits and the label of an action.

The age limit `maxAge` (#235) stops the send of an old action. It removes no record.

The kit cannot protect a record from a person with access to the browser profile. A retention time decreases the quantity of old data on the device. It is defense in depth.

The issue asks four questions. The options below answer the first one. The decision answers all four.

## Options

### Option A: an option of the queue

- `openQueue` gets the option `retention`, a number of milliseconds. When the queue reads the store, it removes each record that is older.
- Advantages: one new option and no new function. The removal uses the store lock and the owner locks that the queue already has. On a shared device, the queue of the next person removes the old records of the person before.
- Disadvantages: the removal runs only when a queue is open. An application that wants the removal on a page with no signed-in person must open a queue there.

### Option B: a separate function

- A new function removes the old records of a store. The application calls it, for example when the sign-in page loads.
- Advantages: the removal needs no queue and no principal.
- Disadvantages: one more function in the stable surface of 1.x. The application must not forget the call. The function must take the same locks as a queue, so the two share most of the code.

### Option C: the queue removes the records of its principal at close

- Disadvantages: this is `queue.clear()`, which the contract already gives. It does not help when the page closes before the sign-out.

## Decision

Use option A.

1. **Who removes a record.** A queue with the option `retention` removes the old records when it loads and at each flush, while it holds the store lock. An application with a sign-in page can open a queue there with a fixed principal text, as the contract permits for an application with no sign-in.
2. **Which time applies.** The age of a record is the time on the device clock since its queue time, as for `maxAge`. `retention` is a separate limit. If the two options have a value, `retention` must be more than `maxAge`. Then a person can see that an action was too old before the record goes.
3. **The owner lock.** The queue does not remove a record whose owner holds a lock. That record belongs to a live queue of a different page. With no Web Locks API, the queue cannot know a live owner. It then removes the record, as it takes a record of its principal in that case.
4. **A record of its own principal.** The queue never removes a pending action of its principal: a `queued`, `sent` or `stalled` action stays, and `maxAge` decides if it goes out. The queue removes a `rejected` record and an unreadable record of its principal when they are older than `retention`.

More rules:

- The queue removes a record only if the record has a valid queue time. A record with no valid queue time has no known age and stays.
- The removal sends nothing and shows nothing. A record of a different principal never goes into the entries of the queue.
- With no `retention`, the queue removes nothing. This is the default, so the behavior of 1.0 does not change.
- If the device clock went back, the record is not old.

## Consequences

- A pending action of a person who does not come back in the retention time is lost. The queue of a different person removes it and tells nobody. The application sets the time, so it accepts this result.
- A device clock that is far in the future removes the records of each other person at the next load. The contract says that the removal uses the device clock.
- A device that no person opens the application on keeps its records. Code of the kit must run to remove them.
- The option is in the stable surface of 1.x ([compatibility statement](../COMPATIBILITY.md)).
