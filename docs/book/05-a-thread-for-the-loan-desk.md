# Chapter 5. A thread for the loan desk

Chapter 4 shows one checked answer. It fits under a fixed question on the page. A person at the loan desk can ask more than one question. If the page keeps replacing the same answer, it can be hard to see which question the helper answered or who wrote the line above it. Keep the questions and answers together in the order they appeared. Give each message a visible writer so the person can follow the exchange.

## Keep each message in the conversation

A [thread](glossary.md#thread) is an ordered list of messages. At this desk, the person asks when *Tide tables* is due. Loan helper answers with the card from chapter 4. The question comes from the person. The card comes from the helper. The thread shows a name and type for both, so a reader can see that the card belongs to the agent's reply.

The message ID distinguishes one message from another. The [actor](glossary.md#actor) ID distinguishes one writer from another. The same helper can give several replies, so the helper ID cannot take the place of the message ID. In one conversation, the thread keeps each message at the position where it first appeared. Giving a value to a message that is already open does not move it to the end of the list.

The desk has one question and one reply in this step. The thread can also show two questions from one person before a reply or a notice from the system. It shows the actor type `human` as **Person**, `agent` as **Agent** and `system` as **System**. A name helps the reader tell two people or two agents apart. If the actor has no name, the thread shows the actor ID in its place.

Chapter 4 gave the page an [envelope](glossary.md#envelope) directly and the page made the article. `mu-thread` has a reader that makes envelopes from [events](glossary.md#event). An event is one item of input to the reader. It can open a message, add text, finish a message or give a whole component. Give the reader the events in order. The reader gives the thread the envelopes that it can show, with the parts and the actors already checked for form.

## Give the reader the question and the card

An interface can get events from another program. This page uses a fixed list that it imports from a local file. The event keys in the list use a format called AG-UI 1.0. You only need four event types for this page. The first three open the question, give its text and end it. Each uses `loan-question-1`, so the reader knows which message the text belongs to. The `metadata` object carries information about the event. The opening event puts the writer in `metadata.mugham.actor`, where the reader looks for it. A [bound session](glossary.md#session) is a session whose identifier page code attaches to an element so the kit can check which results belong there. If page code binds a session and then changes it or signs out, the thread clears the earlier messages. This example has one fixed conversation and binds no session. The next chapter shows what happens between the start and the end of a message.

Start the [event fixture](../../examples/book/05-events.js) with the two actors and the JSON import. `reader` is the person who asks the question, `helper` is the agent, and `answer` is the corrected card fill from chapter 3.

<!-- source: examples/book/05-events.js -->
```js
import answer from './03-corrected.json' with { type: 'json' };

const reader = { type: 'human', id: 'desk-reader', name: 'Loan reader' };
export const helper = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
```

<!-- source: examples/book/05-events.js -->
```js
export const question = [
  { type: 'TEXT_MESSAGE_START', messageId: 'loan-question-1', metadata: { mugham: { actor: reader } } },
  { type: 'TEXT_MESSAGE_CONTENT', messageId: 'loan-question-1', delta: 'When must I return Tide tables?' },
  { type: 'TEXT_MESSAGE_END', messageId: 'loan-question-1' },
];
```

The reply is a [snapshot](glossary.md#snapshot). It supplies the whole card at once. The `ACTIVITY_SNAPSHOT` event has `activityType` set to `mugham.fill`, so the reader knows that `content` carries one [fill](glossary.md#fill). It uses `format: 2`, as did the component part in chapter 4. It also gives the actor and a different message ID. The kit checks the card data against its contract before it shows the card.

<!-- source: examples/book/05-events.js -->
```js
export const cardAnswer = {
  type: 'ACTIVITY_SNAPSHOT',
  messageId: 'loan-answer-1',
  activityType: 'mugham.fill',
  metadata: { mugham: { actor: helper } },
  content: { format: 2, fill: answer },
};
```

<!-- diagram -->
```text
Page gives a question's start, text and end -> Reader makes the person's envelope
Page gives the whole answer card           -> Reader makes the agent's envelope
                                                    |
                                                    v
                                       Thread shows the person, then the agent
```

The page gives the start, text and end of the question, then the whole answer card. The reader makes the person's envelope from the question and the agent's envelope from the card. The thread shows them in that order.

## Put the thread on the page

Copy the chapter 4 page to `05-loan-desk.html`. In the [full page](../../examples/book/05-loan-desk.html), change the script path to `05-loan-desk.js` and replace the single message and its status with a thread. Use **Loan conversation** as the section heading. The person now asks the question inside the thread.

<!-- source: examples/book/05-loan-desk.html -->
```html
      <h2 id="question">Loan conversation</h2>
      <mu-thread id="loan-thread"></mu-thread>
```

Use `define` from the thread module. It defines the thread and the kit components it can show. In the [full script](../../examples/book/05-loan-desk.js), set `actorFor` before `read`. `trustedActor` looks up the expected actor for each fixed message ID. Add the map and the function after the card snapshot in the event fixture. The last map entry is for the explanation in chapter 6. A real application must get the expected actor from trusted information about who sent the message. The ID in an incoming event cannot prove who sent it.

<!-- source: examples/book/05-events.js -->
```js
const actors = new Map([
  ['loan-question-1', reader],
  ['loan-answer-1', helper],
  ['loan-explanation-1', helper],
]);
export const trustedActor = (message) => actors.get(message.messageId);
```

<!-- source: examples/book/05-loan-desk.js -->
```js
import { define } from '../../src/thread/index.js';
import { question, cardAnswer, trustedActor } from './05-events.js';

define();
const thread = document.getElementById('loan-thread');
thread.actorFor = trustedActor;
await thread.read([...question, cardAnswer]);
```

Open `/examples/book/05-loan-desk.html`. The list starts with **Loan reader** and **Person**, above the question. The card follows under **Loan helper** and **Agent**. The card shows `Due: 2026-05-06`. The question and reply are two messages, even though the page gave all their events in one call.

The thread displays the conversation from the list that the page supplied. It does not send the question to a helper when the page calls `read`. In an application, your code gathers the events from the source and gives them to the thread in order.

## Limits and common errors

An event that starts a message must identify an actor. If you remove `metadata` from the question's start event, the thread shows `Refused message` with no actor name or question. It gives this reason.

<!-- source: examples/book/05-refusal.txt -->
```text
metadata.mugham.actor: a required field is missing
```

Text and end events for that refused question do not restore it. The next valid message can still show. Restore the start event's actor to show the question again on a fresh page. [Show a thread](../guides/operations/show-a-thread.md) gives the public calls and the other results.

## What you know now

The thread builds an ordered conversation from events. Each valid message has its own identity and a named writer. A missing actor causes a refusal for that message.

[Chapter 6](06-partial-and-final-messages.md) follows a reply while the thread has only some of its words.
