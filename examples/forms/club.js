// A library desk keeps the members of a reading club. Each member is one item of a repeated group
// (catalog/README.md, "Repeated groups"): a name, a birth date, a yearly fee and the question "Active member?".
// The desk can add a member, change a field of a member and remove a member. The request has the edits.
import { define } from '../../src/components/index.js';
import { createKit, fill, onAction } from '../../src/kit.js';

define();

const { mount } = createKit({ actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } });
const fee = { kind: 'money', currency: 'EUR', decimals: 2, minimum: '0.00', maximum: '500.00' };
const members = {
  item_label: 'Member', minimum: 1, maximum: 6,
  fields: { name: 'Name', birth_date: 'Birth date', fee: 'Yearly fee', active: 'Active member?' },
  quantities: { fee }, unknown: { active: 'I do not know' },
  // The IDs of the saved members. The form refuses a fill with a different ID.
  items: ['m-ana', 'm-bo'],
};
const action = { tool: 'club.save', label: 'Save', title: 'Reading club C-7', arguments: { club_id: 'C-7' },
  editable: { members: 'Club members' }, groups: { members }, typed: ['members'], editor: { type: 'human', id: 'person-desk' } };

const template = [
  fill('field', { name: 'name', label: members.fields.name }),
  fill('date-field', { name: 'birth_date', label: members.fields.birth_date }),
  fill('quantity-field', { name: 'fee', label: members.fields.fee, ...fee }),
  fill('yes-no-field', { name: 'active', label: members.fields.active, unknown: true }),
];
const item = (id, name, birth, amount, active) => fill('group-item', { id, fields: [
  fill('field', { ...template[0].data, value: name }),
  fill('date-field', { ...template[1].data, value: birth }),
  fill('quantity-field', { ...template[2].data, value: amount }),
  fill('yes-no-field', { ...template[3].data, value: active }),
] });

const form = mount('editable-form', { title: action.title, submit_label: action.label, fields: [
  fill('field-group', { name: 'members', label: action.editable.members, item_label: members.item_label, minimum: members.minimum,
    maximum: members.maximum, fields: template, typed: true, hint: 'A club has 1 to 6 members.', items: [
      item('m-ana', 'Ana', '2001-03-14', '40.00', true),
      item('m-bo', 'Bo', '1998-11-02', '40.00', false),
    ] }),
] }, { action });

const request = document.createElement('section');
request.setAttribute('aria-label', 'Last request');
request.hidden = true;
const log = document.createElement('pre');
request.append(log);
form.addEventListener('mu-action', (event) => {
  log.textContent = JSON.stringify({ arguments: event.detail.arguments, edits: event.detail.edits ?? [] }, null, 2);
  request.hidden = false;
});
onAction(form, async () => ({ ok: true, message: 'The service saved the members.' }));
document.getElementById('main').append(form, request);
