// The Foundations and Actions pages. Run with the helpers used by the guide browser checks.
import { readFileSync } from 'node:fs';
import { waitFor } from './wait.js';

const example = new URL('../../examples/book/', import.meta.url);
const fixture = (name) => readFileSync(new URL(name, example), 'utf8').trimEnd();

function readDesk() {
  const answer = document.getElementById('answer');
  const card = answer?.querySelector('mu-card');
  if (!card?.dataset.state) return null;
  const root = card.shadowRoot;
  return {
    question: answer.firstElementChild.textContent,
    state: card.dataset.state,
    title: root.querySelector('[part="title"]')?.textContent,
    author: root.querySelector('[part="authorship"]')?.textContent,
    text: root.textContent,
    speaker: document.getElementById('speaker')?.textContent,
    intro: document.getElementById('message-text')?.textContent,
  };
}

function tryUntrustedInput(output) {
  const card = document.querySelector('#answer > mu-card');
  const original = card.fill;
  card.fill = { ...original, data: { ...original.data, summary: output } };
  const literal = card.shadowRoot.textContent.includes(output) && !card.shadowRoot.querySelector('a');

  card.fill = { ...original, data: { ...original.data, title: 6 } };
  const root = card.shadowRoot;
  const status = root.querySelector('[role="status"]')?.textContent;
  const detail = root.querySelector('details > div')?.textContent;
  const refused = card.dataset.state === 'refused';
  card.fill = original;
  return { literal, refused, status, detail, restored: card.dataset.state === 'default' };
}

async function tryOtherActor() {
  const { showMessage } = await import('/examples/book/04-loan-desk.js');
  const article = document.getElementById('message');
  const card = document.getElementById('loan-card');
  const envelope = {
    envelope: 1, agui: '1.0', messageId: 'loan-answer-1', state: 'final',
    parts: [{ type: 'text', text: 'Here is the return date for this loan.' }, { type: 'component', format: 2, fill: card.fill }],
  };
  const actor = card.actor;
  showMessage({ ...envelope, actor: { type: 'human', id: 'reader' } });
  const result = { hidden: article.hidden, status: document.getElementById('message-status').textContent };
  showMessage({ ...envelope, actor });
  return result;
}

async function tryRenewal(number, badFills) {
  const renew = document.querySelector('#renewal > mu-action-button');
  if (!renew) return null;
  const part = (name) => renew.shadowRoot.querySelector(`[part="${name}"]`);
  const status = () => part('status').textContent;
  const button = () => part('button');
  const requests = [];
  renew.addEventListener('mu-action', (event) => requests.push(event.detail));
  const original = renew.fill;
  const details = badFills.map((value) => {
    renew.fill = value;
    return { refused: renew.dataset.state === 'refused' && !button(), detail: renew.shadowRoot.querySelector('details > div')?.textContent };
  });
  if (details.length) renew.fill = original;

  let confirm;
  if (number === '11') {
    button().click();
    const group = part('confirm');
    const cancel = part('cancel');
    confirm = { message: group?.getAttribute('aria-label'), focusesCancel: renew.shadowRoot.activeElement === cancel };
    cancel?.click();
    confirm.canceled = requests.length === 0 && !part('confirm');
    button().click();
    part('confirm')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    confirm.escaped = requests.length === 0 && !part('confirm');
    button().click();
    confirm.unsent = requests.length === 0;
    part('accept')?.click();
  } else {
    button()?.click();
  }
  const pending = status();
  await Promise.resolve();
  const afterFirst = status();
  if (number !== '09') {
    part('retry')?.click();
    await Promise.resolve();
  }
  const events = [...document.querySelectorAll('#renewal-events li')].map((item) => item.textContent);
  return { details, confirm, pending, afterFirst, events, requests, done: status(), reference: part('reference')?.textContent };
}

async function tryNote() {
  const form = document.querySelector('#note-editor > mu-editable-form');
  if (!form) return null;
  const field = form.shadowRoot.querySelector('mu-field');
  const input = field.shadowRoot.querySelector('[part="input"]');
  const group = field.shadowRoot.querySelector('[part="edit-type"]');
  const submit = () => form.shadowRoot.querySelector('form').requestSubmit();
  const status = () => form.shadowRoot.querySelector('[part="status"]').textContent;
  const requests = [];
  form.addEventListener('mu-action', (event) => requests.push(event.detail));
  const startsHidden = group.hidden;
  input.value = 'Return to shelf C.';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  const opensOnChange = !group.hidden;
  submit();
  const refused = requests.length === 0 && field.shadowRoot.querySelector('[part="reason"]').textContent === 'Choose an edit type.';
  [...group.querySelectorAll('input')].find((radio) => radio.value === 'correction')?.click();
  submit();
  const pending = status();
  await Promise.resolve();
  return { startsHidden, opensOnChange, refused, requests, pending, done: status(), record: document.getElementById('edit-record').textContent };
}

