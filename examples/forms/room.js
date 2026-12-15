// A library desk books a room for a reading club. The form asks for a deposit, the share that the club pays, the
// weight of the club boxes and the question "Does the club have insurance?". The answers are typed values
// (catalog/README.md, "Typed values"). The query ?locale=de-DE shows the same form with the locale de-DE.
import { setLocale } from '../../src/locale.js';
import { define } from '../../src/components/index.js';
import { createKit, fill, onAction } from '../../src/kit.js';

const locale = new URLSearchParams(location.search).get('locale');
if (locale === 'de-DE') setLocale('de-DE');
define();

const { mount } = createKit({ actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } });
const editable = { deposit: 'Deposit', club_share: 'Share that the club pays', boxes: 'Weight of the boxes', insured: 'Does the club have insurance?' };
const quantities = {
  deposit: { kind: 'money', currency: 'EUR', decimals: 2, minimum: '0.00', maximum: '5000.00' },
  club_share: { kind: 'percent', decimals: 1, minimum: '0.0', maximum: '100.0' },
  boxes: { kind: 'unit', unit: 'kg', decimals: 3 },
};
const unknown = { insured: 'I do not know', boxes: 'I do not know' };
const binding = (title) => ({ tool: 'library.book_room', label: 'Book', title, arguments: { room_id: 'R-2' }, editable,
  quantities, unknown, typed: ['deposit', 'insured'], editor: { type: 'human', id: 'person-desk' } });

const fields = () => [
  fill('quantity-field', { name: 'deposit', label: editable.deposit, ...quantities.deposit, value: '120.00', required: true, typed: true,
    hint: 'The deposit in euro, with 2 decimals.' }),
  fill('quantity-field', { name: 'club_share', label: editable.club_share, ...quantities.club_share }),
  fill('quantity-field', { name: 'boxes', label: editable.boxes, ...quantities.boxes, unknown: true }),
  fill('yes-no-field', { name: 'insured', label: editable.insured, value: false, unknown: true, required: true, typed: true }),
];
const formAction = binding('Book a room');
const form = mount('editable-form', { title: formAction.title, submit_label: formAction.label, fields: fields() }, { action: formAction });

const cardAction = binding('Room booking R-2');
const card = mount('form-card', { title: cardAction.title, submit_label: cardAction.label, sections: [
  fill('form-section', { title: 'Booking', lines: fields().map((field, index) => fill('form-line', { line: String(index + 1), field })) }),
] }, { action: cardAction });

const request = document.createElement('section');
request.setAttribute('aria-label', 'Last request');
request.hidden = true;
const log = document.createElement('pre');
request.append(log);
for (const element of [form, card]) {
  element.addEventListener('mu-action', (event) => {
    log.textContent = JSON.stringify({ arguments: event.detail.arguments, edits: event.detail.edits ?? [] }, null, 2);
    request.hidden = false;
  });
  onAction(element, async () => ({ ok: true, message: 'The service booked the room.' }));
}
document.getElementById('main').append(form, card, request);
