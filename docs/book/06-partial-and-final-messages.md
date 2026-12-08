# Chapter 6. Partial and final messages

In chapter 5 the desk could show the full loan card as soon as it received the fill. A helper can also give an answer in pieces. Imagine that the first text the desk gets is `Tide tables is due ` and then the source stops. The person can see that an answer began, but the part with the date is still missing. If the page presents those words as a finished reply, the person has to guess whether the helper stopped early or the desk failed to show something. A message needs a visible state while it is still open.

## Receive pieces in order

A [stream](glossary.md#stream) gives events in order. One event can give a small piece of a text reply while a later event gives the rest. The page passes the events to the same thread. The thread opens a [partial message](glossary.md#partial-message), adds each piece and keeps the same actor and message ID. The person can see the words that arrived and the label **Partial**. The label tells the person that there can be more text.

Only a valid `TEXT_MESSAGE_END` for that message makes it [final](glossary.md#final-message). The next message does not finish the earlier one. The end of the source also does not finish it. A source can stop after giving a few events, and the message can still be partial. The kit keeps these two states apart. The source can have ended while the answer is still open. If the page changes a bound session during a read, the thread clears the old message and discards subsequent events from that read.

The message ID tells the reader where to put each piece. A text content event gives the new piece in `delta`. The reader adds it to the text already in that part. Give a space at the end or start of a piece if the space belongs in the answer. The reader joins the characters it receives. It does not insert punctuation or decide which words go together.

The sender can finish one sentence and still have another sentence to give. A period in the text does not make the message final. If two messages are open, the end of one leaves the other partial. The end event gives the ID of the message it closes. Keep each ID with its own pieces of text and its end event. This lets the reader finish a message without changing any other message in the thread.

## Give the answer one piece at a time

The desk now puts a short explanation before the card. It is a separate message with ID `loan-explanation-1`. The actor is still Loan helper. Import `helper` from the chapter 5 event fixture. Keep the `loan-explanation-1` entry in the actor map there so `trustedActor` can check this message. If you built only the first two entries for chapter 5, add `['loan-explanation-1', helper]` now. The event list gives the start, two pieces of text and the end. Save it in the [reply fixture](../../examples/book/06-events.js). The fixture gives the same values each time the page opens.

<!-- source: examples/book/06-events.js -->
```js
import { helper } from './05-events.js';

const messageId = 'loan-explanation-1';
export const reply = [
  { type: 'TEXT_MESSAGE_START', messageId, metadata: { mugham: { actor: helper } } },
  { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: 'Tide tables is due ' },
  { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: 'on 6 May 2026.' },
  { type: 'TEXT_MESSAGE_END', messageId },
];
```

<!-- diagram -->
```text
Start explanation -> Open message and show Partial
First text piece  -> Add "Tide tables is due "
First source ends -> Keep the message Partial
Next text piece   -> Add "on 6 May 2026."
End explanation   -> Mark the message final and remove Partial
Card snapshot     -> Add the completed card as its own message
```

The start opens the explanation and the thread shows Partial. The first text piece adds `Tide tables is due `. The first source ends and the message stays partial. The next text piece adds `on 6 May 2026.` The end event makes the explanation final and the label goes away. The card snapshot adds the completed card as a separate message.

## Leave the source early, then finish the message

Copy the chapter 5 page and change the script path to `06-loan-desk.js`. In the [full page](../../examples/book/06-loan-desk.html), add a button after the thread. It releases the rest of the fixed events when you choose. There is no delay to guess or wait for in this example.

<!-- source: examples/book/06-loan-desk.html -->
```html
      <button id="finish-answer" type="button">Finish answer</button>
```

Copy `05-loan-desk.js` to `06-loan-desk.js` and keep `define` and the actor check. In the [full script](../../examples/book/06-loan-desk.js), import the reply and replace the single `read` call with the code below. The first call reads the question and the first two reply events. The button reads the remaining two events and the whole card. It uses the same thread so the text can finish in the same message.

<!-- source: examples/book/06-loan-desk.js -->
```js
import { reply } from './06-events.js';
```

<!-- source: examples/book/06-loan-desk.js -->
```js
await thread.read([...question, ...reply.slice(0, 2)]);

const finish = document.getElementById('finish-answer');
finish.addEventListener('click', async () => {
  finish.disabled = true;
  await thread.read([...reply.slice(2), cardAnswer]);
}, { once: true });
```

Open `/examples/book/06-loan-desk.html`. You see the finished question and the agent's first words with **Partial**. The thread's `state` is `ended` because the first call read all the events it got. In `thread.messages`, the explanation has `state` equal to `partial`. Select **Finish answer**. The text gains its date, the partial label goes away and the card appears below it. The explanation now has `state` equal to `final`. The thread shows the completed text without adding a visible **Final** label.

## Limits and common errors

If the sender leaves out `TEXT_MESSAGE_END`, the explanation stays `partial` and the visible **Partial** label stays present, even if the thread has state `ended`. The first half of the example deliberately shows this condition. The test checks the state of the thread and the message separately, then checks both again after the end event. Use an end event for each text message that finished. A complete card snapshot is already final when the reader accepts it, because it gives the card in one event.

The thread can apply several events in one update. A fast source can give all the text and the end marker before the page has shown an intermediate state. The desk uses the button so you can inspect the unfinished state. The [envelope stream rules](../contracts/envelope.md#the-stream) give the fields and limits of each event.

## What you know now

The thread shows the words it has with Partial while a text message is open. An end event for that message makes it final. The end of the source alone does not make that change.

[Chapter 7](07-provenance-and-citations.md) gives the finished card a source that the person can check.
