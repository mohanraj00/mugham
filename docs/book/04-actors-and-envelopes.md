# Chapter 4. Actors and envelopes

The loan desk can show an answer and tell a person when its data fails a check. It also needs to tell the person who gave the answer. Imagine two messages that say `You can keep the book until Friday.` A person at the desk may take the message from a librarian as permission. The same words from the loan helper can be an answer that the person still needs to check. Once you remove the name from the message, the person has only the words to go on.

Every message needs to show who wrote it and what kind of writer it came from. A name inside the text is easy for any writer to copy. Even a valid loan date says nothing about who supplied it. Keep the identity in a field that the application can check and show with the message.

## Keep the actor with the message

An [actor](glossary.md#actor) has a type and an ID. The type says whether the writer is a person, an agent or the system. The ID distinguishes one actor from another. An optional name gives the person words they can recognize, such as `Loan helper`. In this example the [agent](glossary.md#agent) is the program that supplies the answer. A model can produce the words for that program. The application gives the agent its identity.

The actor identifies the writer of the full message. The [author](glossary.md#author) is the actor credited on content such as the card. The card's [authorship slot](glossary.md#authorship-slot) is a [slot](glossary.md#slot) that carries that credit. Chapter 1 set `actor` from page code and `mount` used it to fill the slot. In this example the page reads a complete message and sets the card's actor before it applies the card fill. The element checks the authorship slot against that setting. Matching the card with the actor keeps the card from taking credit from one writer while it appears inside a message from another.

An [envelope](glossary.md#envelope) keeps the message together. It has its own version and message ID. The message ID names this message. The actor ID states who wrote it and can be the same on many messages. The envelope also has a [state](glossary.md#state) and a list of [message parts](glossary.md#message-part) in order. The loan desk uses `final` for the complete sample answer. It puts an opening sentence first and a component part with the card fill second. The envelope carries the actor claim. The fill tells the card what to show.

## Check the actor in the application

The kit can check the form of an actor. For example, it can see that the type is `agent` and that the ID is text. Those checks cannot prove that the message came from the loan helper. An input can contain a valid actor field and still claim someone else's identity. The application needs a source of identity that the message cannot set, such as the identity of the person who signed in or the identity attached by trusted application code to an answer from its own helper.

The page can give `readEnvelope` a function called `actorFor`. The kit compares the type and ID returned by the function with those in the envelope. A difference in the name alone does not fail this comparison. Use the trusted name from the application when you display it yourself, as this example does. The lesson page knows one helper from its own code. Its `actorFor` function returns that helper for the sample answer. A real application must know the source of an answer before it chooses which actor to return. Copying `value.actor` back from the input would give the input control over the check.

<!-- diagram -->
```text
Envelope -> Reader checks the message, parts and actor
              |
              +--> Refused message -> Page shows the message error
              |
              +--> Accepted message -> Page shows the actor and text
                     |
                     +--> Component part -> Page gives the fill to the card
                     +--> Refusal part -> Page shows the card error
```

The reader checks the message, its parts and its actor. If the reader refuses the message, the page shows a message error. If the reader accepts the message, the page shows the actor and text. It gives a component part's fill to the card or shows a card error for a refusal part.

## Show a complete message

Copy the third page and script to `04-loan-desk.html` and `04-loan-desk.js`. Change the module path in the [full page](../../examples/book/04-loan-desk.html). Replace the card and correction controls with the article and status below. The article starts hidden until the page has a message to show.

<!-- source: examples/book/04-loan-desk.html -->
```html
      <article id="message" aria-labelledby="speaker" hidden>
        <h3 id="speaker"></h3>
        <p id="message-text"></p>
        <mu-card id="loan-card"></mu-card>
      </article>
      <p id="message-status" role="status"></p>
```

In the [full script](../../examples/book/04-loan-desk.js), keep `define()`, import `readEnvelope` and use the corrected fill from chapter 3 as `answer`. Replace the code that switches between fills with a message. The `envelope` key gives the version of the envelope. The `agui` key gives the version of the event format that it maps. Chapter 5 uses that format to build a thread. The component part gives `format: 2`, the fill format inside the envelope. The card contract version stays in the fill. The [envelope contract](../contracts/envelope.md#the-envelope) gives each field.

<!-- source: examples/book/04-loan-desk.js -->
```js
import { readEnvelope } from '../../src/envelope/envelope.js';
import answer from './03-corrected.json' with { type: 'json' };
```

<!-- source: examples/book/04-loan-desk.js -->
```js
const helper = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
const envelope = {
  envelope: 1,
  agui: '1.0',
  messageId: 'loan-answer-1',
  actor: helper,
  state: 'final',
  parts: [
    { type: 'text', text: 'Here is the return date for this loan.' },
    { type: 'component', format: 2, fill: answer },
  ],
};
```

Add `showMessage` after the envelope declaration, then call it with the sample envelope. The script reads the envelope before it shows the article. If the envelope is refused, the page hides the article and shows the first error. If only the card is refused, the page keeps the actor and opening text and shows `The card did not pass its checks.` in the status. When the second part is a component, set the card's actor before you give it the checked fill.

<!-- source: examples/book/04-loan-desk.js -->
```js
export function showMessage(value) {
  const message = readEnvelope(value, undefined, { actorFor: () => helper });
  const article = document.getElementById('message');
  const status = document.getElementById('message-status');
  article.hidden = message.state === 'refused';
  if (article.hidden) {
    status.textContent = `Refused message. ${message.errors[0]}`;
    return;
  }

  const [intro, part] = message.parts;
  document.getElementById('speaker').textContent = `Agent: ${helper.name}`;
  document.getElementById('message-text').textContent = intro?.type === 'text' ? intro.text : '';
  status.textContent = part?.type === 'refusal' ? 'The card did not pass its checks.' : '';
  const card = document.getElementById('loan-card');
  card.hidden = part?.type !== 'component';
  if (!card.hidden) {
    card.actor = helper;
    card.fill = part.fill;
  }
}

showMessage(envelope);
```

Open `/examples/book/04-loan-desk.html`. Below the same question, the article shows `Agent: Loan helper`, the opening sentence and the card with `Due: 2026-05-06`. The heading names the actor before the person reads the answer. The card still has its own author credit, with the actor that page code gave it.

## Limits and common errors

To see the actor check fail, change `actor: helper` in the envelope to `actor: { type: 'human', id: 'reader' }`. Keep `actorFor` unchanged. The claimed actor has a valid shape. Its type and ID differ from the trusted helper, so the page displays `Refused message. Actor check failed.` with no article. Restore `actor: helper` to see the answer again.

An error in the card can have a smaller effect. If you use the refused fill from chapter 3 as `answer`, the envelope reader keeps the text part and replaces the component part with a refusal part. This page shows the actor and opening sentence with `The card did not pass its checks.` The message still has a known writer. The bad card is absent.

## What you know now

An envelope keeps the identity and the content of a message together. The kit checks the form of that identity and can compare it with the actor from the application. The application must know who supplied the message.

[Chapter 5](05-a-thread-for-the-loan-desk.md) shows how a thread puts messages from people and agents in one conversation.
