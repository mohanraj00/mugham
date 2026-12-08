# Chapter 24. Check the actor

Reader B can read a message in the desk thread. Before the person uses the answer, they need to know who gave it. A message can have an actor with type `agent`, ID `loan-helper` and the expected name. Those values tell the desk what the message claims. They cannot prove that the message came from that helper. If the desk accepts those fields as proof, any message with the same fields gets the helper's credit.

## Take the expected actor from the application

The [actor](glossary.md#actor) identifies the writer who is credited on a message. The application can already know the writer before it passes the message to the kit. It can know which signed-in person submitted a question or which helper produced a reply through the application's transport. Keep that information with the reply. It gives the application an actor to compare with the actor in the message.

An [actor hook](glossary.md#actor-hook) is the `actorFor` function that page code gives the reader. The kit gives the function a copy of the envelope and checks the actor it returns. The returned type and ID must match the message. The name alone is not part of the match. Use trusted display names when the application controls the name that it puts in the message. The match does not sign a message or prove that a date in it is correct.

Returning the actor from the envelope itself would make the two values agree without checking the writer. Use transport or application information that the message cannot set. This fixture gets all the events in the checked thread from one known local helper. Thus the hook can return that helper without reading any field from the message. If a page receives replies from several producers, its trusted transport context must distinguish which actor gave each reply.

## Require the check on the checked thread

The reader can check a message's actor shape with no hook. This is the default. When a page must check the expected actor for every message it accepts, set `requireActor` to `true`. If page code forgets the hook, the kit refuses the message. If the hook throws, returns an invalid actor or returns a different type or ID, the kit also refuses the message. The same rule applies to history when you use the option on `readEnvelope`.

The kit checks again before it accepts later events that change a text message, such as a valid piece of text or an end event. A failed check on one of those later events leaves the open message as it was and adds a stream error. The check also applies to a snapshot that adds or replaces a message. This keeps later data subject to the same actor rule as the start of the answer.

The reader can give the hook the message IDs, actor and other message information, while leaving out the parts during a later text update. Keep the hook independent of the reply text. For example, an application that knows the actor at the start of a reply can keep that identity with the request and use it for every event of that reply. A hook should work before the kit has any answer text to show.

## Give the desk a checked thread

Copy the chapter 23 page to `24-loan-desk.html` and change the script path. Inside the production section, add **Checked messages** and the controls and thread below, after `session-thread` and before the closing section tag. The first thread is still the session lesson. The second thread has two fixture controls so you can see what happens with and without the actor hook.

<!-- source: examples/book/24-loan-desk.html -->
```html
      <h3>Checked messages</h3>
      <button id="check-writer" type="button">Read checked message</button>
      <button id="omit-hook" type="button">Read without an actor hook</button>
      <mu-thread id="verified-thread" label="Checked loan messages"></mu-thread>
```

Start `24-loan-desk.js` with this import to keep the chapter 23 session and queue on the page.

<!-- source: examples/book/24-loan-desk.js -->
```js
import './23-loan-desk.js';
```

Keep the `helper` import from chapter 23 after that line. Then set `requireActor` before the new thread reads an event. The two buttons use the same stated actor and text. The checked path supplies the hook from the application. The other path leaves it out.

<!-- source: examples/book/24-loan-desk.js -->
```js
const thread = document.getElementById('verified-thread');
thread.requireActor = true;
const actorFor = () => helper;
let messageNumber = 0;

async function show(check) {
  thread.actorFor = check;
  const messageId = `checked-answer-${++messageNumber}`;
  await thread.read([
    { type: 'TEXT_MESSAGE_START', messageId, metadata: { mugham: { actor: helper } } },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: 'The register lists the due date for each loan.' },
    { type: 'TEXT_MESSAGE_END', messageId },
  ]);
}

document.getElementById('check-writer').addEventListener('click', () => show(actorFor));
document.getElementById('omit-hook').addEventListener('click', () => show(undefined));
```

Open `/examples/book/24-loan-desk.html`. Select **Read checked message**. The thread shows **Loan helper** as the agent and the text `The register lists the due date for each loan.` Every press has a new message ID so that you can compare several results in the same thread. Both the question of who sent the message and the question of whether it belongs to this session still apply.

## Limits and common errors

Select **Read without an actor hook**. The message still states the same actor. The thread shows a refusal with the exact text `Actor check failed.` The reply text does not show. The book test checks both the refusal and the checked answer. The kit cannot recover a missing hook by trusting the name in the message.

If you load saved messages, use the same actor policy for the history reader. A saved actor field has the same limits as one from a stream. Calling the reader with the hook can check it against trusted history context. The kit does not authenticate the storage that supplied that history. The [envelope contract](../contracts/envelope.md#the-envelope) gives the hook and settings, and the [thread operation](../guides/operations/show-a-thread.md) gives the page calls.

The hook checks the author of a message. An action still needs its own service check. For example, even if Loan helper wrote an answer that says a reader can renew a book, the service must still check the reader's permission to renew that loan when it handles the request.

## What you know now

A message can name an actor. The application supplies the expected actor, and the kit compares the two. Requiring the hook makes the thread refuse when the check is missing.

[Chapter 25](25-versions-upgrades-and-conformance.md) checks what stays compatible when the desk changes to another version of the kit.
