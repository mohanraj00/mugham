# Step 3. A citation and the producer record

## Goal

Show where the return date came from and which part of the application supplied it.

## Concept

A [citation](../../../docs/book/glossary.md#citation) names a source and gives a [locator](../../../docs/book/glossary.md#locator), an address that identifies the record. The person can compare the answer with that record. A [producer record](../../../docs/book/glossary.md#producer-record) names the part of the application that made the answer. The reply still credits Loan helper as its actor. The two records tell the person where to check the date and what made the answer.

Read more in [Provenance and citations](../../../docs/book/07-provenance-and-citations.md) and [The producer record](../../../docs/book/08-the-producer-record.md).

## Code to write

In your `loan-desk.html`, add a paragraph after the line that ends in `</mu-thread>` in the Loan conversation section. It starts empty. It will show the record when the person selects **Open source**.

<!-- source: index.html -->
```html
      <p id="loan-source" role="status"></p>
```

In the module script, add the citation immediately before `const answer`. The address identifies the sample record. Your page will show that record from its own data.

<!-- source: index.html -->
```js
const citation = {
  source: 'Loan register, record L-1',
  locator: 'https://example.invalid/loan-register#L-1',
};
```

In `answer`, replace the line `slots: { authorship: helper },` with this line. The citation travels with the card.

<!-- source: index.html -->
```js
  slots: { authorship: helper, citation },
```

In `reply`, replace the line `metadata: { mugham: { actor: helper } },` with this line. The producer belongs to the reply that carries the card.

<!-- source: index.html -->
```js
  metadata: { mugham: { actor: helper, producer: { label: 'Desk fixture' } } },
```

Add this listener immediately before `await thread.read([...question, reply]);`. The kit sends `mu-open` when the person selects **Open source**. Cancel the kit's default open and show only the sample record for the known address.

<!-- source: index.html -->
```js
thread.addEventListener('mu-open', (event) => {
  event.preventDefault();
  if (event.detail.locator === citation.locator) {
    document.getElementById('loan-source').textContent = 'Record L-1: Tide tables is due on 6 May 2026.';
  }
});
```

On the checkpoint button, change `data-checkpoint="2"` to `data-checkpoint="3"` and its text to **Check step 3**.

## Expected result

Save and reload. The card shows `Source: Loan register, record L-1` and its address. The reply shows `Producer: Desk fixture`. Select **Open source**. The line below the thread says `Record L-1: Tide tables is due on 6 May 2026.`.

## Break it

Remove `locator: 'https://example.invalid/loan-register#L-1',` from `citation`. Save and reload. A citation needs an address, so the thread refuses the card and keeps the reply.

```text
This content did not show because it did not match the rules of the application.
Ask for this content again. If the refusal shows again, tell the owner of the application.
```

Open **Technical details**.

```text
card: slots.citation: missing key locator
```

Restore the line, save and reload.

## Checkpoint

Select **Check step 3**. The checks look for the source and producer, open the record and restore the text below the thread. All checks must show Pass.

## Full solution

Compare your page with the [full solution](index.html).

You can now give a reply a source that the reader can check and name the part of the application that made the reply.