export async function bookChecks(session, sessionId, base, { evaluate, open, sleep, pageRules }) {
  const steps = [];
  const evaluatePage = (expression) => evaluate(session, sessionId, expression);
  const read = () => evaluatePage(`(${readDesk})()`);
  for (const number of ['01', '02', '03', '04', '09', '10', '11', '12']) {
    const page = `examples/book/${number}-loan-desk.html`;
    const step = (name, ok, detail) => steps.push({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
    await open(session, sessionId, `${base}/${page}`);
    const desk = await waitFor(read, Boolean, { retries: 100, pause: () => sleep(50) });
    step('the page shows its question and a card', desk?.question === 'When must I return Tide tables?', desk);
    if (!desk) continue;

    if (number === '01') {
      step('the card shows the answer and author', desk.title === 'Tide tables' && desk.text.includes('Return this book by 6 May 2026.')
        && desk.author === 'Author: Loan helper (agent, loan-helper)', desk);
      const [, output] = fixture('01-unsafe-example.txt').split('\n\n');
      const [status, detail] = fixture('01-errors.txt').split('\n\n');
      const result = await evaluatePage(`(${tryUntrustedInput})(${JSON.stringify(output)})`);
      step('the false link stays text', result.literal, result);
      step('the card shows the exact refusal for a number and accepts the restored title',
        result.refused && result.restored && result.status === status && result.detail === detail, result);
    } else if (number === '02') {
      step('the card shows the declared return date', desk.title === 'Tide tables' && desk.text.includes('Due: 2026-05-06'), desk);
    } else if (number === '03') {
      const readCorrection = `document.getElementById('correction').textContent`;
      const hint = await evaluatePage(readCorrection);
      const codes = await evaluatePage(`document.getElementById('codes').textContent`);
      step('the card refuses the first fill and the page shows its codes and correction',
        desk.state === 'refused' && codes === 'missing-required, invalid-format' && hint === fixture('03-correction.txt'), { desk, codes, hint });
      await evaluatePage(`document.getElementById('repair').click()`);
      const corrected = await read();
      step('the corrected fill shows the date and clears the correction', corrected?.state === 'default'
        && corrected.text.includes('Due: 2026-05-06') && await evaluatePage(readCorrection) === '', corrected);
    } else if (number === '04') {
      step('the message shows the actor and both parts', desk.speaker === 'Agent: Loan helper'
        && desk.intro === 'Here is the return date for this loan.' && desk.text.includes('Due: 2026-05-06'), desk);
      const result = await evaluatePage(`(${tryOtherActor})()`);
      step('a different actor refuses the whole message', result.hidden && result.status === 'Refused message. Actor check failed.', result);
    } else if (number === '12') {
      const result = await evaluatePage(`(${tryNote})()`);
      const [request] = result?.requests ?? [];
      const [edit] = request?.edits ?? [];
      step('the form waits for an edit type and sends the old value, new value and editor', result?.startsHidden
        && result.opensOnChange && result.refused && result.requests.length === 1 && edit?.type === 'correction'
        && edit.field === 'note' && edit.old_value === 'Return to shelf B.' && edit.new_value === 'Return to shelf C.'
        && edit.actor.id === 'desk-reader' && JSON.parse(result.record)[0].time === edit.time, result);
      step('the form shows Done after the receipt', result?.pending === 'Pending' && result.done === 'Done: The loan note was saved.', result);
    } else {
      const badFills = number === '09' ? Object.values(JSON.parse(fixture('09-refusals.json'))) : [];
      const result = await evaluatePage(`(${tryRenewal})(${JSON.stringify(number)}, ${JSON.stringify(badFills)})`);
      step('the action sends its bound tool and shows Done after the receipt', result?.requests[0]?.tool === 'loan.renew'
        && result.requests[0].arguments.loan_id === 'L-1' && result.pending === 'Pending'
        && result.done === 'Done: Return Tide tables by 2026-05-20.' && result.reference === 'Reference: R-1', result);
      if (number === '09') {
        const expected = fixture('09-refusals.txt').split('\n\n');
        step('the exact refusal details explain the tool and label errors', result?.details.length === expected.length
          && result.details.every(({ refused, detail }, index) => refused && detail === expected[index]), result?.details);
      } else {
        const [first, retry] = result?.requests ?? [];
        step('a lost reply stays pending and the same key finds one renewal', result?.afterFirst === 'Pending: No receipt came back.'
          && result.requests.length === 2 && retry.id !== first.id && retry.key === first.key
          && result.events.filter((line) => line.startsWith('The service changed the return date')).length === 1
          && result.events.at(-1) === 'The service found the same key and returned receipt R-1.', result);
        if (number === '11') {
          const confirm = result?.confirm;
          step('the confirm step sends nothing until the person accepts', confirm?.message === 'Renew Tide tables for 14 more days?'
            && confirm.focusesCancel && confirm.canceled && confirm.escaped && confirm.unsent, confirm);
        }
      }
    }
    steps.push(...await pageRules(session, sessionId, page));
  }
  return steps;
}
