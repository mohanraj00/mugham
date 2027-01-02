# Offline queue, version 1

An application can let a person do an action while the device is offline. The kit keeps each action in a queue on the device and shows it as pending. When the device reconnects, the kit sends the queue in order. This contract is the interface between the application and the queue.

The kit side is `src/offline/queue.js` and `src/offline/worker.js`. The tests are `tests/queue.test.mjs`, `tests/worker.test.mjs`, `tests/action.test.mjs` and the browser checks of `examples/cards/queue.html`. `tests/browser/phone-queue.mjs` runs the example at a phone width, with touch input.

From release 1.0.0, the [compatibility statement](../COMPATIBILITY.md) tells which parts of this contract are stable and which changes need a major release.

The queue and the [offline data source](data-source.md) are separate parts. The queue sends actions. The data source reads records. An application uses the data source for each read that it shows offline.

## The request

An action element makes a request for each try of an action.

| Key | Value |
|---|---|
| `id` | The id of this try. Each try has a new id. |
| `key` | The key of the action. It stays the same for each try of that action. It is the idempotency key. |
| `tool` | The tool name that the application binds. |
| `arguments` | The arguments of the tool. Each value is a text, a finite number, a pair of finite numbers in low to high order, `true` or `false`, a list of up to 500 texts, or a `rich-text` value that passes the rich text contract check. Each text in a list has at most 160 characters. The record size limit applies. |
| `edits` | Optional. The typed edits of a form, with 400 edits maximum. The queue checks each edit against [the typed edit rules](../../catalog/README.md#typed-edits). An edit has the keys `field`, `type`, `old_value`, `new_value`, `actor` and `time`, and the optional keys `base_revision`, a text of 1 to 128 characters, and `binding`, the name of a bound value with 1 to 40 characters. It has no other key. `field` names an argument of the request, and a field has one edit only. An edit of a data grid also has the key `row`, and it is the only edit of its request. Its `field` is the argument `column`, its `row` is the argument `row`, and its `new_value` is the argument `value`. `type` is `judgment`, `correction` or `override`. `actor` is a person: `{ type: 'human', id }` with an id of 1 to 128 characters. `time` is an ISO 8601 time in UTC. `new_value` is the value of the argument, and it differs from `old_value`. The queue refuses a request with an edit that breaks a rule, with the message `The edits are not valid.` The old and new values can be text lists or `rich-text` values with the same limits as arguments. The queue checks rich text in arguments and edits against all supported link schemes. The page policy can permit fewer schemes. An edit of a repeated group also has the key `op`, and it has the keys of [its operation](../../catalog/README.md#repeated-groups): `item` for `add`, `set` and `remove`, and `member` for `set`. A group has one `add` or one `remove` for each item, and one `set` for each field of an item. |
| `base_revisions` | Optional. The revision tokens of the changed fields with no edit type: a map with 1 to 400 entries. Each name is an argument of the request, or the value of `column` in a request with the arguments `row`, `column` and `value`. Each token is a text of 1 to 128 characters. A field with an edit in `edits` is not in the map. The queue refuses a request with a map that breaks a rule, with the message `The revision tokens are not valid.` See [revision tokens](../../catalog/README.md#revision-tokens). |

A new action has a new key. A retry of an action has the same key and a new id. The service must do an action only one time for each key. For a key that it knows, the service gives the result of the first try again.

## The send function

The application gives one function, `send(request, { signal, principal, queued })`. It sends the request to the API of the application or the service and returns a promise of a receipt. The application adds its credentials in this function. The kit never gets them.

`queued` is the time when the action came into the queue, an ISO 8601 text in UTC with milliseconds. Each try of the action gets the same value. The send function can give it to the service, so that the service can refuse an action that is too old. The value comes from the clock of the device.

| Result of `send` | Meaning |
|---|---|
| A receipt with `ok: true` | The service did the action. |
| A receipt with `ok: false` | The service rejected the action. This is a decision of the service. |
| `{ outcome: 'unknown', reason }` | The application does not know if an earlier try of this key did the action. See "A result that changed". |
| `{ outcome: 'stopped', reason }` | The service guarantees that no try of this key did the action or can do it later, and the application does not send the action. See "A result that changed". |
| A thrown error, a rejected promise, no answer in the time limit, or a result that is not a valid receipt | No receipt came back. The kit does not know if the service did the action. |

A receipt is an object with `ok` (`true` or `false`), an optional `message` of 200 characters maximum and an optional `reference` of 80 characters maximum. It can also have an optional `service` of 80 characters maximum, the short name of the service, and an optional `code` of 80 characters maximum, the reason code of the service. The kit shows `message`, `reference`, `service` and `code` only as text. Of a receipt, the kit keeps only `ok`, `id`, `key`, `message`, `reference`, `service` and `code`. If it has an `id`, the value must be the id of the request. If it has a `key`, the value must be the key of the request. `signal` is an `AbortSignal`. The kit aborts it at the time limit. `principal` is the principal of the queue. If the send function reads the session at the time of each try, compare the two. If a different person is signed in, throw an error and send nothing.

Do not throw an error for a decision of the service. An error means that no receipt came back.

## A result that changed

A queued action can be about a saved result, for example "Send to the club" on a cost plan. The result can change on the server while the action waits. The queue cannot know this. Only the send function of the application can find it, with the service. The two results with `outcome` tell the queue what the send function found. The kit does not compare results, and the service must still refuse an action on a result that is not current.

For an action on a saved result, the send function does these steps in this order, at each try, also at the first one. After a reload, the number of tries on the device does not prove that no try left it.

1. **Get the outcome of the key.** Ask the service for the outcome of `request.key`. If the service has a receipt, return that receipt, also if the result changed after the action. Do not look at the result.
2. **Stay pending if the outcome is not known.** If the service says that the key is still in work, if it does not know, or if the question fails, return `{ outcome: 'unknown', reason }`. Do not send the action.
3. **Check the result.** Go to this step only if the service guarantees that no try of the key had an effect and that none can have one later. The service must give this guarantee itself: for example, it marks the key as closed, and it refuses each later request with that key. A timeout, a lost connection, a missing receipt or an unknown key without this mark is not a guarantee.
4. **Send or stop.** If the result is still the one that the person saw, check the permission again and send the request with the same key, if the service still accepts that key. If not, return `{ outcome: 'stopped', reason }`.

To know which result the person saw, bind its id and its revision as arguments of the action. The queue keeps the arguments as they were.

| Outcome of the key | Result | The send function returns | The page shows |
|---|---|---|---|
| A receipt with `ok: true` | Changed or not | The receipt | `Done`. The [freshness state](freshness.md) of the result is separate and does not change. |
| A receipt with `ok: false` | Changed or not | The receipt | `Not done`, with the message of the service |
| In work, not known, or the question failed | Changed or not | `{ outcome: 'unknown', reason }` | `Pending: <reason>`, with `Retry` only |
| No effect now or later | Changed | `{ outcome: 'stopped', reason }` | `Stopped: <reason>` |
| No effect now or later | Not changed | The receipt of a send with the same key | The state of that receipt |

`reason` is a text of 1 to 200 characters, and the kit shows it only as text. An object with `outcome` has only the keys `outcome` and `reason`. An object that breaks a rule is no receipt, so the action stays pending. An object with `ok` is a receipt or not valid, and the queue does not read its `outcome`. A kit of release 1.5.0 or earlier reads each `outcome` object as no receipt, so it also keeps the action pending.

**An unknown outcome.** The state of the action is `unresolved`. These rules apply:

- The queue stops, as after each try with no receipt. It calls the send function again, with the same key, after an `online` event, after a retry of a person, when the next action comes in, and after a reload.
- The queue refuses a cancel, and the page shows no `Cancel`. A cancel would permit a new action with a new key, and the service could then do the action two times.
- A later try that gives no receipt leaves the action `unresolved` with its reason.
- The age limit of the queue does not apply, because a refusal would also permit a new key. The send function gets `queued`. If the action is too old, it returns `stopped` after step 3.
- `queue.clear()` removes the action, for a sign-out. Nobody then asks for its outcome.

**A stopped action.** The queue sends the action no more and continues with the next action:

- If the page shows the element of the action, the element shows `Stopped: <reason>`, and the record leaves the queue. The action can start again only after a confirm step, also if its binding has none. An edit of a form does not remove this confirm step. A new binding with the same `tool` does not remove it, and a thread and a step list keep it when they make a new element at the same place. A binding with a different `tool`, or `null`, removes it. If the page makes a new element itself, it must give the binding a `confirm`. A `data-grid` has no confirm step: the cell keeps its changed value as not done, and the person must save it again. The new action has a new key.
- If the page has no element for the action, the action stays in the queue as `stopped` until a person dismisses it. The queue offers no retry. The person opens the result again and starts a new action there.
- The promise of `perform` gives a receipt with `ok: false`, `stopped: true` and the reason as its message. The queue made this receipt. It is not an answer of the service.

The page sets the freshness state of the result by itself. With `blocked`, the page holds a new action on the old result.

## The queue

`openQueue(options)` gives a promise of a queue.

| Option | Value |
|---|---|
| `send` | Necessary. The send function. |
| `principal` | Necessary. A text of 1 to 128 characters that names the person whose credentials the send function uses, for example the id of the signed-in person with the id of the tenant. See "The principal". |
| `name` | The name of the queue, 1 to 64 characters of `a-z`, `0-9`, `-` and `_`. The default is `actions`. |
| `store` | The store of the queue. The default is `indexedDbStore(name)`. |
| `timeout` | The time limit of one try in milliseconds. The default is 10000. |
| `maxAge` | The age limit of an action in milliseconds, a number above 0. With no value, the queue has no age limit. See "The age limit". |
| `retention` | The retention time of a record in milliseconds, a number above 0 and above `maxAge`. With no value, the queue removes no record because of its age. See "The retention time". |
| `online` | A function that returns `false` when the device is offline. The default reads `navigator.onLine`. |
| `events` | The event target that sends the `online` event. The default is the global object. |

If the store cannot give its records, the promise rejects. Then the application decides: for example, it uses `memoryStore()` and tells the person that a reload loses the pending actions.

`queue.perform(request, element)` adds a request and returns a promise of its receipt. The queue checks the receipt against the transport request. The promise gives the receipt with the id from the original call of `perform` and the same action key. A retry of that action uses the same promise. These rules apply:

- A result with `outcome` has the rules of "A result that changed".
- Use the same queue for online and offline actions. Within one queue, new actions enter in the order of `perform`. Actions taken from storage use their saved order. Each pass sends waiting actions one at a time in queue order. A try with no receipt stops the pass. A cancel that completes removes the action from this order.
- Only one flush runs in a queue at a time. A flush requested during a try can start another pass after the current pass ends.
- Each try of an action has the same `key` and a new `id`.
- A receipt with `ok: true` removes the action from the queue. The promise gives the receipt, and the element shows `Done`.
- A receipt with `ok: false` removes the action from the queue. The promise gives the receipt, and the element shows `Not done` with the message. An element also shows the `service` and the `code` of the receipt. If the page has no element for the action, the action stays in the queue as `rejected` until a person dismisses it. The queue view of a `rejected` action shows only the message. This applies after a reload, to a call of `perform` with no element, and to an element that is not connected to the page. The promise gives the receipt in each case.
- If no receipt comes back, the action stays in the queue, and the queue stops. The state is `queued` if the device is offline, and `stalled` if it is online. The queue sends the action again, with the same key, after an `online` event, after a retry of a person, or when the next action comes in.
- A cancel removes an action that is `queued` or `stalled`. The queue refuses a cancel of an action that is in flight. The queue first removes the record from the store. Only then is the cancel complete: the promise gives `null`, the element shows the cancel, and the queue continues with the next action. While the store works, the queue does not send the action or an action after it.
- If the store cannot remove the record, the cancel does not occur. The action stays pending with the message `The device cannot remove the action. Try again.`, and the queue sends it as each other pending action. Thus the page never shows a cancel for an action that goes out after a reload.
- The queue refuses a request that is not valid, and a request when it holds 100 actions. Then the promise gives a receipt with `ok: false` and the reason, and the queue keeps nothing.
- If the store cannot keep an action, the promise gives a receipt with `ok: false`, and the queue does not send the action.
- A closed queue sends nothing. The queue reads its closed state in the same task as each call of the send function. If the queue closes before that call, the request does not leave the device, and the record stays in the store as it was.

The states of an action in the queue are:

| State | Meaning | Text | Exits |
|---|---|---|---|
| `queued` | The action waits for a connection, or for the receipt of an action before it. | `Pending: Waiting for a connection.` or `Pending: Waiting for an earlier action.` | Cancel |
| `sent` | A try is in flight. | `Pending` | None |
| `stalled` | A try got no receipt. | `Pending: No receipt came back.` | Retry, cancel |
| `unresolved` | The send function does not know the outcome of an earlier try. | `Pending`, with the reason | Retry |
| `stopped` | The send function stopped the action. The page has no element for it. | `Stopped`, with the reason | Dismiss |
| `rejected` | The service rejected the action, or the action is older than the age limit. The page has no element for it. | `Not done`, with the message | Dismiss |
| `unreadable` | The queue cannot use a saved record of its principal. | `Unreadable` | Dismiss |

Offline, each waiting action shows as `queued`, but an `unresolved` action stays `unresolved`. Online, a running flush sends the first action next, so that action shows as `sent`. With no running flush, the first action shows as `queued`, so the page never shows a try that is not in flight.

No state of the queue shows as done. `queue.entries` gives a frozen list of the actions with `key`, `tool`, `label`, `arguments`, `queued`, `tries`, `state` and `message`. Each unreadable record adds one entry with only `key`, `state` and the fixed label `A saved action that this version cannot read`. The entry uses the saved record key if it is valid key text and agrees with the store key. Otherwise the queue gives the entry a local key and uses the store key for removal.

`queue.watch(listener)` calls the listener after each change. `queue.retry(key)`, `queue.cancel(key)` and `queue.dismiss(key)` do the exits. A retry sends the queue again from its first waiting action. `queue.cancel(key)` returns `true` when the cancel starts. `queue.dismiss(key)` returns `true` when dismissal starts. For an unreadable entry, dismiss checks that the record is still unreadable and belongs to the same principal before it removes the record. If the record no longer meets these conditions, dismiss removes only the entry. If storage removal fails, the entry stays available for dismissal.

`queue.flush()` sends the queue now. `queue.clear()` removes each usable action with no try in flight. It returns a promise of the number of removed actions, and the promise settles after the store removed the records. Use dismiss for each unreadable entry. `queue.close()` stops the queue.

`queueActions(root, queue)` in `src/kit.js` connects the action elements below `root` to the queue. It is `onAction` with `queue.perform`, and `queue.listen(root)` for the cancel events and for the steps of `mu-action-queue`. An application that calls `queue.perform` by itself must also call `queue.listen(root)`. Without it, a cancel on an element does not remove the action from the queue. In a page that binds a session, `queueActions` takes only the events of elements with the session of `root`, and it closes the queue if `root` moves to another session. If `read` of the session does not agree, the queue waits for the next flush, and a person can cancel the action in that time ([session contract](session.md#a-queue-and-its-session)).

## What the queue stores

The store holds one record for each action. The queue writes the field `version`. The other required fields are `key`, `principal`, `owner`, `order`, `tool`, `arguments`, `label`, `queued`, `tries`, `state` and `message`. A record also has `edits` if the request has edits, and `base_revisions` if the request has that map. The queue makes each record from a request that it checked. It copies only these fields.

The queue writes these record versions:

- **Version 1.** The value of `version` is `1`. The queue writes a version 1 record for a request with no typed value, no sent field list and no revision token. Such a record is the record of release 1.3.0, with no change.
- **Version 2.** The value of `version` is `2`. For a request with no sent field list and no revision token, the queue writes a version 2 record only if an argument, an old value or a new value of the request is a typed value ([catalog rules](../../catalog/README.md#typed-values)). A version 2 record has the fields of version 1. It also accepts a typed value in `arguments`, in `old_value` and in `new_value`, and the edits of a repeated group. A group value is a typed value. It has at least one typed value. A version 2 record with no typed value is not valid, because the queue never writes it.
- **Version 3 (proposed for #357).** A request of a form or a grid with a trusted nonempty list of sent editable field addresses has the fields of version 1 or 2, and `sent_fields`. It also accepts typed values. A form list has 1 to 400 different field names that are own keys of the request arguments. A grid list has one address with its row and column, which agree with the request arguments. The kit copies this list from the checked request when it first queues the action. It is local metadata and does not go to the service. A rejected record can also have the checked receipt list `fields`, with the rules of [field refusals](field-refusals.md). No pending record has receipt fields. Versions 1 and 2 keep their exact old keys and accept no field list and no revision token.
  The queue also writes version 3 for a request with a revision token (#355). Such a record can have `base_revision` in an edit and the map `base_revisions`. With a token, `sent_fields` is optional, because page code can make a request with no form and no grid. Each other version 3 record needs `sent_fields`, unless a rule below says different. The queue sends the stored tokens with each try, and it does not compare them. No released kit writes version 3, so the tokens need no version of their own.
  The queue also writes version 3 for a request with a typed edit of a grid cell (#360). With such an edit, `sent_fields` is optional. Versions 1 and 2 accept no edit with the key `row`.
  The queue also writes version 3 for a request with a typed edit that names its bound value in `binding` (#363). With such an edit, `sent_fields` is optional. Versions 1 and 2 accept no edit with the key `binding`.

A record of each version can have the state `unresolved` or `stopped`, with the reason in `message`. A record with one of these states and no message is not valid. While the queue tries an `unresolved` action again, the store keeps the state `unresolved`, so a reload in that time does not lose it. A kit of release 1.5.0 or earlier does not know the two states, so it shows such a record as unreadable and does not send it.

A version 1 record with a typed value is not valid, so a queue reads it as unreadable. A typed value with a kind, a state or a key that this version does not know is also not valid. Thus `{"state":"unanswered"}`, `{"state":"unknown"}`, `false` and `"0"` stay four different values after a restart of the page. A kit of release 1.3.0 does not know version 2, so it shows a version 2 record as unreadable and does not send it.

The queue stores no secret and no token:

- The record has no header, no cookie and no credential. The send function adds them at the time of each try.
- The queue refuses a request with an argument name that looks like a credential, for example `token`, `password`, `secret`, `api_key`, `authorization` or `cookie`. It also refuses a field of a repeated group with such a name, in an argument or in an edit. This is a guard, not a proof. The application must not bind a secret as an argument of an action.
- A version 1 or 2 record is 200000 characters maximum as JSON. A version 3 record has the same limit for its initial request record, without the two new bounded lists. The later state, try count and receipt message keep their existing limits. The list of sent addresses is limited to 400 form names or one grid address. Each name has at most 40 characters. The receipt list is limited to 20 entries with the field-refusal text and address limits. These lists add at most 45000 characters as JSON, also with escaped text. No request data size allowance changes.

A queue takes a record from the store only if its version is supported and its keys, types and limits agree with the rules for that version. If a record has no `version`, the queue applies the version 1 rules. An invalid record or a record of an unknown version stays in the store. If it has this queue's principal, the queue shows it as `unreadable` and leaves it for dismissal. A record of a different principal or with no valid principal stays hidden. The queue never sends or retries these records. If the store has more than 100 valid records of the principal, the queue takes the oldest 100 and takes the others when it has room.

A `rich-text` value in a record has a contract version in each of its nodes. Before release 1.0.0, that version was `0.1.0`. From release 1.0.0, a node needs the major version of the rich text contracts and a minor version that is not larger, as [the fill version rule](../../catalog/schema/README.md#the-fill-version) says. The queue also accepts the exact version `0.1.0` in the arguments and the edits of a record. Thus an action that a device queued with an earlier kit stays pending after an upgrade, and the queue sends it with its stored values. The action elements do not accept `0.1.0` in a new value. `conformance/v1/queue/records.json` holds the cases.

The service worker does not keep an action and does not send one. It keeps only the files that the application lists.

## The age limit

An action can stay in the store for a long time, for example on a device that a person does not use for a month. With the option `maxAge`, the queue does not send an action that is older than the limit. An `unresolved` action has no age limit in the queue, so the send function must apply it. See "A result that changed".

- The age of an action is the time on the device clock since the action came into the queue. An action is too old when its age is more than `maxAge`.
- The queue checks the age when it loads, at each flush and before each try. It also does this check while the device is offline.
- An action that is too old gets a refusal from the queue, not from the service. The promise gives a receipt with `ok: false` and the message, and the element shows `Not done` with the message. If the page has no element for the action, the action stays in the queue as `rejected` until a person dismisses it. The queue then continues with the next action.
- The message is `The action waited too long. The device did not send it.` After a try with no receipt, the message is `The action waited too long. The device does not send it again.` The kit does not know if the service did that action.
- The limit does not apply to an `unresolved` action. See "A result that changed".
- With no `maxAge`, the queue has no age limit. This is the default.
- The limit uses the clock of the device. If the clock went back after the action came in, the queue cannot know the age, and the action is not too old. A service that needs its own limit reads `queued` from the send function.
- The age limit removes no record from the store. A refused action with no element stays in the store until a person dismisses it. A record of a different principal stays untouched. To remove the waiting actions of a person at sign-out, call `queue.clear()`. To remove old records, set `retention`. See "The retention time".

## The retention time

On a shared device, the records of a person who does not come back stay in the store. With the option `retention`, a queue removes each record that is older than the retention time. This also applies to a record of a different principal.

- The age of a record is the time on the device clock since its queue time, as for the age limit. A record is old when its age is more than `retention`.
- The queue removes old records when it loads and at each flush, also while the device is offline. The removal sends no action. A record of a different principal never shows in the entries of the queue.
- The queue does not remove a record whose owner holds its lock. That record belongs to a live queue of a different page. With no Web Locks API, the queue cannot know a live owner, and it removes the record.
- The queue never removes a pending action of its principal. A `queued`, `sent`, `stalled` or `unresolved` action stays, and the age limit decides if it goes out.
- The queue removes a `rejected` action, a `stopped` action and an unreadable record of its principal when they are old.
- A record with no valid queue time has no known age, and it stays. If the clock of the device went back, the record is not old.
- If `maxAge` and `retention` have a value, `retention` must be more than `maxAge`. Then a person can see an action that was too old before its record goes.
- With no `retention`, the queue removes no record because of its age. This is the default.
- A pending action of a person who does not come back in the retention time is lost. No person gets a message about it. Select a retention time that is longer than the longest time that a person stays away.
- Code of the kit must run to remove a record. An application with a sign-in page can open a queue there with a fixed principal text and `retention`.

The reasons are in [decision 0012](../decisions/0012-queue-retention.md).

## The principal

A device can have more than one person. An action that one person made must not go out with the credentials of a different person. Thus each record has the principal of its queue, and these rules apply:

- The application gives `principal` to `openQueue`. It names the person whose credentials the send function uses. If the application has tenants, the text also names the tenant. An application with no sign-in gives one fixed text.
- A queue takes, shows and sends only the records of its principal. A record of a different principal, and a record with no valid principal, stays in the store. No queue of a different principal sends it. A queue with a retention time removes such a record when it is old. See "The retention time".
- After a sign-out, close the queue. After the next sign-in, open a new queue with the new principal.
- If the same person signs in again, the queue of that person takes the records and sends them. With an age limit, the queue does not send a record that is too old. See "The age limit".
- Close the queue before the application changes the credentials of the send function. A closed queue calls the send function no more. A try that is in flight at that time continues, with the credentials that the send function gave to it.
- To remove the waiting actions that the queue holds at sign-out, call `await queue.clear()` before `queue.close()`. Clear leaves an action with a try in flight. The result of the try determines what the queue does with the record. Unreadable entries stay until dismissal. If the promise gives a number that is smaller than the number of usable actions with no try in flight, the store did not remove each of those actions.

The principal is an id, not a credential. Do not give a token as the principal.

## The store

A store supplies these methods. Each method returns a promise.

| Method | Result |
|---|---|
| `all()` | The list of all records. |
| `put(record)` | Keeps the record. A record with the same `key` replaces the old record. |
| `remove(key)` | Removes the record with this key. |
| `allEntries()` | Optional. The list of `{ key, record }` objects, where `key` is the key to pass to `remove`. Give this method if the store can hold records without their own store key. |

`indexedDbStore(name)` keeps the records in IndexedDB, so they stay after a reload. `memoryStore()` keeps them in memory only.

If a write fails after the queue accepted an action, the queue continues with the record in memory. After a reload, the queue can then send a completed action again. The key of the action is the same, so the service does not do it again.

## More than one page

Each queue has an owner id. With the Web Locks API, it holds a lock for that id until it closes and the storage work of any active try settles. This includes removal after a receipt and the write after a try with no receipt. When a queue loads or flushes, it takes usable records of its principal whose owner holds no lock, for example after a reload. Thus a second queue cannot take a record while the first queue can still update it for that try. Each page sends its own records, with no single send order across pages. A timed-out request can still be active in the transport or service, so the service must apply the idempotency key rule. On a device with no Web Locks API, use one page for each queue name.

## The action elements

`mu-action-button`, `mu-editable-form` and `mu-form-card` show a pending action with `data-state="pending"`. The attribute `data-wait` gives the detail: `sent`, `queued`, `stalled` or `unresolved`.

- `element.hold({ key, wait, tries, message })` sets the detail. The queue calls it. The key must be the key of the pending action.
- If no receipt comes back in `element.patience` milliseconds (the default is 30000), the element changes to `stalled` by itself. Thus each pending action has an exit, also without a queue. A receipt that comes back later is still valid.
- A `stalled` action shows the buttons `Retry` and `Cancel`. A `queued` action shows `Cancel`. An `unresolved` action shows `Retry`.
- A stopped action has `data-state="error"`, and its status starts with `Stopped`.
- `Retry` sends a `mu-action` event with a new request: the same `key` and a new `id`.
- `Cancel` sends a `mu-action-cancel` event with `detail.key`. The event can be canceled. If no listener prevents it, the action goes back to its start state with a message. The message says if a try left the device. After a try, the kit does not know if the service did the action, and the message says so.
- A queue prevents the event for each action that it holds. After the store removed the record, the queue calls `element.cancel(key)`, and then the action goes back to its start state.
- A receipt must have the `key` of the pending action, the `id` of one of its tries, or both. If it has both, both must match. The value of `ok` must be `true` or `false`. If present, `message` must be text of 200 characters maximum, and `reference`, `service` and `code` must each be text of 80 characters maximum. An invalid receipt leaves the action pending.

The element never shows `Done` without a receipt with `ok: true`.

## The queue component

`mu-action-queue` shows the actions of a queue as text, each with its state and its exits. Its contract is `catalog/action-queue.json`. The application fills it with `queueFill(label, queue.entries)` after each change, and the thread does not show it. Only the application knows its queue, so a fill from a model cannot claim it. After a reload, this component shows the actions that still wait and offers Dismiss for unreadable entries. The helper includes the first 100 unreadable entries. When a dismissal completes, the next fill can show another entry.

A button of the component sends a `mu-queue-step` event with `detail.key` and `detail.step`: `retry`, `cancel` or `dismiss`.

## The service worker

`src/offline/worker.js` lets the application load its pages offline. The application owns the worker file, its scope and its registration. The kit file has no `import` and no `export`, so a classic worker loads it with `importScripts`. Then the worker calls `mughamOffline.serve(self, { version, files })`.

| Option | Value |
|---|---|
| `version` | The version of the file list, 1 to 64 characters of letters, digits, `.`, `-` and `_`. A new version makes a new cache. |
| `files` | 1 to 500 URLs of the same origin, with no user name and no password. |

These rules apply:

- On install, the worker reads each file from the network and keeps it in the cache `mugham-shell <scope> <version>`. `<scope>` is the scope URL of the registration. If one file fails, the install fails.
- The worker reads each file with no credentials: no cookie, no HTTP sign-in and no client certificate. If the server gives an error or a redirect for a file, for example to a sign-in page, the install fails. Thus the cache holds only an answer that the server gives to each person. It never holds a page or data that the server makes for one signed-in person, so a second person on the device cannot get them.
- List only files that are the same for each person. An application whose files need a sign-in cannot keep them with this worker.
- On activate, the worker removes each older cache of its own scope and takes the open pages. It does not touch the cache of a different scope, so two applications on one origin can each have a worker.
- A new worker with a new version waits until the pages of the old worker close, as each service worker does. The application decides if it calls `skipWaiting()`. [The update helper](#the-update-helper) lets a page select the moment.
- The worker answers the two messages of [the update helper](#the-update-helper), and no other message.
- For a `GET` request of a listed URL, the worker asks the network first. If the network fails, it gives the file from the cache.
- A request to the network goes out as the page made it, with its credentials. The worker does not keep that answer.
- The worker does not answer other requests. Thus it keeps no API response and no action. A request with a different method, a different origin or a URL that is not on the list goes to the network as usual.

## The update helper

`watchUpdate(registration, options)` of `src/offline/update.js` finds a new version of the application files and loads the page again when the application says so. The package entry `mugham` also exports it. The helper does not register a worker and renders nothing. It never activates a worker and never loads the page again before a call of `apply()`.

```js
import { watchUpdate } from 'mugham';

const registration = await navigator.serviceWorker.register('worker.js');
const update = watchUpdate(registration, { onState: ({ state, version }) => showNotice(state, version) });
// Later, for example after the person saved the form:
const { ok, reason } = await update.apply({ check: () => !form.hasEdits });
```

### The options and the result

| Option | Value |
|---|---|
| `onState` | Necessary. A function that gets each report: `{ state, version, reason }`. |
| `reload` | Optional. A function that loads the page again. The default is `location.reload()`. |
| `container` | Optional. The object that gives `controller` and the event `controllerchange`. The default is `navigator.serviceWorker`. |

| Item of the result | Value |
|---|---|
| `state`, `version`, `reason` | The values of the newest state. |
| `apply({ check })` | Asks for the reload. It gives a promise of `{ ok, reason }`. |
| `close()` | Stops the helper. It sends no more reports, and `apply()` gives `ok: false` with the reason `closed`. |

### The states

| State | Meaning |
|---|---|
| `none` | No new version waits. This is the state at the start. |
| `waiting` | A new worker is installed and waits. `version` is the version that it gives to `serve`. If the worker gives no version in one second, `version` is an empty text. |
| `applying` | `apply()` passed the guard, and the page waits for the new worker or for the reload. |
| `refused` | `apply()` did not load the page again. `reason` gives the cause. The application can call `apply()` again. |
| `replaced` | A new worker controls the page, and the page is still the old one. This occurs when a different tab applied the update. The application decides if it calls `apply()` or shows a notice. |

`reason` is an empty text in each state other than `refused`. The result of `apply()` has `ok: true` only if the helper called `reload`. If not, it has one of these reasons:

| Reason | Cause |
|---|---|
| `none` | No new version waits. The state does not change. |
| `applying` | An earlier `apply()` still runs. The state does not change. |
| `closed` | The application closed the helper. |
| `check` | `check` did not give `true`, or it threw an error. |
| `active` | An offline queue of this page stores, sends or removes an action now. |
| `superseded` | A newer version came in the place of this one. The helper reports the newer version as `waiting`. |
| `timeout` | The worker did not take control in 10 seconds, for example because its file uses an earlier release of the kit, or because the page is not in the scope of the worker. |

### The rules

1. **One report for each new worker.** The helper reports `waiting` one time for each new worker. It also reports a worker that waits at the start. The first worker of an application is no update, so it gives no report.
2. **The guard.** `apply()` first looks at the queues of the page. While a queue stores, sends or removes an action, `apply()` refuses, so a reload does not cut an action or its cancel in the middle. Then it calls `check`, which can give a promise. Only the value `true` permits the reload. With no `check`, only the queues count.
3. **The guard runs two times.** The page can change while the new worker takes control. Thus the helper runs the guard again immediately before the reload. If the guard then refuses, the page stays, and the new worker already controls it. The next `apply()` loads the page again. It activates a worker only if a newer one waits.
4. **The application knows its own work.** The helper does not know a form with edits, an action that the page sends with no queue, or a queue with `memoryStore()`, which loses its waiting actions at a reload. Give a `check` for these.
5. **One reload.** One `apply()` calls `reload` one time at most. A different new worker that comes during the reload waits for a new call of `apply()` on the new page.
6. **Each tab.** When the new worker takes control, each other page that the old worker controlled reports `replaced`. The helper never loads those pages again on its own.

### The messages to the worker

The page sends these messages to the waiting worker. Each message has a port for the answer.

| Message | Result |
|---|---|
| `{ type: 'mugham-version' }` | The worker answers `{ version }`. |
| `{ type: 'mugham-activate' }` | The worker calls `skipWaiting()`. It gives no answer. |

The worker does a message only if the sender is a page whose URL is in the scope of its registration. It ignores each other message. This check stops a mistake. It is not a security boundary: a page of the same origin can load a page of the scope in a frame, and that page can activate the worker. Thus give each application that you do not trust its own origin.

The web app manifest, the icons and the install prompt belong to the application.
