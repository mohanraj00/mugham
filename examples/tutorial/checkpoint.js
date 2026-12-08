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

function conversation() {
  return part(document.getElementById('loan-thread')?.shadowRoot, 'list');
}

function checkSource(results) {
  const reply = conversation()?.children[1];
  const card = reply?.querySelector('mu-card')?.shadowRoot;
  add(results, shows(part(card, 'citation'), 'Source: Loan register, record L-1'),
    'The card shows the source.', 'Put the citation in the card slots.');
  add(results, shows(part(reply, 'producer'), 'Producer: Desk fixture'),
    'The reply names its producer.', 'Give the reply event a producer with the label Desk fixture.');
  const open = part(card, 'open');
  const note = document.getElementById('loan-source');
  const original = note?.textContent;
  let opened = false;
  if (visible(open) && note) {
    // Keep the test on this page even if the application forgets to handle the event.
    const stay = (event) => event.preventDefault();
    window.addEventListener('mu-open', stay);
    try {
      note.textContent = '';
      open.click();
      opened = shows(note, 'Record L-1: Tide tables is due on 6 May 2026.');
    } finally {
      window.removeEventListener('mu-open', stay);
      note.textContent = original;
    }
  }
  add(results, opened, 'Open source shows the local record.', 'Handle mu-open on the thread and put the record in loan-source.');
}

async function waitFor(read) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (read()) return true;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return false;
}

// Keep the observed pending state with this button so a second check can report the same run.
const sawPending = new WeakSet();

async function checkReceipt(results, notice, { area, finish, pending, done, waiting, startText, endText }) {
  const action = document.querySelector(`#${area} mu-action-button`);
  const status = part(action?.shadowRoot, 'status');
  const send = part(action?.shadowRoot, 'button');
  const release = document.getElementById(finish);
  if (visible(send) && visible(release) && action.dataset.state === 'default'
    && (!startText || shows(document.getElementById('connection'), startText))) {
    send.click();
    const isPending = () => shows(status, pending) && (!waiting || waiting('1 pending.'));
    if (await waitFor(() => isPending() || action.dataset.state === 'done')) {
      // Give an early receipt a turn to render before we press the delivery control.
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (isPending()) sawPending.add(action);
    }
    release.click();
    await waitFor(() => ['done', 'error'].includes(action.dataset.state));
    notice.textContent = endText;
  }
  add(results, action && sawPending.has(action), 'The renewal waited in Pending before it got a receipt.',
    'Reload the page and check that the renewal can wait for its receipt.');
  add(results, shows(status, done) && (!waiting || waiting('No pending actions.')),
    'The receipt shows Done.', 'Give the request its success receipt and check the renewal again.');
}

function checkRenewal(results, notice) {
  return checkReceipt(results, notice, {
    area: 'renewal', finish: 'deliver-receipt', pending: 'Pending',
    done: 'Done: Return Tide tables by 2026-05-20.',
    endText: 'The checkpoint selected Renew and Deliver receipt. Reload the page to start again.',
  });
}

function tableColumn(root, label) {
  const headers = [...root?.querySelectorAll('thead th') ?? []];
  const index = headers.findIndex((header) => header.innerText.trim() === label);
  const cells = () => index < 0 ? [] : [...root.querySelectorAll(`tbody tr td:nth-child(${index + 1})`)]
    .map((cell) => cell.innerText);
  return { control: headers[index]?.querySelector('button'), cells };
}

function checkRegister(results) {
  const root = document.querySelector('#register mu-table')?.shadowRoot;
  const { control: due, cells } = tableColumn(root, 'Due');
  const next = part(root, 'page-next');
  const previous = part(root, 'page-previous');
  const dates = () => cells().join(' ');
  const initial = visible(due) && dates() === '2026-05-02 2026-05-06'
    && due.parentElement.getAttribute('aria-sort') === 'ascending';
  add(results, initial, 'The table shows the first two due dates in order.',
    'Reload the page and start the register on page 1 in Due order.');
  let sorted = false;
  let paged = false;
  if (initial) {
    due.click();
    sorted = dates() === '2026-05-12 2026-05-06';
    due.click();
    if (visible(next) && visible(previous)) {
      next.click();
      paged = dates() === '2026-05-12';
      previous.click();
    }
  }
  add(results, sorted && dates() === '2026-05-02 2026-05-06', 'The Due control reverses the sort.',
    'Use the due column for the starting sort of the bound table.');
  add(results, paged && dates() === '2026-05-02 2026-05-06', 'Next page shows the last loan.',
    'Set the table view to two rows per page and start on page 1.');
}

