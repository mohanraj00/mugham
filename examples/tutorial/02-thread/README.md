# Step 2. A thread with an agent message

## Goal

Show the person's question and the helper's return-date card in one conversation.

## Concept

A [thread](../../../docs/book/glossary.md#thread) keeps messages in order and shows who wrote each one. This lets a person see which question the helper answered. The kit puts the actor and content of each message in an [envelope](../../../docs/book/glossary.md#envelope). A message ID identifies the message. An actor ID identifies the writer, who can write more than one message.

The thread builds its envelopes from [events](../../../docs/book/glossary.md#event), the items that the page gives to its reader. You give three events for the person's text and one event for the helper's reply. The reply is a [snapshot](../../../docs/book/glossary.md#snapshot), an event that supplies a complete fill. The card from step 1 becomes a [message part](../../../docs/book/glossary.md#message-part) in the helper's reply.

Read more in [Actors and envelopes](../../../docs/book/04-actors-and-envelopes.md) and [A thread for the loan desk](../../../docs/book/05-a-thread-for-the-loan-desk.md).

## Code to write

Keep your `loan-desk.html` from step 1. In that file, replace the heading with `id="loan-heading"` and the `mu-card` below it with these two lines. The question will now come from the thread.

<!-- source: index.html -->
```html
      <h2 id="loan-heading">Loan conversation</h2>
      <mu-thread id="loan-thread"></mu-thread>
```

Replace the **Check step 1** button in the same file. The new value of `data-checkpoint` selects the checks for this step.

<!-- source: index.html -->
```html
      <button type="button" data-checkpoint="2">Check step 2</button>
```

In the module script, replace the `defineComponents` import and call with the following code. Keep the checkpoint import. The new call registers the thread and the kit components that it can show.

<!-- source: index.html -->
```js
import { defineThread } from 'mugham';

defineThread();
```

Keep the `helper` and `answer` declarations. Remove the three lines before the closing script tag that start with `const card = document.getElementById('loan-card');` and end with `card.fill = answer;`. In their place, write the events for the person's question.

The start event gives the actor in `metadata.mugham.actor`. The content event gives the text in `delta`. The end event completes the message. Use the same message ID in all three events so the reader can put the text in the correct message.

<!-- source: index.html -->
```js
const reader = { type: 'human', id: 'desk-reader', name: 'Loan reader' };
const question = [
  { type: 'TEXT_MESSAGE_START', messageId: 'loan-question-1', metadata: { mugham: { actor: reader } } },
  { type: 'TEXT_MESSAGE_CONTENT', messageId: 'loan-question-1', delta: 'When must I return Tide tables?' },
  { type: 'TEXT_MESSAGE_END', messageId: 'loan-question-1' },
];
```

Below `question`, add the reply. Give it a new message ID and use Loan helper as its actor. The value `mugham.fill` tells the reader that the event contains a component fill. The value `format: 2` tells the reader how to read that fill. The `version` in `answer` still tells the card which contract version to use.

<!-- source: index.html -->
```js
const reply = {
  type: 'ACTIVITY_SNAPSHOT',
  messageId: 'loan-answer-1',
  activityType: 'mugham.fill',
  metadata: { mugham: { actor: helper } },
  content: { format: 2, fill: answer },
};
```

Add this code before the closing script tag. The [actor hook](../../../docs/book/glossary.md#actor-hook) gives the kit the expected writer for each message. In this fixed example the page knows both writers, so it can look them up by the sample message IDs. The kit compares the expected type and ID with those in the event. In an application, get the expected writer from the source that sent the message. Then give the thread the question events and the reply in order.

<!-- source: index.html -->
```js
const actors = new Map([
  ['loan-question-1', reader],
  ['loan-answer-1', helper],
]);
const thread = document.getElementById('loan-thread');
thread.actorFor = (message) => actors.get(message.messageId);
await thread.read([...question, reply]);
```

## Expected result

Save the file and reload your page. Under **Loan conversation**, **Loan reader** and **Person** appear above the question. **Loan helper** and **Agent** appear on the next message, above the card. The card shows `Due: 2026-05-06` and `Author: same as the message`. Its arrow button still hides and shows the date.

## Break it

In the module script, remove `metadata: { mugham: { actor: helper } },` from `reply`. Save and reload. The thread needs an actor on the reply event, so it keeps the question and shows this refusal in place of the reply.

```text
Refused message
metadata.mugham.actor: a required field is missing
Ask for this content again. If the refusal shows again, tell the owner of the application.
```

Restore that line in `reply`, save and reload.

## Checkpoint

Select **Check step 2**. The checkpoint looks for the question from the person, the reply from the agent and the card inside the reply. It checks that the card control still works. All checks must show Pass.

## Full solution

Compare your page with the [full solution](index.html). The head of the solution uses the local files of the repository.

You now know how to put text and a card in the same conversation, with a writer for each message. The card keeps the fill you used in step 1.
