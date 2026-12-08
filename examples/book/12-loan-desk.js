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
