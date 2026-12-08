function visible(node) {
  return Boolean(node?.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    && node.getClientRects().length);
}

function part(root, name) {
  return root?.querySelector(`[part="${name}"]`);
}

function shows(node, text) {
  return visible(node) && node.innerText.trim() === text;
}

function add(results, ok, pass, fix) {
  results.push(`${ok ? 'Pass' : 'Fail'}. ${ok ? pass : fix}`);
}

function checkCard(results, card, fixLocation) {
  const root = card?.shadowRoot;
  const title = part(root, 'title');
  const toggle = part(root, 'toggle');
  const date = part(root, 'body')?.querySelector('p.muted');
  add(results, visible(title) && title.innerText.trim(), 'The card shows a title.', fixLocation);

  const canToggle = visible(toggle) && !toggle.disabled;
  const wasOpen = toggle?.getAttribute('aria-expanded') === 'true';
  let due;
  let changes = false;
  try {
    if (canToggle && !wasOpen) toggle.click();
    due = shows(date, 'Due: 2026-05-06');
    if (canToggle) {
      toggle.click();
      const closed = toggle.getAttribute('aria-expanded') === 'false' && !visible(date);
      toggle.click();
      changes = closed && toggle.getAttribute('aria-expanded') === 'true' && visible(date);
    }
  } finally {
    if (canToggle && (toggle.getAttribute('aria-expanded') === 'true') !== wasOpen) toggle.click();
  }
  add(results, due, 'The card shows the return date.', 'Set date to 2026-05-06 and date_label to Due in the card data.');
  add(results, changes, 'The card control hides and shows the return date.', 'Set collapsible to true in the card data.');
}

function checkCardStep(results) {
  const question = document.getElementById('loan-heading');
  const card = question?.parentElement?.querySelector('mu-card');
  add(results, visible(question) && question.innerText.trim().endsWith('?')
    && (!card || question.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING),
  'The page shows the question.', 'Keep the question above the card.');
  checkCard(results, card, 'Put a mu-card below the question and give its fill a text title.');
}

function checkThreadStep(results) {
  const thread = document.querySelector('main mu-thread');
  const [question, reply] = part(thread?.shadowRoot, 'list')?.children ?? [];
  const text = question?.querySelector('.text');
  add(results, question?.dataset.state === 'final' && shows(question.querySelector('.name'), 'Loan reader')
    && shows(question.querySelector('.type'), 'Person') && visible(text) && text.innerText.trim().endsWith('?'),
  'The person asks a question first.', 'Give the thread the three question events with the Loan reader actor first.');
  add(results, reply?.dataset.state === 'final' && shows(reply.querySelector('.name'), 'Loan helper')
    && shows(reply.querySelector('.type'), 'Agent'),
  'The agent replies next.', 'Give the reply event the Loan helper actor and put it after the question events.');
  checkCard(results, reply?.querySelector('mu-card'), 'Give the reply event the card fill from step 1.');
}

const checks = { 1: checkCardStep, 2: checkThreadStep };
const button = document.querySelector('button[data-checkpoint]');
const output = document.getElementById('checkpoint-result');
button?.addEventListener('click', () => {
  const results = [];
  const check = checks[Number(button.dataset.checkpoint)];
  if (check) check(results);
  else results.push('Fail. Set data-checkpoint on the button to the number of the current step.');
  const list = document.createElement('ul');
  for (const text of results) {
    const item = document.createElement('li');
    item.textContent = text;
    list.append(item);
  }
  output.replaceChildren(list);
});