function checkFollowUp(results) {
  const table = document.querySelector('#register mu-table')?.shadowRoot;
  const rows = tableColumn(table, 'Title').cells();
  const last = conversation()?.querySelector('.follow-up:last-child');
  const value = last?.querySelector('[aria-label="Value from the row: title"]');
  const title = value?.innerText;
  add(results, visible(part(table, 'follow-up')), 'The table shows a row control.',
    'Give the table the follow-up ID and the label from its binding.');
  add(results, shows(last?.querySelector('.type'), 'Person') && visible(value) && Boolean(title)
    && last.querySelector('.text')?.innerText === `Explain the loan for ${title}.` && rows.includes(title),
  'The thread shows the question with the title marked as a row value.',
  'Select Ask on a row of this page of the register and check again.');
}

function checkArrangement(results) {
  const target = document.getElementById('suggestion-cards');
  const button = document.getElementById('show-suggestions');
  const status = document.getElementById('suggestion-result');
  const titles = () => [...target.querySelectorAll('mu-card')].map((card) => part(card.shadowRoot, 'title')?.innerText).join(', ');
  let one = false;
  let two = false;
  if (target && visible(button)) {
    const expanded = button.getAttribute('aria-pressed') === 'true';
    const original = status?.textContent;
    one = !expanded && titles() === 'Return dates';
    two = expanded && titles() === 'Return dates, Renewal';
    button.click();
    if (expanded) one = titles() === 'Return dates';
    else two = titles() === 'Return dates, Renewal';
    if ((button.getAttribute('aria-pressed') === 'true') !== expanded) button.click();
    if (status) status.textContent = original;
  }
  add(results, one, 'The region shows one card in its short view.', 'Arrange the first hint when the page loads.');
  add(results, two, 'The region shows both cards in fill order.', 'Use the Show suggestions button to arrange both permitted cards.');
}

function luminance(color) {
  const channels = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1);
  if (!channels) return NaN;
  return channels.map((channel) => Number(channel) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}

function checkTheme(results, notice) {
  const page = getComputedStyle(document.body);
  const group = document.getElementById('suggestion-cards');
  const card = part(group?.querySelector('mu-card')?.shadowRoot, 'card');
  const style = card && getComputedStyle(card);
  const title = card?.querySelector('[part="title"]');
  const highEnough = (front, back) => {
    const [a, b] = [luminance(front), luminance(back)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5;
  };
  const safe = style && title && highEnough(page.color, page.backgroundColor)
    && highEnough(getComputedStyle(title).color, style.backgroundColor);
  add(results, page.backgroundColor === 'rgb(241, 245, 250)', 'The page uses its new background.',
    'Set the page color in the light mode rule in the head.');
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  add(results, group && style && getComputedStyle(group).rowGap === style.rowGap && parseFloat(style.rowGap) === 0.625 * rem,
    'The card and region share the spacing token.', 'Use space-2 for the region gap and set it to 0.625rem in suggestions.');
  add(results, safe, 'Page text and card title have at least 4.5 to 1 contrast.',
    'Restore the light surface color so the card title has enough contrast.');
  if (!safe && style) {
    const mark = document.createElement('mu-status');
    const actor = { type: 'system', id: 'desk-checkpoint' };
    mark.actor = actor;
    mark.fill = { component: 'status', version: '1.0.0',
      data: { state: 'failed', text: 'The surface needs more contrast.' }, slots: { authorship: actor } };
    notice.append(mark);
  }
}

function checkQueue(results, notice) {
  const list = document.getElementById('pending-renewals')?.shadowRoot;
  return checkReceipt(results, notice, {
    area: 'offline', finish: 'connect-fixture', pending: 'Pending: Waiting for a connection.',
    startText: 'Offline fixture', done: 'Done: Return River maps by 2026-05-26.',
    waiting: (text) => shows(part(list, 'summary'), text),
    endText: 'The checkpoint queued River maps and connected the fixture. Reload the page to start offline again.',
  });
}

const checks = {
  1: checkCardStep, 2: checkThreadStep, 3: checkSource, 4: checkRenewal, 5: checkRegister,
  6: checkFollowUp, 7: checkArrangement, 8: checkTheme, 9: checkQueue,
};
const button = document.querySelector('button[data-checkpoint]');
const output = document.getElementById('checkpoint-result');
let running = false;
let previousNote = '';

function showResults(results, notice) {
  const list = document.createElement('ul');
  for (const text of results) {
    const item = document.createElement('li');
    item.textContent = text;
    list.append(item);
  }
  output.replaceChildren(list, notice);
}

button?.addEventListener('click', () => {
  if (running) return;
  const results = [];
  const notice = document.createElement('div');
  const check = checks[Number(button.dataset.checkpoint)];
  const work = check?.(results, notice);
  if (work) {
    running = true;
    output.textContent = 'Checking the renewal.';
    work.finally(() => {
      running = false;
      // Keep the note of the first run when the reader asks to see its result again.
      if (notice.textContent) previousNote = notice.textContent;
      else notice.textContent = previousNote;
      showResults(results, notice);
    });
    return;
  }
  if (!check) results.push('Fail. Set data-checkpoint on the button to the number of the current step.');
  showResults(results, notice);
});
