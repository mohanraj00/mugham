# Session change, version 1

A browser can be shared. A page can switch the signed-in person or the tenant, or sign the person out. After the switch, a result of the old session can still arrive. This contract gives the rules that make the kit discard such a late result, so that the kit never shows, keeps or caches data of the old session on the screen of the new session.

The kit side is `src/session.js`. The tests are `tests/session.test.mjs`, `tests/session-places.test.mjs` with one row for each place that keeps content, and the browser check `tests/browser/session.mjs` of `examples/apps/session-change.html`. The draft rule is in the [tree contract](tree.md#a-session-change) and in decision 0014, rule 12.

This contract is new in release 1.3.0. It is experimental until the [compatibility statement](../COMPATIBILITY.md) names it as stable.

## What the kit guarantees

On an ordinary page that binds a session, the kit gives these guarantees for its own elements:

1. After a change, a sign-out or a move to another session, the kit shows no content that it holds for the old person. This includes messages, rows, region items, typed text, files and receipts.
2. A result that arrives late does not show. A bind, a change, an end or a move to another session makes a running read and a running fetch late. A message that `push` accepted before the first bind is not late, so it stays, as bound rows do.
3. A queue sends no action after its session ends, or while its root is on the page at a place with another session or with no session. No queue, `onAction` handler or thread of the new session takes an action that a person started in the old session. If the page gives `read`, no action goes out while `read` gives another value or throws.
4. After a sign-out, the kit calls no page fetch until the next change.

The kit does not control the code of the page. The page code is trusted:

- Page code can read a value before or during a change, for example in a capture listener on a field. It can keep that value and show it later.
- Page code can show old data in its own nodes, or give old data to the kit with the new session value.
- Page code can change the session in a callback that the kit calls. Then the kit clears the content that it showed during that callback. See "A change in a callback".

The sections below give the limits for a region, a queue and a registered component.

## The session value

The session value is a text of 1 to 128 characters. The page makes it, for example from an id that names the person, the tenant and the sign-in. The kit does not read its parts. The kit never shows the value, and a discard event does not contain it.

Make a new value for each sign-in. Then a late result of an earlier sign-in of the same person is also a late result.

## Bind a session

`bindSession(root, { value, read })` binds a session on a node of the page. It gives `{ errors, session }`. If the errors list is empty, the session is bound. The function does not throw.

| Key | Value |
|---|---|
| `value` | Necessary. The session value. |
| `read` | Optional. A function that gives the current session value of the origin, for example from a record that all tabs share. See "Several tabs". |

The session governs each node below `root`, also in the open shadow roots. The kit finds the session of a node with the same walk as a bound source: up the parent nodes, and from a shadow root to its host. The nearest session governs. A second bind on the same root is refused.

## The session function

| Call | Result |
|---|---|
| `session.value` | The current value, or `null` after a sign-out. |
| `session.change(next)` | Sets the new value. `next` is a text of 1 to 128 characters. Gives a list of errors. A change to the current value does nothing. |
| `session.end()` | Signs out. The value becomes `null`. After `end()`, no late result shows until the next `change`. |

On a change or a sign-out, the kit clears each owner of the session, in the same task as the call. An owner is an element or a region that keeps content of the session:

1. Each bound source view aborts its open fetch, removes its shown rows and shows `loading`. After a change, it opens its source again, so the page fetch gives the rows of the new session. After a sign-out, it stays in `loading`, and the next change opens the source. See "Bound rows" for a source with `rows`.
2. Each `mu-thread` removes each message, each partial message, each notice, each pending action and each open confirm step. Each running `read` stops at its next event.
3. Each queue that `queueActions` connected closes and removes its listeners. It sends nothing more. Its records stay in the store for their principal. Connect the queue of the new principal with `queueActions` again. See "A queue and its session".
4. Each region and each compose area of each `surface` shows its default page content again. In this document, a region is also a compose area. The nearest session of the region governs it, also when the root of the surface is above the root of the session. A later `surface` over a region with no arranged item takes the children of that time as the default content.
5. Each field, form, data grid, upload, action button and approval queue removes what the person gave: typed text, changes that are not sent, an open cell editor, chosen files, an open confirm step, a pending state and a receipt. Then it shows the fill of the page again. The action binding of the page stays. No edit or action event goes out for the removed text.
6. Each [replay](replay.md) leaves the page. `captureReplay` makes a record only from content of the present session.

A thread removes also the final messages of the old session. They are data of the old person.

The kit first clears all owners. Only then does it show page content again, open the sources of these owners again or report an error. See "A change in a callback" for an element that page code moves during the clear. If one owner fails, the kit still clears the others. The failed owner shows no content, and the browser reports the error. An element with typed text, files or an action stays empty until its reset is complete. A new fill or a new actor starts that reset again.

### A change in a callback

Page code can call `change` or `end` in a function that the kit calls, for example `thread.bind`, the render of a registered component or the abort listener of a fetch. These rules apply:

- `session.value` has the new value immediately after the call.
- After a thread or a region shows new content, the kit compares the session again. If the session changed, the kit clears that thread or region in the same task. `arrange` and `compose` give their session error, and `thread.followUp` throws its `TypeError`.
- The compare after new content also calls `read`. If the shared record changed during the callback, the kit clears the thread or the region, also before this tab calls `change`.
- While the kit clears the owners, `push`, `arrange` and `compose` are refused, also with the new value.
- An abort listener of a fetch runs while the kit clears the owners. If it moves a source element to another session, that element opens its source immediately. Then the page fetch runs before all owners are clear, and page code can still read typed text of the old person. The clear removes that text in the same task. Do not move elements in an abort listener.
- This clear also removes content of the new session that the page gave to the same thread or region in the callback. Give the new content after the callback ends.

### Content that is not on the page

The kit or the page can hold an owner that is not on the page, for example the default content of a region while the region shows other items. An owner keeps the session of its content when it leaves the page:

- A change or a sign-out of that session also clears the owner.
- An owner can have content that came outside each session. If the owner is on the page during a change of another session, it keeps that content, also when the page then moves it below that session. The content is not content of the person of that session.
- If such an owner is off the page during a change, the kit cannot know the session of its content. Thus each change of a session in the page clears it.
- What the page gives to an owner before the first bind belongs to the first session that governs the owner on the page. This applies to its content, to the `values` of a surface, to a source with `rows` and to a queue. After a move to another session, it does not show or go out.
- The fill that the page gives to a kit element also belongs to that first session. If a root above the element has a session while the root is off the page, the fill belongs to that session. After a move to another session, the fill stays visible as page content, but the kit refuses its follow-ups and its captures. The page must fill the element again. The kit refuses the follow-ups of a fill from a place with no session in a session that changed after the fill.
- An owner that comes back below the same session keeps its content. If the page moves it to a place with another session or with no session, the kit clears it when it connects, as at a change. A source then opens again at the new place, and a queue closes.
- A region and a queue root are page nodes, so a kit element or a registered component in them starts this compare when it connects. A registered component does not start it if its class has its own `connectedCallback` and a prototype that cannot change. If the page moves such a component, or a region that has only such components, to another session, the text of a person and the items of the region stay until the next change of one of the two sessions. Clear them before the move.
- If the page itself removes the arranged items of a region and then moves the empty region to another session, no element starts the compare. The region stays empty and does not show its default content until the next change or the next connect of a kit element in it. It shows no content of the old session. If the empty region is then at a place with no session, the next `arrange` with the last session value first clears the region. A surface with no bound `values` then shows the fill, as in each region with no session. A surface with bound `values` gives the error for earlier values, so call `surface` again.
- If the page binds a session below a root that already has a session, the kit clears the owners below the new root. The first session above an owner does not clear it.
- A thread that is off the page needs the value of its last session for `push`. A region that is off the page needs it for `arrange` and `compose`.
- An owner can be below a session root that is itself off the page. Then that session governs `push`, `arrange` and `compose`. Before the owner takes the first accepted result of that session, the kit removes its content of an earlier session. A refused result changes nothing.
- Other content that comes in that state, for example from `thread.read`, can be lost. The kit compares the session when the root connects. If the owner still has the record of an earlier session, the kit clears all its content and stops the read. Start the read after the root is on the page.
- If `read` fails or gives a different value when a thread comes back, the thread loses its content. If `read` fails or does not agree before an update of a thread that stays on the page, the thread does not show the update. It keeps its messages, because the session did not change, and shows them at the next update when `read` agrees. If `read` agrees before the update but not after it, the thread loses its content.

The kit keeps only weak references to the owners, so a removed element does not stay in memory.

### A queue and its session

A queue has one principal. `queueActions(root, queue)` takes an action, a cancel and a queue step only from an element with the same nearest session as `root`. The place and the session of the element at the start of the event count, also if a listener moves the element or changes the session. It stores and sends nothing for an element of a nearer session, also before a change of that session. Connect the queue of a session at its root or below it. If a queue refuses an action for this reason, and no other queue and no `onAction` handler takes it, the element shows the error `The action was not sent.` With no queue and no handler above the element, the action stays pending, as in release 1.2.0.

Before each send, the queue compares the session of `root` again. If `root` left its session and is on the page at a place with another session or with no session, the queue closes and does not send. A queue whose root is off the page continues in its last session until that session changes or ends. Its records stay in the store for their principal.

If the session is the same, but `read` gives another value or throws, the queue waits. It sends nothing in this pass and stays open. The action keeps its key, the try does not count, and the element shows that the action waits. For this short wait, an action with no earlier try shows `Waiting for a connection.`, also when the device is online. A person can cancel the action while it waits. The queue then removes it, and it does not go out. Immediately before a send, the queue writes the try to the store and asks `read` again. During this write, the state is `sent` and a cancel gives `false`. If the page reloads at this time, the queue can count one try more than the tries that left the device. The next flush tries again: the `online` event, a new action or a retry of a person. If another person signed in, `change` in this tab closes the queue.

An action that a person starts while `read` does not agree goes to no queue and no handler, and the element shows `The action was not sent.` The next press starts a new action. If the person tries an earlier action again at that time, the new try does not go out. The service possibly did the action in an earlier try, so the action stays pending with its key, and the element shows `No receipt came back.` An upload shows this text after its time limit.

A sign-out closes each connected queue. If the page connects a queue after the sign-out, that queue keeps each action that it takes for its principal, and it sends nothing. The next change closes the queue, and its records stay in the store. Connect the queue of the new principal after the change.

### A source after a change

If rows come late, or if a session is bound during the fetch, the element shows `loading` and not a refusal. It opens its source again when the session has a current value, at the latest at the next `change`. After a sign-out, the kit does not call the page fetch, also for a new element, until the next `change`. If an open waits for a free fetch place of its source, the kit compares the session with `read` again before it calls the page fetch. A sort, a filter or a new page of open rows also compares the session with `read`, and shows no row if they do not agree.

A change to a group or to the open row uses the same compare. After a session clear, the next view starts from the fill, and the kit does not restore focus to a control of the cleared rows.

## Late results

Each asynchronous result keeps the session of the call that started it. Before the kit shows, keeps or caches the result, it compares that session with the current session. If a bind, a change or an end came after the start, the kit discards the result and shows nothing. A missing value counts as a different value. After a sign-out, no result shows.

| Result | The start | What the kit discards |
|---|---|---|
| Stream event | `thread.read(source)` | The next event and each later event. The read stops the source. |
| Stream event or snapshot from the page | `thread.push(event, { session })` | An event with a missing or a different `session`. |
| Source rows | The open of a bound source | The rows of a fetch that settles after the change. |
| Receipt | The action of a person | The receipt. The element gets no receipt and no state. |
| Follow-up message | The press on a follow-up in a thread | The message, if the nearest session of the element is not the session of the thread, or if that session changed after the press. `thread.followUp` throws a `TypeError` if the session of the thread is not current. |
| Follow-up | The fill that showed the row | The press. The kit sends no `mu-follow-up` event. |
| Replay | `showReplay(parent, record, { session })` | A record with a missing or a different `session`. The call gives the state `late` and shows nothing. |
| Arrange fill | `surface(...).arrange(value, { session })` | A fill with a missing or a different `session`. The call gives the error `(arrange): the fill does not belong to the current session`. |
| Compose tree | `surface(...).compose(value, { session })` | A tree with a missing or a different `session`. The call gives an error with the code `late-result`. |

The nearest session of the element that shows the rows governs a source, also when the page bound the source above the root of the session. The nearest session of the region governs an arrange fill and a compose tree.

A `mu-follow-up` event of a page component has no press of the kit. The thread then uses the nearest session of the node that sent the event. If the thread refuses a follow-up for its session, it shows no notice and sends one `follow-up` discard. With no session in the page, the thread takes each follow-up, as in release 1.2.0. `thread.followUp(request)` is a call of the page, so it uses the session of the thread at the call.

### Bound rows

A source with `rows` has no fetch, so its rows belong to the session at the time of the bind. After a change or a sign-out, the kit does not show them. The same applies if the page moves the root of the source to another session, and to an element below a nearer session: the rows end with the session in which the page bound them. If such an element is open, a change or a sign-out of the outer session clears it in the same task, and also each element that shows fixed rows of a source on that element. A data grid then also loses its edits that are not sent, because they are edits of those rows. Other elements below the nearer session keep their content. After a sign-out of its nearest session, an element that names the source shows `loading`. In each other case, it shows a refusal. Do one of these:

- Bind the source with `fetch`, so that each open gives the rows of the current session.
- After the change or the move, call `bindSource` again with the same name on the same root and the rows of the new session, then fill the element again. The second bind is permitted only if the session of the first rows changed or ended, if the root left it, or if a change cleared the root, for example a table that showed fixed rows of an outer session.

The first bind of a session does not change the rows that the page bound before it. From then on, they are rows of that session: its change, its end or a move of the root to another session ends them, also in an open element below a nearer session.

If the root of the rows is off the page with no known session, each change of a session ends its rows, as for each other owner.

With no session bound, `push`, `arrange`, `compose` and `showReplay` need no `session`, and each result shows as in release 1.2.0.

### Bound values of a surface

A surface keeps a frozen copy of its `values` from the time of the `surface` call. For each region, these values belong to the session of the region at that time. After a change, a sign-out or a move of the region to another session, the surface does not show them again in that region. `arrange` then changes nothing and gives the error `(arrange): the values of this surface belong to an earlier session, so call surface again`, also with the new session value. `compose` gives the same text with the code `late-result`. Call `surface` again with the values of the new person.

The first bind of a session does not change the values that the page gave before it. From then on, they are values of that session, and a move of the region to another session ends them. If the region has no kit element or registered component during a move away and back, the kit does not see the move, and the values stay values of their session. Values from a place with no session do not show in a session that changed after the `surface` call. A surface with no `values` works after a change.

If `read` fails or does not agree immediately after an `arrange` or a `compose`, the kit clears the region, and its values also end. Call `surface` again.

The action bindings and the actor of a surface stay after a change, because they are page code. If they belong to a person, the page must also make a new surface for the new person.

## Several tabs

The kit itself does not lock across tabs. If the page gives `read`, the kit calls it before each show of a late result. If `read` gives a value that is not the current value, or if it throws, the kit shows no result. `read` is best when it only gives the value. A `change` or an `end` in `read` still has its effect. The result or the action that the kit asked for then belongs to the old session, so it does not show or go out. The kit can then call `read` again inside the first call, so `read` must not throw in that case. If it throws, a source can stay in `loading` until the next fill or `change`.

These are the steps for a page that has several tabs:

1. Keep the session record of the origin in a store that all tabs share, for example `localStorage`.
2. Give a `read` function that reads that record.
3. For a switch, take a lock with the Web Locks API, for example `navigator.locks.request('session-switch', ...)`. In the lock, write the record, then call `session.change(next)` or `session.end()`.
4. In each other tab, listen for the `storage` event of the record. Call `session.change(next)` or `session.end()` with the new value.

Between step 3 and step 4, `read` makes each tab discard the late results of the old session. It also stops each action in the tab: `onAction`, `thread.perform`, `deliverReceipt` and the queue call no send function. After a sign-out, `read` must give `null`. If it gives another value, an action on the sign-out page, for example a sign-in button, does not go out.

The kit calls `read` immediately before it calls the handler or the send function. Another tab can change the record after that, so the service must also check the session of each request.

### Back and forward cache

A browser can show a page again from its back and forward cache, with the content of the old person. Send the page with `Cache-Control: no-store`, or call `session.change` or `session.end` on a `pageshow` event with `persisted`.

## Events

The kit sends one `mu-session-discard` event for each discarded result. The event goes to the root of the session, or to the root of the start session if the node left the page. It bubbles and it is composed. Its detail is `{ kind }`, and `kind` is `stream`, `snapshot`, `rows`, `receipt`, `follow-up`, `arrange`, `compose`, `replay` or `proposal`. The event has no data of the result. Content that a change clears before it shows, for example a partial message or an event that waits for the next frame, sends no discard event.

## Compatibility

A page that never binds a session works as in release 1.2.0.

In a page that binds a session, these are the differences for an element that the page moves or keeps:

1. A thread, a source element, a region or an element with typed text, files or a receipt that moves out of its session, or to another one, loses that content. In the same session, it keeps it.
2. A thread or a region off the page needs the value of its last session.
3. Page content with typed text, files or a receipt returns to its page fill at a change.

## What the application owns

The application owns sign-in, the session record, the store of each person and tenant, and its own encryption. The kit only discards and refuses late results in its own elements. The page owns the data of its fills. A node that the page filled and does not fill again stays on the page with that fill. The kit refuses its follow-ups and its receipts after a change, but the page must remove or fill again its own content. A listener of `queue.watch` is page code, so remove the listener of the old queue at a change.
