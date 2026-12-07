# Session change, version 1

A browser can be shared. A page can switch the signed-in person or the tenant, or sign the person out. After the switch, a result of the old session can still arrive. This contract gives the rules that make the kit discard such a late result, so that the kit never shows, keeps or caches data of the old session on the screen of the new session.

The kit side is `src/session.js`. The tests are `tests/session.test.mjs`, `tests/session-places.test.mjs` with one row for each place that keeps content, and the browser check `tests/browser/session.mjs` of `examples/apps/session-change.html`. The draft rule is in the [tree contract](tree.md#a-session-change) and in decision 0014, rule 12.

This contract is new in release 1.3.0. It is experimental until the [compatibility statement](../COMPATIBILITY.md) names it as stable.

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

1. Each bound source view aborts its open fetch, removes its shown rows and shows `loading`. Then it opens its source again, so the page fetch gives the rows of the new session. See "Bound rows" for a source with `rows`.
2. Each `mu-thread` removes each message, each partial message, each notice, each pending action and each open confirm step. Each running `read` stops at its next event.
3. Each queue that `queueActions` connected closes and removes its listeners. It sends nothing more. Its records stay in the store for their principal. Connect the queue of the new principal with `queueActions` again. See "A queue and its session".
4. Each region of each `surface` shows its default page content again. The nearest session of the region governs it, also when the root of the surface is above the root of the session.

5. Each field, form, data grid, upload, action button and approval queue removes what the person gave: typed text, changes that are not sent, an open cell editor, chosen files, an open confirm step, a pending state and a receipt. Then it shows the fill of the page again. The action binding of the page stays. No edit or action event goes out for the removed text.

A thread removes also the final messages of the old session. They are data of the old person.

The kit first clears all owners. Only then does it show page content again, call the page fetch of a source or report an error. If one owner fails, the kit still clears the others. The failed owner shows no content, and the browser reports the error.

### Content that is not on the page

The kit or the page can hold an owner that is not on the page, for example the default content of a region while the region shows other items. An owner keeps the session of its content when it leaves the page:

- A change or a sign-out of that session also clears the owner. If an owner is off the page and the kit knows no session for it, each change of a session in the page clears it.
- An owner that comes back below the same session keeps its content. If the page moves it to a place with another session or with no session, the kit clears it when it connects, as at a change. A source then opens again at the new place, and a queue closes.
- A region and a queue root are page nodes, so a kit element or a registered component in them starts this compare when it connects. A registered component does not start it if its class has its own `connectedCallback` and a prototype that cannot change. If the page moves such a component, or a region that has only such components, to another session, the text of a person and the items of the region stay until the next change of one of the two sessions. Clear them before the move.
- If the page binds a session below a root that already has a session, the kit clears the owners below the new root. The first session above an owner does not clear it.
- A thread that is off the page needs the value of its last session for `push`. A region that is off the page needs it for `arrange`.
- If `read` fails or gives a different value when a thread comes back, the thread loses its content.

The kit keeps only weak references to the owners, so a removed element does not stay in memory.

### A queue and its session

A queue has one principal. `queueActions(root, queue)` takes an action, a cancel and a queue step only from an element with the same nearest session as `root`. It stores and sends nothing for an element of a nearer session, also before a change of that session. Connect the queue of a session at its root or below it. If no queue and no `onAction` handler takes the action, the element shows the error `The action was not sent.`

### A source after a change

If rows come late, or if a session is bound during the fetch, the element shows `loading` and not a refusal. It opens its source again when the session has a current value, at the latest at the next `change`. After a sign-out, the next `change` opens the source again. A sort, a filter or a new page of open rows also compares the session with `read`, and shows no row if they do not agree.

## Late results

Each asynchronous result keeps the session of the call that started it. Before the kit shows, keeps or caches the result, it compares that session with the current session. If a bind, a change or an end came after the start, the kit discards the result and shows nothing. A missing value counts as a different value. After a sign-out, no result shows.

| Result | The start | What the kit discards |
|---|---|---|
| Stream event | `thread.read(source)` | The next event and each later event. The read stops the source. |
| Stream event or snapshot from the page | `thread.push(event, { session })` | An event with a missing or a different `session`. |
| Source rows | The open of a bound source | The rows of a fetch that settles after the change. |
| Receipt | The action of a person | The receipt. The element gets no receipt and no state. |
| Follow-up message | The press on a follow-up in a thread | The message. `thread.followUp` throws a `TypeError` if the session is not current. |
| Follow-up | The fill that showed the row | The press. The kit sends no `mu-follow-up` event. |
| Arrange fill | `surface(...).arrange(value, { session })` | A fill with a missing or a different `session`. The call gives the error `(arrange): the fill does not belong to the current session`. |

The nearest session of the element that shows the rows governs a source, also when the page bound the source above the root of the session. The nearest session of the region governs an arrange fill.

### Bound rows

A source with `rows` has no fetch, so its rows belong to the session at the time of the bind. After a change or a sign-out, the kit does not show them, and an element that names the source shows a refusal. Do one of these:

- Bind the source with `fetch`, so that each open gives the rows of the current session.
- After the change, call `bindSource` again with the same name on the same root and the rows of the new session, then fill the element again. The second bind is permitted only for a root that the changed session governs.

The first bind of a session does not change the rows that the page bound before it.

With no session bound, `push` and `arrange` need no `session`, and each result shows as in release 1.2.0.

## Several tabs

The kit itself does not lock across tabs. If the page gives `read`, the kit calls it before each show of a late result. If `read` gives a value that is not the current value, or if it throws, the kit shows no result.

These are the steps for a page that has several tabs:

1. Keep the session record of the origin in a store that all tabs share, for example `localStorage`.
2. Give a `read` function that reads that record.
3. For a switch, take a lock with the Web Locks API, for example `navigator.locks.request('session-switch', ...)`. In the lock, write the record, then call `session.change(next)` or `session.end()`.
4. In each other tab, listen for the `storage` event of the record. Call `session.change(next)` or `session.end()` with the new value.

Between step 3 and step 4, `read` makes each tab discard the late results of the old session.

### Back and forward cache

A browser can show a page again from its back and forward cache, with the content of the old person. Send the page with `Cache-Control: no-store`, or call `session.change` or `session.end` on a `pageshow` event with `persisted`.

## Events

The kit sends one `mu-session-discard` event for each discarded result. The event goes to the root of the session, or to the root of the start session if the node left the page. It bubbles and it is composed. Its detail is `{ kind }`, and `kind` is `stream`, `snapshot`, `rows`, `receipt`, `follow-up` or `arrange`. The event has no data of the result. Content that a change clears before it shows, for example a partial message or an event that waits for the next frame, sends no discard event.

## Compatibility

A page that never binds a session works as in release 1.2.0.

In a page that binds a session, these are the differences for an element that the page moves or keeps:

1. A thread, a source element, a region or an element with typed text, files or a receipt that moves out of its session, or to another one, loses that content. In the same session, it keeps it.
2. A thread or a region off the page needs the value of its last session.
3. Page content with typed text, files or a receipt returns to its page fill at a change.

## What the application owns

The application owns sign-in, the session record, the store of each person and tenant, and its own encryption. The kit only discards and refuses late results in its own elements. The page owns the data of its fills. A node that the page filled and does not fill again stays on the page with that fill. The kit refuses its follow-ups and its receipts after a change, but the page must remove or fill again its own content. A listener of `queue.watch` is page code, so remove the listener of the old queue at a change.
