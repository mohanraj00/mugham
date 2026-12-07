# Chapter 8. The producer record

Loan helper gives both the explanation and the card in the loan desk. The actor label tells the person that the two messages came from the same helper. The citation names the loan record. The desk can still use different producers to make the text and the card. If a reader reports a problem with one answer, the name of the helper is useful, but it does not say which model or set of content the application used for that message.

## Keep the actor and producer distinct

A [producer](glossary.md#producer) is the part of the application that makes an answer. An application can choose one producer for short text and a different producer for a card. The [actor](glossary.md#actor) still identifies the writer in the conversation. A [producer record](glossary.md#producer-record) is information from the application about how it made one agent message. It has a label for the producer and can give the name and version of a model and the version of the content it used.

This gives the person more than one way to ask about the answer. **Loan helper** says which actor wrote it. The producer record tells which producer, model and content the application reports for that reply. The citation still gives the record a person can check. A content version in a producer record can name the version of a whole register. It does not point to the particular loan that supports the date.

An application can keep the same actor when it changes the producer. The person can still see that they are talking to Loan helper. The part under each message identifies the producer for that message. Use the names and versions that the application records when it runs the producer. The kit checks the producer record's form. It cannot prove which model ran, that the model used the stated content or that the answer is true.

## Read one record with each answer

Give `producer` in `metadata.mugham` with the actor. For a text message, the record goes on the start event. The pieces of text and the end event use the message ID and do not set a new record. For a card, put the record on the snapshot event that gives the fill. When the reader accepts a record, the thread shows it in a line under that message's parts. The record is optional, so a message with no record has no producer line.

<!-- diagram -->
```text
Question has a person as its actor                 -> No producer line
Explanation has Loan helper and a text producer    -> Text producer line
Card has Loan helper, a card producer and a source -> Card producer line and citation
```

The question has a person as its actor and no producer line. The explanation has Loan helper as its actor and a line for the text producer. The card also has Loan helper as its actor. It has a line for the card producer, and the card still shows its citation.

## Name the two producers in the loan desk

Copy chapter 7 to `08-loan-desk.html` and change the module path in the [full page](../../examples/book/08-loan-desk.html). Keep the thread and the place for the local source record.

<!-- source: examples/book/08-loan-desk.html -->
```html
  <script type="module" src="08-loan-desk.js"></script>
```

In the [full script](../../examples/book/08-loan-desk.js), give the explanation and the card these two fixed records. The content version is the same because both fixtures use the same loan record. The model names and versions are sample labels. The example gives fixed text and a fixed card. It calls no model.

<!-- source: examples/book/08-loan-desk.js -->
```js
const textProducer = {
  label: 'Desk text fixture',
  model: { name: 'Sample text model', version: '1' },
  content: 'Loan register 2026-05-01',
};
const cardProducer = {
  label: 'Desk card fixture',
  model: { name: 'Sample card model', version: '1' },
  content: 'Loan register 2026-05-01',
};
```

Use `recordProducer` to add the producer to an event while keeping the existing actor. Put one record on the start of the text reply and the other on the card snapshot. Give the thread the original question with no producer record. The text and end events in `rest` go to the reply that `start` opened.

<!-- source: examples/book/08-loan-desk.js -->
```js
function recordProducer(event, producer) {
  return { ...event, metadata: { mugham: { ...event.metadata.mugham, producer } } };
}

const [start, ...rest] = reply;
await thread.read([...question, recordProducer(start, textProducer), ...rest, recordProducer(citedAnswer, cardProducer)]);
```

Open `/examples/book/08-loan-desk.html`. The person asks the same question. The explanation still comes from Loan helper. Under its text, the thread shows `Producer: Desk text fixture, Sample text model 1, Loan register 2026-05-01`. The card has a separate line, `Producer: Desk card fixture, Sample card model 1, Loan register 2026-05-01`. The author and source labels on the card still have their jobs. Use **Open source** to read the same local record as in chapter 7.

## Limits and common errors

A person message cannot have a producer record. If you attach one of these records to the question's start event, the thread shows `Refused message` in place of the question. The test checks the exact reason and checks that the refused message has no producer line.

<!-- source: examples/book/08-refusal.txt -->
```text
metadata.mugham.producer: must be on an agent message
```

The reader checks the fields of a producer record. For example, if you include `model`, give both its name and version. It cannot verify those claims, and a producer label cannot take the place of the actor check. A record tells you what the application reports. Use the citation to check the content of the answer. [The producer record rules](../contracts/envelope.md#the-producer-record) give each optional field.

If the application knows the producer but has no model or content version to give, it can send just the producer label. The record belongs to one message. Use the information for that message even when the same helper gave several earlier answers. This lets a reader report which line they saw, instead of having to guess whether the whole conversation used the same producer.

## What you know now

The actor gives the writer's identity. A producer record gives information about how the application made an agent reply. The citation still gives the person a place to check the answer.

[Chapter 9](09-a-button-with-a-binding.md) returns to the single answer page from chapter 4 to show how a person can request a renewal.
