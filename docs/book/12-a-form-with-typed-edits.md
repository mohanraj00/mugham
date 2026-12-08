# Chapter 12. A form with typed edits

The loan desk now lets a person review a renewal before it sends the request. It also needs to let that person correct a note. Suppose the note says `Return to shelf B.` A person changes it to `Return to shelf C.` The service can receive the new value, but on its own the new value does not tell the service why the person changed it. The note might be wrong, the person might choose between two shelves, or the person might replace a shelf assignment made by a rule. The words of the new note can be the same in all three cases.

## Keep the change and its reason together

A [typed edit](glossary.md#typed-edit) records the field, the earlier value, the new value, the person and the time. It also records the [edit type](glossary.md#edit-type) that the person chose. The type gives the reason as one of three categories. A person can use the same new value with different types, because the type says what the change means.

| Edit type | What the person means at the loan desk |
|---|---|
| [Judgment](glossary.md#judgment) | Shelf B was acceptable, but I chose shelf C. |
| [Correction](glossary.md#correction-edit) | Shelf B was wrong. Shelf C is correct. |
| [Override](glossary.md#override) | A rule or another source gave shelf B. My decision is to use shelf C. |

The form asks for the type when the value of a typed field changes. The person selects the type. The kit makes the record from that choice and sends it with the request. This keeps the reason with the value that the service can apply. The recorded type tells the service what the person selected. It cannot prove that the earlier value was wrong.

## Give the form a binding and a starting value

The catalog component is `editable-form`. The page binds `loan.save_note` and the ID of the loan. It also sets the form title, the save label and the allowed [editable field](glossary.md#editable-field). The `editable` map names `note` and its label. The `typed` list requires that this field record an edit type when it changes. The action binding names the [editor](glossary.md#editor). The author of the form content still comes from `actor` as in chapter 4. The desk credits Loan helper for the starting value and records the person's ID for the edit.

The form's fill gives the initial value for `note` and sets `typed: true` on that field. The kit checks the flag against the binding. This lets the page require a typed edit even when another source supplied the starting value. The loan ID comes from the action binding and goes to the service. The ID stays out of the editable fields, so a change to the note cannot select another loan.

<!-- diagram -->
```text
Page binds the tool, loan ID, editable field and editor
         |
         v
Person changes Loan note and selects Correction
         |
         v
Kit sends the new note and one edit with the same new value
         |
         v
Fixture records the note and returns a receipt -> Kit shows Done
```

The page binds the tool, loan ID, editable field and editor. The person changes Loan note and selects Correction. The kit sends the new note and one edit with the same new value. The fixture records the note, returns a receipt and the kit shows Done after it accepts the receipt.

## Add the loan note form

Copy the last page to `12-loan-desk.html` and change the script path to `12-loan-desk.js`. Keep the renewal controls. Add this section inside the answer section, after the renewal event list in the [full page](../../examples/book/12-loan-desk.html). The last two elements show what the local fixture receives.

<!-- source: examples/book/12-loan-desk.html -->
```html
      <section aria-labelledby="note-heading">
        <h3 id="note-heading">Edit the loan note</h3>
        <div id="note-editor"></div>
        <p id="fixture-note"></p>
        <pre id="edit-record" aria-label="Edits received by the fixture"></pre>
      </section>
```

Start `12-loan-desk.js` with the imports below. The first import keeps the answer and renewal controls from chapter 11. Use the kit helpers to make the form and connect it to the local service. The nested `field` fill gives the note value and the typed flag.

<!-- source: examples/book/12-loan-desk.js -->
```js
import './11-loan-desk.js';
import { fill, mount, onAction } from '../../src/kit.js';

const initialNote = 'Return to shelf B.';
const noteBinding = {
  tool: 'loan.save_note',
  arguments: { loan_id: 'L-1' },
  title: 'Loan note for Tide tables',
  label: 'Save note',
  editable: { note: 'Loan note' },
  typed: ['note'],
  editor: { type: 'human', id: 'desk-reader' },
};
const form = mount('editable-form', {
  title: 'Loan note for Tide tables',
  submit_label: 'Save note',
  fields: [fill('field', { name: 'note', label: 'Loan note', value: initialNote, typed: true })],
}, {
  parent: document.getElementById('note-editor'),
  actor: { type: 'agent', id: 'loan-helper', name: 'Loan helper' },
  action: noteBinding,
});
```

After you mount the form, find the two elements that display the fixture result. Show the starting note before the person edits it. The handler first checks the tool and loan ID. It returns a refusal if either is wrong. For a valid request, it shows the saved note and the edit record from the fourth argument, then returns a receipt.

<!-- source: examples/book/12-loan-desk.js -->
```js
const note = document.getElementById('fixture-note');
const record = document.getElementById('edit-record');
note.textContent = `Fixture note: ${initialNote}`;
onAction(form, (tool, args, _id, request) => {
  if (tool !== 'loan.save_note' || args.loan_id !== 'L-1') {
    return { ok: false, message: 'The service cannot save this loan note.' };
  }
  note.textContent = `Fixture note: ${args.note}`;
  record.textContent = JSON.stringify(request.edits, null, 2);
  return { ok: true, message: 'The loan note was saved.', reference: 'N-1' };
});
```

Open `/examples/book/12-loan-desk.html`. Change `Return to shelf B.` to `Return to shelf C.` The **Edit type** group appears. Select **Save note** before choosing a type. The field shows `Choose an edit type.` and sends no request. The fixture note stays at shelf B. Select **Correction** and save again. The fixture shows the changed note. The form shows `Done: The loan note was saved.` after it accepts the receipt.

The edit record shows `field` as `note` and `type` as `correction`. `old_value` gives the note from the fill. `new_value` gives the same note as the request's `note` argument. `actor` identifies the editor as `desk-reader`. `time` gives the time of the last change of the value or the type in UTC. The value of `time` depends on when you make the edit.

## Limits and common errors

The kit records no edit for a typed field if the person returns it to the value in the fill. The edit type group closes and clears its selection. If you want a later edit to start with a newly saved note, give the form a new fill with that saved value. The old value in the edit is the value from the current fill.

Set the editor in application code from the identity of the person who can edit the loan. The fixture uses a fixed person ID. A real service must still check who can change the note and whether to accept the change. A receipt reports the outcome for the values the person sent. If the person edits the form again while a save is pending, the receipt for the earlier values does not mark the new values Done. [Typed edits](../../catalog/README.md#typed-edits) gives the fields and rules of the record.

If the page changes a bound session, the form clears the person's unsaved input and choices. The kit discards a late receipt from the earlier session, as it does for the renewal in chapter 10.

## What you know now

The page binds what the form can change and names the editor. The person chooses an edit type for a changed value. The service gets the new value and the record of how and why it changed.

[Chapter 13](13-a-source-for-the-loan-table.md) uses a table whose loan rows come from the application.
