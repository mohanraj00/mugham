# Chapter 23. The trust boundary

Reader A starts a renewal and asks a question. Reader B then starts to use the same desk. A reply that was right for Reader A could arrive while Reader B is looking at the page. The reply can still fit its contract. If the page shows it, the check of its form did not protect Reader A's data. The desk needs to know who can see a result and whether it still belongs to the current session.

## Check form and check authority

A [trust boundary](glossary.md#trust-boundary) is a place where data crosses into code that must decide what to accept. The kit checks form and the bindings that page code gives it. The application checks [authority](glossary.md#authority). Authority decides who can read a loan, bind its values, renew it, or view a saved answer. The source of that decision belongs to the application and its service.

<!-- diagram -->
```text
Model output, service results and saved records
                 |
                 v
Application checks origin, authority and current session
                 |
                 v
Kit checks form, declared bindings and session where bound
                 |
                 v
Page shows accepted data or a refusal
```

Model output, service results and saved records cross into the application. The application checks origin, authority and the current session. The kit checks the form and declared bindings. It also checks the session where the page bound one. The page can then show accepted data or a refusal. The kit keeps model text as text, but text that fits can still make a false claim.

| Input | What the kit checks | What the application must verify |
| --- | --- | --- |
| Fill or document text | The component, version, field types, limits and slots. The renderer uses text nodes for text. | The facts needed for a decision, and what custom element code does with the data. |
| Message actor | The actor shape. With a hook it compares the type and ID to the actor from the page. | Who wrote the message, using trusted application or transport context. |
| Bound value | The binding name, field, meaning and label rules. It shows the value with the context supplied by the page. | The figure, subject and source, and who can read it. |
| Source row | The declared column types, key rules and limits. The offline source also checks its request and result. | Which reader can see the rows and columns, and how to keep saved copies apart. |
| Compose tree | Its area, permitted children, limits, contract fields and binding references. The page call also checks the current place and session. | Which components, actions and data that area should use for this reader. |
| [Replay record](glossary.md#replay-record) | The shape, size, fills, stored rows and references. The replay is read-only. | Where the record came from, whether the stored claims are trustworthy, and who can view it. |
| Receipt | The result fields and any supplied request ID or key. A result from an earlier bound session cannot confirm the new control. | The service's identity and whether it can report this result for this request. The service must authorize each renewal and apply each key once. |

A valid citation still needs a source that supports the claim. A link check covers the URL the kit opens. It cannot prove the destination of a redirect. The application also owns the scope of any image origin policy and the credentials used to send actions. See [the security boundary](../../SECURITY.md) and [the replay contract](../contracts/replay.md#what-the-application-owns).

Save replay records where the model and other people cannot change them. At capture, the application can save a fingerprint of the record separately and compare it before showing the replay. A matching fingerprint checks whether the saved text changed. The access check still decides who can view the record.

## Bind the session before you give the desk data

The page chooses an opaque session value. The kit compares the whole value without reading its parts. Give the value for the current visit to `bindSession`. On a change or sign-out, the kit clears the content and state it owns for that session. The page still owns its own nodes, any cached records, and the choice of credentials. It must clear its own data or give new data for the new session.

Copy the chapter 22 page to `23-loan-desk.html` and change the script path. Add the reader controls and a thread at the end of the production section, after the list of pending actions, as in the [full page](../../examples/book/23-loan-desk.html). The other desk fixtures stay outside this section.

<!-- source: examples/book/23-loan-desk.html -->
```html
      <h3>Reader session</h3>
      <p id="current-reader" role="status"></p>
      <button id="switch-reader" type="button">Switch reader</button>
      <button id="deliver-answer" type="button">Deliver the earlier answer</button>
      <p id="session-result" role="status"></p>
      <mu-thread id="session-thread" label="Reader session messages"></mu-thread>
```

The [script](../../examples/book/23-loan-desk.js) binds the session before it connects the queue. The principal identifies the person whose requests the queue can send. The session value identifies this visit. A new visit can have a new session value even for the same principal.

Start the [full script](../../examples/book/23-loan-desk.js) with these imports. The first two load the earlier parts of the desk, as in chapter 22. Do not import `22-loan-desk.js`. That script makes a queue with no session, and this page makes its own.

<!-- source: examples/book/23-loan-desk.js -->
```js
import './18-loan-desk.js';
import './21-loan-desk.js';
import { bindSession } from '../../src/kit.js';
import { makeLoanQueue } from './22-queue.js';
import { helper } from './13-loan-data.js';
```

Then choose the two session values, bind the first one and open the queue for its reader.

<!-- source: examples/book/23-loan-desk.js -->
```js
const first = { value: 'desk-visit-a', principal: 'desk-reader', label: 'Reader A' };
const second = { value: 'desk-visit-b', principal: 'desk-guest', label: 'Reader B' };
const root = document.getElementById('production-root');
const { errors, session } = bindSession(root, { value: first.value });
if (errors.length) throw new Error(errors.join('; '));

export const queues = makeLoanQueue(root);
await queues.openFor(first.principal);
```

`reader` holds the element that shows the current reader name. `notice` holds the element that shows the discard message. The `answer` function sends three events to the thread. Its last parameter is a session value. It passes that value in the `session` option of `thread.push`. For the first message, the page gives the current session value for Reader A.

<!-- source: examples/book/23-loan-desk.js -->
```js
const thread = document.getElementById('session-thread');
const reader = document.getElementById('current-reader');
const notice = document.getElementById('session-result');
reader.textContent = first.label;

function answer(messageId, text, value) {
  for (const event of [
    { type: 'TEXT_MESSAGE_START', messageId, metadata: { mugham: { actor: helper } } },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text },
    { type: 'TEXT_MESSAGE_END', messageId },
  ]) {
    thread.push(event, { session: value });
  }
}

answer('visit-a', 'Reader A can see this loan message.', session.value);
```

The **Deliver the earlier answer** control uses the saved value. The switch gives the desk a new value before it opens the queue for the new principal. `queueActions` closes the earlier queue at the change. The earlier queue's records stay in its store.

<!-- source: examples/book/23-loan-desk.js -->
```js
const earlier = session.value;
document.getElementById('deliver-answer').addEventListener('click', () => {
  answer('late-a', 'This answer belongs to Reader A.', earlier);
});
root.addEventListener('mu-session-discard', (event) => {
  notice.textContent = `The kit discarded a late ${event.detail.kind} result.`;
});

const switchReader = document.getElementById('switch-reader');
switchReader.addEventListener('click', async () => {
  switchReader.disabled = true;
  const errors = session.change(second.value);
  if (errors.length) throw new Error(errors.join('; '));
  reader.textContent = second.label;
  notice.textContent = '';
  await queues.openFor(second.principal);
  answer('visit-b', 'Reader B can see this loan message.', session.value);
});
```

Open `/examples/book/23-loan-desk.html`. The reader session shows `Reader A`, and the thread shows `Reader A can see this loan message.`

## Limits and common errors

Queue a renewal while offline, then select **Switch reader**. The first message and queue entry leave the screen. Reader B sees their own message and `No pending actions.` Now select **Deliver the earlier answer**. The notice says `The kit discarded a late stream result.` The answer text does not show. Connecting the fixture now does not send Reader A's stored request. The book test checks that the old record stays unchanged.

A common error is to get the current value when the reply arrives, then attach it to old data. The kit can only compare the value that page code gives it. Keep the value from the start of the request and check the provenance of data before you store it or write it into your own page nodes. A session change does not reverse a completed action at the service. The [session contract](../contracts/session.md) gives the rules for late streams, rows, layouts and receipts.

## What you know now

The kit can check that a result fits its contract and that its bound session is current. The application decides who can see or change the underlying data.

[Chapter 24](24-check-the-actor.md) applies that distinction to the actor named in a message.
