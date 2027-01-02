#!/usr/bin/env node
// The accessibility and rendering check of the kit in headless Chrome, through the Chrome DevTools Protocol.
// It uses only Node.js and Chrome. See docs/decisions/0001-build-tools.md, Option A.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { guideChecks } from '../tests/browser/guides.mjs';
import { exampleIndexChecks } from '../tests/browser/examples-index.mjs';
import { imageKeyboardChecks } from '../tests/browser/image.js';
import { cardKeyboardChecks } from '../tests/browser/card.js';
import { stateChecks } from '../tests/browser/states.js';
import { readMoreKeyboardChecks } from '../tests/browser/read-more.js';
import { richTextKeyboardChecks } from '../tests/browser/rich-text.js';
import { budgetExampleChecks, dataGridKeyboardChecks } from '../tests/browser/data-grid.js';
import { reviewQueueChecks } from '../tests/browser/review-queue.js';
import { snapshotChecks } from '../tests/browser/snapshots.js';
import { UPLOAD_FILES, uploadExampleChecks, uploadKeyboardChecks } from '../tests/browser/upload.js';
import { plannedErrors, queueExampleChecks } from '../tests/browser/queue.js';
import { updateChecks } from '../tests/browser/update.js';
import { DIALOG_PAGE, dialogExampleChecks } from '../tests/browser/dialog.js';
import { POPOVER_PAGE, popoverExampleChecks } from '../tests/browser/popovers.js';
import { SETTINGS_PAGE, settingsExampleChecks } from '../tests/browser/settings.js';
import { LIBRARY_PAGE, libraryExampleChecks } from '../tests/browser/library.js';
import { RESEARCH_PAGE, researchExampleChecks } from '../tests/browser/research.js';
import { RICH_TEXT_FIELD_PAGE, richTextFieldChecks } from '../tests/browser/rich-text-field.js';
import { compactControlChecks } from '../tests/browser/compact-controls.js';
import { NEWSLETTER_PAGE, newsletterExampleChecks } from '../tests/browser/newsletter.js';
import { RANGE_PAGE, rangeExampleChecks } from '../tests/browser/range-field.js';
import { CARD_PAGE, compactFieldChecks } from '../tests/browser/compact-fields.js';
import { QUESTIONS_PAGE, questionChecks } from '../tests/browser/questions.js';
import { ROOM_PAGE, typedFieldChecks } from '../tests/browser/typed-fields.js';
import { CLUB_PAGE, fieldGroupChecks } from '../tests/browser/field-group.js';
import { MULTI_CHOICE_PAGE, multiChoiceExampleChecks } from '../tests/browser/multi-choice-field.js';
import { BOOKING_PAGE, bookingExampleChecks } from '../tests/browser/date-time-fields.js';
import { COLOR_PAGE, CONTACT_PAGE, colorExampleChecks, contactExampleChecks } from '../tests/browser/registered-fields.js';
import { SELECT_PAGE, selectExampleChecks } from '../tests/browser/select-field.js';
import { runStepsExampleChecks } from '../tests/browser/run-steps.js';
import { producersExampleChecks } from '../tests/browser/producers.js';
import { arrangeExampleChecks } from '../tests/browser/arrange.js';
import { serviceStatusChecks } from '../tests/browser/service-status.js';
import { comparisonChecks } from '../tests/browser/comparison.js';
import { stepListChecks } from '../tests/browser/step-list.js';
import { freshnessChecks } from '../tests/browser/freshness.js';
import { pageWidthChecks } from '../tests/browser/page-width.js';
import { groupedSourceChecks } from '../tests/browser/grouped-source.js';
import { tableWidthChecks } from '../tests/browser/table-width.js';
import { tableRowsChecks } from '../tests/browser/table-rows.js';
import { waitFor } from '../tests/browser/wait.js';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
// The upload checks give synthetic files to a file input. The files are in a temporary folder, not in the checkout.
let uploadFolder = null;
function uploadFile(name) {
  if (!uploadFolder) {
    uploadFolder = mkdtempSync(join(tmpdir(), 'mugham-upload-'));
    for (const [file, text] of Object.entries(UPLOAD_FILES)) writeFileSync(join(uploadFolder, file), text);
  }
  return join(uploadFolder, name);
}
const SERVED = ['src', 'catalog', 'examples', join('tests', 'browser'), 'conformance'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
const MODES = {
  light: [{ name: 'prefers-color-scheme', value: 'light' }],
  dark: [{ name: 'prefers-color-scheme', value: 'dark' }],
  'forced-colors': [{ name: 'forced-colors', value: 'active' }],
  // Give the color scheme too, so that the result does not change with the dark mode of the host.
  'reduced-motion': [{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: 'light' }],
};
// Each check page, and the roles and names that its accessibility tree must have in light mode.
const PAGES = {
  'tests/browser/action-cases.html': [['button', 'Keyboard target']],
  'tests/browser/disclosure.html': [['region', 'Suggest books for the next visit'], ['list', 'Route'], ['list', 'Data that goes'],
    ['button', 'Agree: Suggest books for the next visit'], ['button', 'Decline: Suggest books for the next visit']],
  'tests/browser/read-more.html': [['button', 'Keyboard target'], ['button', 'Read more'],
    ['StaticText', 'Synthetic notes describe the east path and the small gate. '.repeat(16)
      + 'Last searchable sentence. Search target rich-text.']],
  'tests/browser/card.html': [['button', 'Keyboard target'], ['article', 'Keyboard card'], ['button', 'Collapse Keyboard card'],
    ['button', 'Expand all'], ['button', 'Collapse all'], ['button', 'Open source: Synthetic fee schedule']],
  'tests/browser/chart.html': [['button', 'Keyboard target'], ['group', 'Weekly tickets'], ['image', 'Received, Week 1: 12 tickets'], ['table', 'Weekly tickets'], ['columnheader', 'Received'], ['cell', '12 tickets']],
  'tests/browser/source.html': [['button', 'Keyboard target'], ['table', 'Loans'], ['columnheader', 'Title'], ['button', 'Next page'], ['grid', 'Loans'], ['rowheader', 'L-01'], ['table', 'Fees'], ['button', 'Source of Fee, F-01']],
  'tests/browser/table.html': [['button', 'Keyboard target'], ['group', 'Sample rows'], ['table', 'Sample rows'], ['columnheader', 'Name'], ['columnheader', 'Status'], ['cell', 'Ready']],
  'tests/browser/status.html': [['button', 'Keyboard target'], ['group', 'Synthetic check A.'], ['group', 'Synthetic check B.'], ['group', 'Synthetic check C.'], ['group', 'Synthetic check D.']],
  'tests/browser/image.html': [['button', 'Keyboard target'], ['group', 'Image'], ['button', 'Open image at full size: Two rooms with a door.']],
  'tests/browser/rich-text.html': [['button', 'Keyboard target'], ['heading', 'Tray care'], ['heading', 'Details'], ['button', 'Synthetic rules'],
    ['list', ''], ['listitem', ''], ['blockquote', ''], ['code', '']],
  'tests/browser/data-grid.html': [['button', 'Keyboard target'], ['group', 'Synthetic budget'], ['grid', 'Synthetic budget'], ['columnheader', 'January'],
    ['rowheader', 'Rent'], ['gridcell', 'Paid by transfer'], ['gridcell', 'Late Changed']],
  'tests/browser/upload.html': [['button', 'Keyboard target'], ['group', 'Attach a note'], ['group', 'Attach receipts'], ['button', 'Choose files'],
    ['list', 'Files'], ['button', 'Remove pending.pdf'], ['button', 'Upload']],
  'tests/browser/observation.html': [['button', 'Keyboard target']],
  'tests/browser/primitives.html': [['button', 'Keyboard target'], ['textbox', 'Shelf code'], ['checkbox', 'Keyboard checkbox']],
  'tests/browser/components.html': [['button', 'Keyboard target'], ['article', 'Field guide to moss'], ['list', 'Loans'],
    ['form', 'Loan details'], ['textbox', 'Branch'], ['group', 'Citation'], ['button', 'Open source: Keyboard source'],
    ['group', 'Source excerpt'], ['button', 'Open source: Keyboard excerpt source'], ['group', 'Keyboard diff'],
    ['button', 'Icon keyboard target'], ['button', 'Text display'], ['button', 'Text and icon display'],
    ...['check', 'cross', 'edit', 'delete', 'send', 'retry'].map((name) => ['button', 'Test icon ' + name])],
  'tests/browser/thread.html': [['button', 'Keyboard target'], ['list', 'Thread'], ['article', 'Message from Robin, Person'],
    ['article', 'Message from Renewal agent, Agent'], ['article', 'Weather at sea'], ['article', 'Renewal rules'],
    ['StaticText', 'Author: Catalog agent (agent, a-catalog)'], ['StaticText', 'Author: agent, a-catalog']],
  'tests/browser/register.html': [['button', 'Keyboard target'], ['article', 'Plot 4'], ['article', 'Plot 7']],
  'tests/browser/locale.html': [['button', 'Keyboard target'], ['button', 'Erneut versuchen: Reserve'], ['button', 'Cancel Reserve'], ['article', 'Tray B2']],
  'tests/browser/formats.html': [['button', 'Keyboard target'], ['article', 'Tray A1'], ['table', 'Trays'], ['grid', 'Tray plan'], ['group', 'Fees']],
  'tests/browser/marked-locale.html': [['button', 'Keyboard target'], ['article', 'TRAY A1']],
  'tests/browser/states.html': [['button', 'Keyboard target'], ['button', 'Collapse Field guide to moss'], ['button', 'Expand Rivers and deltas'],
    ['button', 'Expand all'], ['button', 'Copy code'], ['button', 'Copy reference'], ['radio', 'South'], ['columnheader', 'Plot']],
};
// Each example page, its element counts, its roles and names, and a selector to wait for if it reads a fixture.
const EXAMPLES = {
  'examples/media/chart.html': [6, 0, [['group', 'Synthetic weekly tickets'], ['group', 'Synthetic weekly visits'], ['group', 'Synthetic weekly tasks'], ['button', 'Show data table']]],
  'examples/evidence/narration.html': [2, 0, [['article', 'Tray A1'], ['heading', 'Matching narration'], ['heading', 'Different narration']]],
  'examples/tables/table.html': [2, 0, [['table', 'Synthetic plots'], ['columnheader', 'Plot'], ['cell', 'Ready']]],
  'examples/cards/status.html': [5, 1, [['group', 'Synthetic check A.'], ['group', 'Synthetic check B.'], ['group', 'Synthetic check C.'], ['group', 'Synthetic check D.']]],
  'examples/media/image.html': [4, 1, [['group', 'Image'], ['article', 'Synthetic floor plan'], ['article', 'Message from agent-plan']]],
  [QUESTIONS_PAGE]: [7, 0, [['list', 'Thread'], ['article', 'Message from Desk helper, Agent'], ['radiogroup', 'Do you live in this city?'],
    ['button', 'Skip'], ['button', 'Show all questions'], ['textbox', 'Write a message'], ['button', 'Save all']]],
  'examples/thread/rich-text.html': [6, 1, [['list', 'Thread'], ['article', 'Message from Garden helper, Agent'], ['heading', 'Plant out tray B2'],
    ['button', 'synthetic planting guide'], ['article', 'Tray B2']]],
  'examples/tables/budget.html': [1, 0, [['group', 'Synthetic budget 2027'], ['grid', 'Synthetic budget 2027'], ['columnheader', 'January'], ['rowheader', 'Total'],
    ['gridcell', '1575']]],
  'examples/tables/review-queue.html': [1, 0, [['table', 'Open review tasks'], ['columnheader', 'Extracted value'], ['cell', 'R-101'], ['list', 'Tasks to review'], ['button', 'Review R-101']], '#queue-title'],
  'examples/tables/snapshots.html': [1, 0, [['table', 'Collections'], ['columnheader', 'Snapshots'], ['cell', 'Ingredients'], ['list', 'Collections to open'], ['button', 'Open Ingredients']], '#collections mu-table'],
  'examples/cards/primitives.html': [16, 1, [['button', 'Renew'], ['group', 'Loan details'], ['group', 'Reading list'], ['textbox', 'Shelf code']]],
  'examples/cards/loans.html': [9, 0, [['article', 'Field guide to moss'], ['button', 'Renew'], ['list', 'Current loans'], ['form', 'Change a loan']]],
  'examples/cards/approval-icons.html': [3, 0, [['article', 'Request 42'], ['button', 'Approve request 42'], ['button', 'Reject request 42']]],
  'examples/evidence/citation.html': [3, 1, [['group', 'Citation'], ['button', 'Open source: Synthetic weather notes, page 3'], ['article', 'Message from agent-weather']]],
  'examples/evidence/diff.html': [2, 0, [['group', 'Hall booking B-0042'], ['group', 'Weekly timetable'], ['article', 'Message from Bookings agent']]],
  'examples/cards/offline.html': [5, 0, [['status', 'Tool library'], ['list', 'Tools'], ['button', 'Go offline']]],
  'examples/evidence/excerpt.html': [2, 1, [['group', 'Source excerpt'], ['button', 'Open source: Synthetic harbor guide, section 2'], ['article', 'Message from agent-reader']]],
  'examples/evidence/provenance.html': [2, 1, [['article', 'Renewal rule for short loans'], ['button', 'Open source: Synthetic library rules, section 4']]],
  'examples/forms/inputs.html': [6, 0, [['form', 'Loan details'], ['textbox', 'Shelf code'], ['textbox', 'Note'], ['textbox', 'Copies'],
    ['textbox', 'Due date'], ['group', 'Branch'], ['radio', 'Harbor']]],
  'examples/forms/notices.html': [3, 0, [['heading', 'Library notices'], ['form', 'Member M-001'],
    ['switch', 'Send due date reminders'], ['switch', 'Send pickup notices']]],
  [DIALOG_PAGE]: [3, 0, [['button', 'Open dialog'], ['button', 'Open drawer']]],
  [POPOVER_PAGE]: [3, 0, [['button', 'Tray options'], ['button', 'About this tray'], ['button', 'Save note']]],
  [SETTINGS_PAGE]: [6, 0, [['tablist', 'Settings'], ['tab', 'General'], ['tabpanel', 'General']]],
  [LIBRARY_PAGE]: [19, 0, [['main', ''], ['navigation', 'Breadcrumbs'], ['navigation', 'Loan pages'],
    ['list', 'Member steps'], ['progressbar', 'Wizard progress'], ['textbox', 'Member name'], ['button', 'Next'],
    ['image', 'Sample Reader'], ['textbox', 'Loan title or shelf'], ['button', 'Search'], ['StaticText', 'On loan']], '#loan-list mu-badge'],
  [RESEARCH_PAGE]: [3, 0, [['main', ''], ['list', 'Research run'], ['list', 'Research plan'],
    ['button', 'Search the catalog'], ['button', 'Advance run'], ['StaticText', 'Pending'],
    ['StaticText', 'Research approvals'], ['StaticText', 'No items need a decision. Check again later.']], 'mu-approval-queue[data-state="empty"]'],
  [RICH_TEXT_FIELD_PAGE]: [2, 0, [['heading', 'Library note editor'], ['form', 'Reading room note'],
    ['toolbar', 'Text formats'], ['textbox', 'Note'], ['button', 'Save note']], 'mu-editable-form[data-state="default"]'],
  [NEWSLETTER_PAGE]: [1, 0, [['heading', 'Library newsletter'], ['group', 'Approval: Approved'],
    ['group', 'Approval: Pending approval'], ['group', 'Approval: Rejected']], 'mu-rich-text[data-state="default"]'],
  [RANGE_PAGE]: [3, 0, [['form', 'Loan limits'], ['slider', 'Loan period in days'], ['spinbutton', 'Loan period in days number'],
    ['group', 'Price range'], ['slider', 'Price range Minimum'], ['spinbutton', 'Price range Minimum number'],
    ['slider', 'Price range Maximum'], ['spinbutton', 'Price range Maximum number']]],
  [ROOM_PAGE]: [6, 0, [['form', 'Book a room'], ['textbox', 'Deposit EUR'], ['textbox', 'Share that the club pays %'],
    ['textbox', 'Weight of the boxes kg'], ['checkbox', 'I do not know'], ['group', 'Does the club have insurance?'],
    ['radio', 'Yes'], ['radio', 'No']], 'mu-editable-form[data-state="default"]'],
  [CARD_PAGE]: [12, 0, [['form', 'Your library card'], ['radiogroup', 'Do you live in this city?'], ['radio', 'Yes'], ['radio', 'No'],
    ['button', 'Remove the answer: Do you live in this city?'], ['form', 'Summer reading program'], ['radio', 'North branch']], 'mu-editable-form[data-state="default"]'],
  [CLUB_PAGE]: [10, 0, [['form', 'Reading club C-7'], ['group', 'Club members'], ['group', 'Member 1'], ['textbox', 'Name'],
    ['group', 'Active member?'], ['button', 'Remove Member 1'], ['button', 'Add Member']], 'mu-editable-form[data-state="default"]'],
  [MULTI_CHOICE_PAGE]: [3, 0, [['form', 'Garden bed'], ['group', 'Sun levels'], ['checkbox', 'Full sun'],
    ['combobox', 'Plants'], ['button', 'Remove Mist fern']]],
  [COLOR_PAGE]: [2, 0, [['form', 'Sample label'], ['combobox', 'Label color'], ['button', 'Save label']], 'mu-editable-form'],
  [CONTACT_PAGE]: [4, 0, [['article', 'Sample contact'], ['textbox', 'Contact name'], ['group', 'Contact method'],
    ['radio', 'Phone'], ['button', 'Save contact']], 'mu-app-contact-card'],
  [BOOKING_PAGE]: [4, 0, [['form', 'Room booking'], ['group', 'Booking dates'], ['button', 'Save booking']]],
  [SELECT_PAGE]: [2, 0, [['form', 'Pickup details'], ['combobox', 'Pickup branch']]],
  'examples/forms/membership.html': [2, 0, [['list', 'Thread'], ['article', 'Message from Forms agent, Agent'], ['form', 'Membership form'],
    ['group', 'Household'], ['button', 'Edit Children: 1'], ['button', 'Send changes']]],
  'examples/screens/arranged-answers.html': [0, 0, [['heading', 'Library desk'], ['group', 'Ask the desk'],
    ['button', 'Which loans are due this week?'], ['region', 'Answer']]],
  'examples/screens/composed-answer.html': [0, 0, [['heading', 'Loan desk'], ['group', 'Ask about the loan'],
    ['button', 'What do I owe?'], ['region', 'Answer'], ['region', 'Sources']]],
  'examples/thread/producers.html': [1, 0, [['list', 'Thread'], ['article', 'Message from Library helper, Agent'],
    ['group', 'Ask the library'], ['button', 'Network available']]],
  'examples/cards/register.html': [4, 1, [['article', 'Tray A1'], ['list', 'Thread'], ['article', 'Message from Garden helper, Agent'], ['article', 'Tray B2']]],
};
// Each example app, the kit elements of its first view, and the roles and names that its accessibility tree must have.
// tools/apps_server.py serves the apps. tests/browser/apps.mjs checks the main flow of each app.
const APPS = {
  'examples/apps/': [0, [['list', 'Example apps'], ['link', 'Support desk'], ['link', 'Change review'], ['link', 'Field inspection'], ['link', 'Cited answer']]],
  'examples/apps/support/': [9, [['group', 'Ticket queue'], ['article', 'T-2041 Charged twice for one ride'], ['button', 'Open T-2041'],
    ['heading', 'No ticket open']]],
  'examples/apps/changes/': [6, [['article', 'CR-311 Run route 12 every 15 minutes on Saturday'], ['button', 'Open CR-311'],
    ['heading', 'Decision log']]],
  'examples/apps/inspection/': [6, [['list', 'Thread'], ['article', 'Message from Field agent, Agent'], ['list', 'Checklist I-0417'],
    ['form', 'Findings for I-0417'], ['textbox', 'Outlet pressure in bar'], ['button', 'Save findings']]],
};
// The theme and the width of each app check. The phone width is 375 CSS pixels.
const APP_VIEWS = {
  light: [MODES.light, null], dark: [MODES.dark, null],
  'phone light': [MODES.light, 375], 'phone dark': [MODES.dark, 375],
};
const CHROME = process.env.CHROME || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const IMAGE_REDIRECT_PATH = '/check/image-redirect.svg';
const IMAGE_TARGET_PATH = '/examples/media/floor-plan.svg';

// A local server for the kit files only. It refuses each path outside the served folders.
export function serve(imageRedirect = null) {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    if (imageRedirect && request.method === 'GET' && path === IMAGE_REDIRECT_PATH) {
      response.writeHead(302, { location: imageRedirect, 'cache-control': 'no-store' }).end();
      return;
    }
    const file = resolve(ROOT, '.' + path);
    if (path === '/favicon.ico') {
      response.writeHead(204).end();
      return;
    }
    const allowed = SERVED.some((folder) => file.startsWith(join(ROOT, folder) + sep));
    if (request.method !== 'GET' || !allowed || !TYPES[extname(file)] || !existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': TYPES[extname(file)] + '; charset=utf-8', 'cache-control': 'no-store' });
    response.end(readFileSync(file));
  });
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', fail);
      done(server);
    });
  });
}

// The time limits of the check (issue 214). A lost DevTools answer or a hidden page must give a failure that names the
// page, not a run that never ends. The thread bench has its own limit of 30 s for one call, so the call limit is longer.
// In a normal local run, the longest time on one page is about 11 s.
export const CALL_LIMIT_MS = 45000;
export const PAGE_LIMIT_MS = 100000;
const seconds = (ms) => `${ms / 1000} s`;

export class Session {
  constructor(socket, { callLimit = CALL_LIMIT_MS, pageLimit = PAGE_LIMIT_MS } = {}) {
    this.socket = socket;
    this.callLimit = callLimit;
    this.pageLimit = pageLimit;
    this.next = 1;
    this.pending = new Map();
    this.listeners = [];
    // For each target session: the page that it shows, the start time of the page and the last step.
    this.pages = new Map();
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { done, fail } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) fail(new Error(message.error.message));
        else done(message.result);
      } else if (message.method) {
        for (const listener of this.listeners) listener(message);
      }
    });
    socket.addEventListener('close', () => {
      for (const [id, { fail, method, sessionId }] of this.pending) {
        this.pending.delete(id);
        fail(new Error(`${this.where(sessionId)}: the DevTools socket closed before the answer to ${method}`));
      }
    });
  }

  // Start the clock of a page. open() calls it for each navigation.
  startPage(sessionId, name) {
    this.pages.set(sessionId, { name, start: Date.now(), step: 'open' });
  }

  where(sessionId) {
    const page = this.pages.get(sessionId);
    if (page) return `page ${page.name}`;
    return sessionId ? 'the blank page' : 'the browser';
  }

  send(method, params = {}, sessionId) {
    const page = this.pages.get(sessionId);
    const left = page ? page.start + this.pageLimit - Date.now() : Infinity;
    const overdue = () => new Error(`${this.where(sessionId)}: the page passed its time limit of ${seconds(this.pageLimit)}; last step: ${page.step}`);
    if (left <= 0) return Promise.reject(overdue());
    if (page) page.step = method === 'Runtime.evaluate' ? `${method} ${String(params.expression).replace(/\s+/g, ' ').slice(0, 80)}` : method;
    const id = this.next++;
    const limit = Math.min(this.callLimit, left);
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        fail(limit < this.callLimit ? overdue() : new Error(`${this.where(sessionId)}: ${method} had no answer in ${seconds(limit)}`));
      }, limit);
      const settle = (next) => (value) => {
        clearTimeout(timer);
        next(value);
      };
      this.pending.set(id, { done: settle(done), fail: settle(fail), method, sessionId });
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  once(method, sessionId, timeout = 15000) {
    return new Promise((done, fail) => {
      const listener = (message) => {
        if (message.method === method && message.sessionId === sessionId) {
          clearTimeout(timer);
          this.listeners = this.listeners.filter((item) => item !== listener);
          done(message.params);
        }
      };
      const timer = setTimeout(() => {
        this.listeners = this.listeners.filter((item) => item !== listener);
        fail(new Error(`${this.where(sessionId)}: no ${method} event in ${seconds(timeout)}`));
      }, timeout);
      this.listeners.push(listener);
    });
  }
}

// The stall limit of a browser script (issue 205). The script calls beat() for each step, and beat() writes the step
// to stderr. If no step comes in the limit, stalled() gets a clear message, for example to fail the run and stop Chrome.
export const STALL_LIMIT_MS = 20 * 60 * 1000;
export function stallWatch(stalled, { limit = STALL_LIMIT_MS, write = (text) => process.stderr.write(text) } = {}) {
  let last = 'start';
  let timer = null;
  const arm = () => {
    clearTimeout(timer);
    // The timer keeps the process alive. Thus a script that waits for nothing still gets the stall message.
    // Call stop() at the end of the script.
    timer = setTimeout(() => stalled(`no output in ${seconds(limit)}; last step: ${last}`), limit);
  };
  arm();
  return {
    beat(step) {
      last = step;
      write(`${new Date().toISOString()} ${step}\n`);
      arm();
    },
    stop() { clearTimeout(timer); },
  };
}

// Bring the page to the front if it is hidden. A hidden page gets no animation frames, so a check that waits for a
// frame or a transition never ends.
export async function ensureVisible(session, sessionId) {
  if (await evaluate(session, sessionId, 'document.visibilityState') === 'visible') return;
  await session.send('Page.bringToFront', {}, sessionId);
  const state = await evaluate(session, sessionId, 'document.visibilityState');
  if (state !== 'visible') throw new Error(`${session.where(sessionId)}: the page is ${state}, so it gets no animation frames`);
}

// A new page target for a check, at the front. Each browser script uses it.
export async function newPage(session) {
  const { targetId } = await session.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await session.send('Target.attachToTarget', { targetId, flatten: true });
  await session.send('Page.bringToFront', {}, sessionId);
  return { targetId, sessionId };
}

export async function startChrome(profile) {
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--disable-sync', '--disable-component-update', '--metrics-recording-only', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
  // Keep the start of the Chrome errors, where the cause is. If Chrome does not start, the report gives them.
  let errors = '';
  let exited = false;
  chrome.stderr.on('data', (chunk) => { if (errors.length < 4000) errors = (errors + chunk).slice(0, 4000); });
  chrome.on('exit', () => { exited = true; });
  chrome.on('error', (error) => { errors += error.message; exited = true; });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile) && !exited; i += 1) await sleep(100);
  if (!existsSync(portFile)) {
    const lines = errors.split('\n').filter((line) => /FATAL|ERROR|error/.test(line)).slice(0, 5);
    throw new Error(`Chrome did not start: ${CHROME}: ${(lines.length ? lines.join('\n') : errors).trim().slice(0, 1200)}`);
  }
  const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('no DevTools socket')); });
  const session = new Session(socket);
  // Close each Chrome page that a check did not open, for example chrome://help/. Such a tab comes to the front and
  // hides the page of the check (issue 214). The report lists each closed tab.
  session.closedTabs = [];
  session.listeners.push((message) => {
    const info = message.params?.targetInfo;
    if (!['Target.targetCreated', 'Target.targetInfoChanged'].includes(message.method) || info?.type !== 'page') return;
    if (!info.url.startsWith('chrome://') || session.closedTabs.some((tab) => tab.targetId === info.targetId)) return;
    session.closedTabs.push({ targetId: info.targetId, url: info.url, page: [...session.pages.values()].at(-1)?.name ?? null });
    session.send('Target.closeTarget', { targetId: info.targetId }).catch(() => {});
  });
  await session.send('Target.setDiscoverTargets', { discover: true });
  return { chrome, session };
}

// On macOS, Chrome gives a key down with a native key code and no text to its menu. For Escape, the menu opened
// chrome://help/ in front of the check page, and the hidden page got no animation frames (issue 214). With no native
// code, the page gets the same key, code and keyCode, and the menu does not open.
const nativeKey = (keyCode) => (process.platform === 'darwin' ? {} : { nativeVirtualKeyCode: keyCode });

async function key(session, sessionId, name, code, keyCode, text) {
  const base = { key: name, code, windowsVirtualKeyCode: keyCode, ...nativeKey(keyCode) };
  await session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(text ? { text } : {}) }, sessionId);
  await session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base }, sessionId);
}

// The library notice example uses two switches in a form. Check each media mode at phone width.
async function noticeSwitchChecks(session, sessionId, base, problems) {
  const page = 'examples/forms/notices.html';
  const results = [];
  const check = (mode, step, ok, detail) => results.push({ page, step: `${mode}: ${step}`, ok, detail: JSON.stringify(detail) });
  const waitForWidth = (width) => evaluate(session, sessionId, `new Promise((done, fail) => {
    let frames = 0;
    function checkWidth() {
      frames = innerWidth === ${width} ? frames + 1 : 0;
      if (frames === 2) done(true);
      else if (performance.now() < end) requestAnimationFrame(checkWidth);
      else fail(new Error('The viewport did not settle at ${width} CSS pixels.'));
    }
    const end = performance.now() + 5000;
    requestAnimationFrame(checkWidth);
  })`);
  const read = () => evaluate(session, sessionId, `(() => {
    const controlSize = (node) => {
      // The target size of a control (decision 0009): size.control of its host, and never less than 24 CSS pixels.
      const host = node.getRootNode().host;
      const name = host || !matchMedia('(pointer: coarse)').matches ? '--mu-size-control' : '--mu-size-control-touch';
      const value = getComputedStyle(host ?? document.documentElement).getPropertyValue(name).trim();
      const unit = value.endsWith('rem') ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 1;
      return Math.max(24, parseFloat(value) * unit) - 0.01;
    };
    const form = document.querySelector('mu-editable-form').shadowRoot;
    const switches = [...form.querySelectorAll('mu-toggle-field')].map(({ shadowRoot }) => {
      const control = shadowRoot.querySelector('input');
      const style = getComputedStyle(control);
      const target = control.labels[0].getBoundingClientRect();
      return { checked: control.checked, text: shadowRoot.querySelector('[part="state"]').textContent,
        width: target.width, height: target.height, least: controlSize(control), focused: shadowRoot.activeElement === control,
        ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset, style.outlineColor],
        border: style.borderTopStyle, background: style.backgroundColor,
        noMotion: style.transitionDuration.split(',').every((time) => parseFloat(time) === 0) };
    });
    const probe = document.createElement('span');
    document.body.append(probe);
    probe.style.color = matchMedia('(forced-colors: active)').matches ? 'Highlight' : 'var(--mu-color-focus)';
    const focusColor = getComputedStyle(probe).color;
    probe.remove();
    return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, switches, focusColor };
  })()`);
  const originalWidth = await evaluate(session, sessionId, 'innerWidth');
  try {
    await session.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, sessionId);
    for (const [mode, features] of Object.entries(MODES)) {
      await session.send('Emulation.setEmulatedMedia', { features }, sessionId);
      await open(session, sessionId, `${base}/${page}`, problems);
      for (let i = 0; i < 100 && !await evaluate(session, sessionId, 'Boolean(document.querySelector("mu-editable-form"))'); i += 1) await sleep(50);
      await waitForWidth(375);
      const start = await read();
      const [first, second] = start.switches;
      check(mode, 'the page has no horizontal scroll and each switch has the target size',
        start.width === 375 && start.scrollWidth === 375 && start.switches.length === 2
        && start.switches.every(({ width, height, least }) => width >= least && height >= least), start);
      check(mode, 'the two switch states have visible borders and different grounds',
        first.checked && first.text === 'On' && !second.checked && second.text === 'Off'
        && first.border === 'solid' && second.border === 'solid' && first.background !== second.background, start.switches);
      if (mode === 'light' || mode === 'dark') {
        const accent = mode === 'light' ? 'rgb(31, 95, 191)' : 'rgb(140, 180, 245)';
        check(mode, 'the checked switch uses the theme accent', first.background === accent, first.background);
      }
      // Start Tab at the form.
      await evaluate(session, sessionId, `(() => {
        const form = document.querySelector('mu-editable-form').shadowRoot.querySelector('form');
        form.tabIndex = -1;
        form.focus({ preventScroll: true });
      })()`);
      await key(session, sessionId, 'Tab', 'Tab', 9);
      const focused = await read();
      const [active] = focused.switches;
      check(mode, 'Tab focuses the first switch and shows a 2px focus ring', active.focused && active.ring[0] === 'solid'
        && active.ring[1] === '2px' && active.ring[2] === '2px' && active.ring[3] === focused.focusColor, active);
      if (mode === 'reduced-motion') check(mode, 'the switches have no motion', focused.switches.every(({ noMotion }) => noMotion), focused.switches);
      if (mode === 'light') {
        await key(session, sessionId, ' ', 'Space', 32, ' ');
        await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
        const changed = (await read()).switches[0];
        const { nodes } = await session.send('Accessibility.getFullAXTree', {}, sessionId);
        const ax = nodes.find((node) => !node.ignored && node.role?.value === 'switch' && node.name?.value === 'Send due date reminders');
        const checked = ax?.properties?.find((property) => property.name === 'checked')?.value?.value;
        const request = await evaluate(session, sessionId, 'document.querySelector("#main pre").textContent');
        check(mode, 'Space changes the state and Enter keeps it without submitting',
          changed.focused && !changed.checked && changed.text === 'Off' && String(checked) === 'false' && request === '', { changed, checked, request });
        await key(session, sessionId, 'Tab', 'Tab', 9);
        await key(session, sessionId, ' ', 'Space', 32, ' ');
        await key(session, sessionId, 'Tab', 'Tab', 9);
        await key(session, sessionId, ' ', 'Space', 32, ' ');
        const saved = await evaluate(session, sessionId, 'JSON.parse(document.querySelector("#main pre").textContent || "{}")');
        check(mode, 'the switches submit their boolean values', saved.reminders === false && saved.pickup === true, saved);
      }
    }
  } finally {
    await session.send('Emulation.setEmulatedMedia', { features: MODES.light }, sessionId);
    await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    await waitForWidth(originalWidth);
  }
  return results;
}

async function actionIconChecks(session, sessionId, page, mode) {
  const results = [];
  const check = (step, ok, detail) => results.push({ page, step: `${mode}: ${step}`, ok, detail: JSON.stringify(detail) });
  const read = (waitForTransitions = false) => evaluate(session, sessionId, `window.muActionIcon(${waitForTransitions})`);
  const move = (x, y) => session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, sessionId);
  await evaluate(session, sessionId, 'window.muFocusBeforeIcon()');
  await move(0, 0);
  const idle = await read();
  check('The icon button has the target size', idle.width >= idle.least && idle.height >= idle.least, idle);
  check('The icon takes the button text color', idle.iconColor, idle);
  check('The tooltip is hidden at rest', idle.tooltip === '', idle);
  await move(idle.x, idle.y);
  const hover = await waitFor(read, (value) => value.hovered && value.tooltip === 'Icon keyboard target');
  check('Hover shows the tooltip', hover.hovered && !hover.focused && hover.tooltip === 'Icon keyboard target', hover);
  await move(0, 0);
  const away = await waitFor(read, (value) => value.tooltip === '');
  check('Moving away hides the tooltip', away.tooltip === '', away);
  await key(session, sessionId, 'Tab', 'Tab', 9);
  const focus = await waitFor(read, (value) =>
    value.focused && value.focusRing && value.tooltip === 'Icon keyboard target');
  check('Tab shows the focus ring and the tooltip', focus.focused && focus.focusRing && focus.tooltip === 'Icon keyboard target', focus);
  if (mode === 'forced-colors') {
    // The border can still be in transition after the pointer leaves the button.
    const settled = await read(true);
    check('The icon button and tooltip use system colors', settled.forcedColors && settled.iconColor
      && settled.focused && settled.tooltip === 'Icon keyboard target', settled);
  }
  if (mode === 'reduced-motion') check('The icon button and tooltip have no motion', focus.noMotion, focus);
  await key(session, sessionId, 'Escape', 'Escape', 27);
  const dismissed = await waitFor(read, (value) => value.focused && value.tooltip === '');
  check('Escape hides the tooltip and keeps focus', dismissed.focused && dismissed.tooltip === '', dismissed);
  return results;
}

export async function evaluate(session, sessionId, expression) {
  const result = await session.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (result.exceptionDetails) {
    const details = result.exceptionDetails;
    throw new Error('page error: ' + (details.exception?.description || details.text));
  }
  return result.result.value;
}

// The docs panel of an example page must have a part for each component that the page shows, also for a
// component that shows only after a person does a step (issue 100). On each example page, WATCH records each
// kit element in each shadow root, 40 times in a second. COVER reads the record before the check leaves the page.
const WATCH = `(() => {
  if (window.muSeen) return true;
  window.muSeen = new Set();
  const walk = (root) => { for (const node of root.querySelectorAll('*')) {
    if (node.tagName === 'MU-THREAD') window.muSeen.add('thread');
    else if (node.tagName.startsWith('MU-') && node.constructor.component) window.muSeen.add(node.constructor.component);
    if (node.shadowRoot) walk(node.shadowRoot);
  } };
  window.muLook = () => walk(document);
  window.muLook();
  setInterval(window.muLook, 25);
  return true;
})()`;
const COVER = `(() => {
  const aside = document.querySelector('body > aside.example-docs');
  if (!window.muSeen || !aside) return null;
  window.muLook();
  const parts = [...aside.querySelectorAll(':scope > details')].map((part) => part.dataset.component);
  return { page: location.pathname.slice(1), seen: [...window.muSeen], missing: [...window.muSeen].filter((name) => !parts.includes(name)) };
})()`;
const covered = new Map();

async function cover(session, sessionId) {
  let found = null;
  try {
    found = await evaluate(session, sessionId, COVER);
  } catch {
    return;
  }
  if (!found) return;
  const entry = covered.get(found.page) ?? { seen: new Set(), missing: new Set() };
  for (const name of found.seen) entry.seen.add(name);
  for (const name of found.missing) entry.missing.add(name);
  covered.set(found.page, entry);
}

// One step for each example page that the check opened. Call it after the last flow.
export async function coverSteps(session, sessionId) {
  await cover(session, sessionId);
  return [...covered].map(([page, { seen, missing }]) => ({ page, step: 'the docs panel has a part for each component that the page showed',
    ok: missing.size === 0, detail: JSON.stringify({ missing: [...missing], seen: [...seen] }) }));
}

// The target size of a control (decision 0009): size.control of its host, and never less than 24 CSS pixels. With a
// coarse pointer, a control in the page itself uses size.control-touch. The page checks call window.muControlSize.
const CONTROL_SIZE = `window.muControlSize = (node) => {
  const host = node.getRootNode().host;
  const name = host || !matchMedia('(pointer: coarse)').matches ? '--mu-size-control' : '--mu-size-control-touch';
  const value = getComputedStyle(host ?? document.documentElement).getPropertyValue(name).trim();
  const unit = value.endsWith('rem') ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 1;
  return Math.max(24, parseFloat(value) * unit) - 0.01;
};`;
const controlSizeSessions = new Set();

export async function open(session, sessionId, url, problems) {
  if (!controlSizeSessions.has(sessionId)) {
    controlSizeSessions.add(sessionId);
    await session.send('Page.addScriptToEvaluateOnNewDocument', { source: CONTROL_SIZE }, sessionId);
  }
  // With MUGHAM_TRACE set, write each page to stderr, so that a stalled run names its page.
  if (process.env.MUGHAM_TRACE) process.stderr.write(`${new Date().toISOString()} open ${url}\n`);
  await cover(session, sessionId);
  const { pathname, search } = new URL(url);
  session.startPage(sessionId, pathname.slice(1) + search);
  const loaded = session.once('Page.loadEventFired', sessionId);
  // If the navigation fails first, the wait for the load event must not give an unhandled rejection later.
  loaded.catch(() => {});
  await session.send('Page.navigate', { url }, sessionId);
  await loaded;
  for (let i = 0; i < 50; i += 1) {
    if (await evaluate(session, sessionId, 'document.readyState === "complete"')) break;
    await sleep(50);
  }
  await ensureVisible(session, sessionId);
  if (new URL(url).pathname.includes('/examples/')) await evaluate(session, sessionId, WATCH);
}

async function axErrors(session, sessionId, expected, where) {
  const { nodes } = await session.send('Accessibility.getFullAXTree', {}, sessionId);
  const named = nodes.filter((node) => !node.ignored).map((node) => [node.role?.value, node.name?.value]);
  return expected.map(([role, name]) => ({ where, role, name, ok: named.some(([r, n]) => r === role && n === name) }));
}

// A refused receipt with a field list. The accessibility tree must give the focus to the field, with its reason and its code.
async function refusedFieldChecks(session, sessionId, kinds, reason, page) {
  const results = [];
  for (const [kind, role, name] of kinds) {
    const shown = await evaluate(session, sessionId, `window.muRefusedField(${JSON.stringify(kind)})`);
    const { nodes } = await session.send('Accessibility.getFullAXTree', {}, sessionId);
    const focused = nodes.filter((node) => !node.ignored && node.role?.value === role
      && node.properties?.some((property) => property.name === 'focused' && property.value?.value === true));
    const [field] = focused;
    results.push({ where: `${page} refused field, ${kind}`, role, name, ok: shown === true && focused.length === 1
      && field.name?.value?.includes(name) && ['Not done', reason].every((text) => field.description?.value?.includes(text)) });
  }
  await evaluate(session, sessionId, 'window.muRefusedField(null)');
  return results;
}

// The generic rules of decision 0006. They cover the risks of the axe-core rules that apply to the markup of the kit.
// Each control in the accessibility tree has a name. In each root, an id is unique and each id reference finds its
// target. Each role, each value of an ARIA attribute and each tabindex is valid. A tabindex above 0 changes the focus order.
const CONTROLS = new Set(['button', 'checkbox', 'combobox', 'Date', 'DateTime', 'DisclosureTriangle', 'InputTime', 'link', 'listbox', 'menuitem', 'option', 'radio',
  'progressbar', 'searchbox', 'slider', 'spinbutton', 'switch', 'tab', 'textbox']);
export async function pageRules(session, sessionId, where) {
  const { nodes } = await session.send('Accessibility.getFullAXTree', {}, sessionId);
  const unnamed = nodes.filter((node) => !node.ignored && CONTROLS.has(node.role?.value) && !node.name?.value?.trim())
    .map((node) => node.role.value);
  const markup = await evaluate(session, sessionId, `(() => {
    const ROLES = new Set(['alert', 'article', 'button', 'checkbox', 'combobox', 'dialog', 'form', 'grid', 'group', 'heading', 'img', 'link', 'list',
      'listbox', 'listitem', 'log', 'main', 'menu', 'menuitem', 'navigation', 'none', 'option', 'presentation', 'progressbar', 'radio', 'radiogroup', 'region', 'slider', 'status', 'switch',
      'tab', 'tablist', 'tabpanel', 'textbox', 'toolbar', 'tooltip', 'cell', 'columnheader', 'row', 'rowgroup', 'rowheader', 'table']);
    const BOOLEAN = ['true', 'false'];
    const VALUES = { 'aria-invalid': BOOLEAN, 'aria-live': ['off', 'polite', 'assertive'], 'aria-disabled': BOOLEAN,
      'aria-expanded': BOOLEAN, 'aria-haspopup': [...BOOLEAN, 'menu', 'listbox', 'tree', 'grid', 'dialog'],
      'aria-modal': BOOLEAN, 'aria-multiline': BOOLEAN, 'aria-pressed': [...BOOLEAN, 'mixed'], 'aria-required': BOOLEAN, 'aria-current': [...BOOLEAN, 'page', 'step', 'location', 'date', 'time'], 'aria-selected': BOOLEAN, 'aria-multiselectable': BOOLEAN, 'aria-autocomplete': ['none', 'inline', 'list', 'both'], tabindex: ['-1', '0'] };
    const REFERENCES = ['aria-describedby', 'aria-labelledby', 'aria-controls', 'aria-activedescendant', 'for'];
    const problems = [];
    const check = (root, label) => {
      const ids = new Map();
      for (const node of root.querySelectorAll('[id]')) ids.set(node.id, (ids.get(node.id) || 0) + 1);
      for (const [id, count] of ids) if (count > 1) problems.push(label + ': the id ' + id + ' shows ' + count + ' times');
      for (const node of root.querySelectorAll(REFERENCES.map((name) => '[' + name + ']').join(','))) {
        const refs = REFERENCES.map((name) => node.getAttribute(name))
          .filter(Boolean).join(' ').split(/\\s+/).filter(Boolean);
        for (const ref of refs) if (!ids.has(ref)) problems.push(label + ': ' + node.tagName.toLowerCase() + ' refers to the missing id ' + ref);
      }
      for (const node of root.querySelectorAll('[role]')) {
        if (!ROLES.has(node.getAttribute('role'))) problems.push(label + ': the role ' + node.getAttribute('role') + ' is not known');
      }
      for (const [name, values] of Object.entries(VALUES)) {
        for (const node of root.querySelectorAll('[' + name + ']')) {
          if (!values.includes(node.getAttribute(name))) problems.push(label + ': ' + name + '="' + node.getAttribute(name) + '"');
        }
      }
      for (const node of root.querySelectorAll('*')) if (node.shadowRoot) check(node.shadowRoot, node.tagName.toLowerCase());
    };
    check(document, 'document');
    return problems;
  })()`);
  const small = await touchTargetProblems(session, sessionId);
  return [{ page: where, step: 'each control has a name', ok: unnamed.length === 0, detail: unnamed.join(' ') },
    { page: where, step: 'each id is unique, each id reference finds its target, and each role and ARIA value is valid',
      ok: markup.length === 0, detail: markup.slice(0, 10).join('; ') },
    { page: where, step: 'each target in a shadow root has the control size and 24 by 24 CSS pixels at the minimum',
      ok: small.length === 0, detail: small.slice(0, 10).join('; ') }];
}

async function touchTargetProblems(session, sessionId, includePage = false) {
  // Each target has the control size of its host at the minimum, and never less than 24 by 24 CSS pixels
  // (src/components/interaction.md, decision 0009). With a coarse pointer, the control size is the touch size (44 CSS pixels).
  // A radio or a checkbox and its label are one target. The cell of a data grid is the target of its editor.
  // A link in a sentence of a rich text and a point of a chart are not in this rule.
  return evaluate(session, sessionId, `(() => {
    const problems = [];
    const join = (a, b) => ({ width: Math.max(a.right, b.right) - Math.min(a.left, b.left), height: Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top) });
    const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const pixels = (node, name) => {
      const value = getComputedStyle(node).getPropertyValue(name).trim();
      const number = parseFloat(value);
      if (value.endsWith('rem')) return number * rootSize;
      if (value.endsWith('px')) return number;
      return NaN;
    };
    const coarse = matchMedia('(pointer: coarse)').matches;
    const minimum = (root) => {
      const host = root.host ?? document.documentElement;
      const size = root.host || !coarse ? pixels(host, '--mu-size-control') : pixels(host, '--mu-size-control-touch');
      return Math.max(24, Number.isFinite(size) ? size : 44);
    };
    const check = (root, label) => {
      const least = minimum(root) - 0.01;
      for (const node of root.querySelectorAll('button, input, textarea, select, summary, td[part="cell"], [role="option"]')) {
        if (!node.getClientRects().length || node.matches('[part="link"]') || (node.matches('input') && node.closest('td[part="cell"]'))) continue;
        let box = node.getBoundingClientRect();
        const text = node.matches('input[type="radio"], input[type="checkbox"]') && node.id ? root.querySelector('label[for="' + node.id + '"]') : null;
        if (text) box = join(box, text.getBoundingClientRect());
        if (box.width < least || box.height < least) {
          problems.push(label + ': ' + node.tagName.toLowerCase() + ' ' + (node.getAttribute('aria-label') || node.textContent.trim().slice(0, 30))
            + ' is ' + Math.round(box.width) + ' by ' + Math.round(box.height));
        }
      }
    };
    const walk = (root) => {
      for (const node of root.querySelectorAll('*')) {
        if (!node.shadowRoot) continue;
        check(node.shadowRoot, node.tagName.toLowerCase());
        walk(node.shadowRoot);
      }
    };
    if (${includePage}) check(document, 'document');
    walk(document);
    return problems;
  })()`);
}

// Starts a Python server of tools/ on a free port. The server gives its URL on its first line of output.
export async function pythonServer(name, args = []) {
  const server = spawn(process.env.PYTHON || 'python3', ['-B', join(ROOT, 'tools', name), ...args],
    { stdio: ['ignore', 'pipe', 'inherit'] });
  const url = await new Promise((done, fail) => {
    let out = '';
    const timer = setTimeout(() => fail(new Error(`tools/${name} did not start`)), 10000);
    server.stdout.on('data', (chunk) => {
      out += chunk;
      if (out.includes('\n')) {
        clearTimeout(timer);
        done(out.split('\n')[0].trim());
      }
    });
    server.on('exit', () => fail(new Error(`tools/${name} stopped`)));
  });
  return { server, url };
}

// Starts tools/thread_server.py with no delay. It gives the URL of the example on its first line.
const threadServer = () => pythonServer('thread_server.py', ['--port', '0', '--no-delay']);

// The thread example through server-sent events: two people, two agents, one refused component and
// one action. The action shows done only after the receipt of the API comes back.
async function threadExample(session, sessionId, report) {
  const page = 'examples/thread/thread.html';
  const steps = [];
  const step = (name, ok, detail) => steps.push({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const { server, url } = await threadServer();
  try {
    await open(session, sessionId, url);
    const state = () => evaluate(session, sessionId, `(() => {
      const thread = document.querySelector('mu-thread');
      const root = thread?.shadowRoot;
      if (!root) return null;
      const button = root.querySelector('mu-action-button');
      const [loan, rules] = [...root.querySelectorAll('mu-card')].map((card) => card.shadowRoot);
      return { state: thread.dataset.state,
        actors: [...root.querySelectorAll('li.message .actor')].map((node) => node.textContent),
        refusals: [...root.querySelectorAll('.refusal [part="details"] > div')].map((node) => node.textContent),
        card: loan?.textContent || '',
        rulesAuthor: rules?.querySelector('[part="authorship"]')?.textContent,
        action: button?.dataset.state, status: button?.shadowRoot.querySelector('.status').textContent,
        reference: button?.shadowRoot.querySelector('[part="reference"]')?.textContent };
    })()`);
    // The module can run after the load event, so the check waits for the element too.
    let value = await state();
    for (let i = 0; i < 100 && (!value || value.state === 'idle' || value.state === 'reading'); i += 1) {
      await sleep(50);
      value = await state();
    }
    const where = value ? value.state : await evaluate(session, sessionId, `[location.href, document.readyState, Boolean(customElements.get('mu-thread'))].join(' ')`);
    step('the source ends', value?.state === 'ended', where);
    if (value?.state !== 'ended') return steps;
    const actors = new Set(value.actors);
    step('two people and two agents', ['Robin Person', 'Sam Person', 'Catalog agent Agent', 'Renewal agent Agent'].every((name) => actors.has(name)), value.actors);
    step('the undeclared component is refused', value.refusals.length === 1 && value.refusals[0].includes('banner'), value.refusals);
    step('the streamed card shows its last snapshot', value.card.includes('Renewals') && value.card.includes('1 of 3'), value.card);
    step('the loan card uses the short author line', value.card.includes('Author: same as the message'), value.card);
    step('the rules card gives the different author in full', value.rulesAuthor === 'Author: Renewal agent (agent, a-renew)', value.rulesAuthor);
    for (const [mode, color] of [['light', 'rgb(239, 242, 245)'], ['dark', 'rgb(31, 36, 43)']]) {
      await session.send('Emulation.setEmulatedMedia', { features: MODES[mode] }, sessionId);
      const surfaces = await evaluate(session, sessionId, `[...document.querySelector('mu-thread').shadowRoot.querySelectorAll('mu-card')]
        .map((card) => getComputedStyle(card.shadowRoot.querySelector('article')).backgroundColor)`);
      step(`the cards use the subtle surface in ${mode}`, surfaces.length === 2 && surfaces.every((surface) => surface === color), surfaces);
    }
    await session.send('Emulation.setEmulatedMedia', { features: MODES.light }, sessionId);
    step('the action waits for a person', value.action === 'default', value);
    // The click and the read run in one task, before the response of the API can come back.
    const pending = await evaluate(session, sessionId, `(() => {
      const button = document.querySelector('mu-thread').shadowRoot.querySelector('mu-action-button');
      button.shadowRoot.querySelector('button').click();
      return { action: button.dataset.state, status: button.shadowRoot.querySelector('.status').textContent };
    })()`);
    for (let i = 0; i < 100 && value.action !== 'done' && value.action !== 'error'; i += 1) {
      await sleep(50);
      value = await state();
    }
    step('the action is pending before the receipt', pending.action === 'pending' && pending.status === 'Pending', pending);
    step('the receipt of the API makes the action done', value.action === 'done' && value.status.startsWith('Done:')
      && /^Reference: R-\d{4}$/.test(value.reference), value);
    report.accessibility.push(...await axErrors(session, sessionId, [['list', 'Thread'], ['article', 'Message from Robin, Person'],
      ['article', 'Message from Catalog agent, Agent'], ['article', 'Message from Renewal agent, Agent'],
      ['article', 'Field guide to moss'], ['article', 'Renewal rules'], ['StaticText', 'Author: Catalog agent (agent, a-catalog)'],
      ['button', 'Renew']], page));
  } finally {
    server.kill();
  }
  return steps;
}

// The offline source example (docs/contracts/data-source.md). Each button changes the network or the source. The
// status shows each state as text, and the page shows records only for ready or stale. A failed source shows no records.
async function offlineExample(session, sessionId, base) {
  const page = 'examples/cards/offline.html';
  const steps = [];
  await open(session, sessionId, `${base}/${page}`);
  const read = () => evaluate(session, sessionId, `(() => {
    const status = document.querySelector('mu-source-status');
    const box = status?.shadowRoot?.querySelector('[role="status"]');
    return box ? { state: box.querySelector('[part="state"]').textContent, reason: box.querySelector('[part="reason"]')?.textContent || '',
      checked: box.querySelector('[part="checked"]')?.textContent || '',
      cards: document.querySelector('mu-card-grid')?.shadowRoot.querySelectorAll('mu-card').length ?? 0 } : null;
  })()`);
  const wait = async (expected) => {
    let value = await read();
    for (let i = 0; i < 100 && value?.state !== expected; i += 1) {
      await sleep(20);
      value = await read();
    }
    return value;
  };
  const flow = [
    [null, 'Ready', 3, '', 'Checked: '],
    ['network', 'Stale', 3, 'The device is offline.', 'Last checked: '],
    ['damage', 'Error', 0, 'The source failed.', ''],
    ['damage', 'Stale', 3, 'The device is offline.', 'Last checked: '],
    ['network', 'Ready', 3, '', 'Checked: '],
    ['records', 'Empty', 0, '', 'Checked: '],
    ['network', 'Empty', 0, '', 'Checked: '],
    ['damage', 'Error', 0, 'The source failed.', ''],
    ['network', 'Error', 0, 'The source failed.', ''],
    ['damage', 'Empty', 0, '', 'Checked: '],
  ];
  let online = true;
  for (const [id, state, cards, reason, checked] of flow) {
    if (id === 'network') online = !online;
    if (id) await evaluate(session, sessionId, `document.getElementById('${id}').click(), true`);
    await sleep(50);
    const value = await wait(state);
    steps.push({ page, step: `${id ? `after ${id}, ` : ''}${online ? 'online' : 'offline'}: ${state} with ${cards} records`,
      ok: value?.state === state && value.cards === cards && value.reason === reason && value.checked.startsWith(checked) && (checked || !value.checked),
      detail: JSON.stringify(value) });
  }
  return steps;
}

// The membership example: a person edits one value in the form card of the thread and sends it. The card shows
// Pending, then Done only after the receipt, and it shows the new computed value of a read-only field.
async function membershipFlow(session, sessionId, base) {
  const page = 'examples/forms/membership.html';
  const steps = [];
  const step = (name, ok, detail) => steps.push({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  await open(session, sessionId, `${base}/${page}`);
  const card = `document.querySelector('mu-thread')?.shadowRoot?.querySelector('mu-form-card')`;
  const row = (name) => `[...${card}.shadowRoot.querySelectorAll('[part="line"]')].find((item) => item.dataset.name === '${name}')`;
  const read = () => evaluate(session, sessionId, `(() => {
    const node = ${card};
    if (!node) return null;
    return { state: node.dataset.state, status: node.shadowRoot.querySelector('[part="status"]').textContent,
      children: ${row('children')}.querySelector('[part="value"]').textContent,
      changed: Boolean(${row('children')}.querySelector('[part="changed"]')),
      size: ${row('household_size')}.querySelector('[part="value"]').textContent };
  })()`);
  let value = await read();
  for (let i = 0; i < 100 && !value; i += 1) {
    await sleep(50);
    value = await read();
  }
  step('the form card shows in the thread', value?.state === 'default', value);
  if (value?.state !== 'default') return steps;
  const edited = await evaluate(session, sessionId, `(() => {
    ${row('children')}.querySelector('[part="value"]').click();
    const editor = ${row('children')}.querySelector('[part="editor"]');
    const input = editor.querySelector('[data-state]').shadowRoot.querySelector('input');
    input.value = '2';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    editor.querySelector('[part="save"]').click();
    ${card}.shadowRoot.querySelector('form').requestSubmit();
    return true;
  })()`);
  value = await read();
  step('a sent change shows Pending before the receipt', edited && value.state === 'pending' && value.children === '2' && value.changed, value);
  for (let i = 0; i < 60 && value.state === 'pending'; i += 1) {
    await sleep(50);
    value = await read();
  }
  step('the receipt shows Done and the new computed value', value.state === 'done' && value.status.includes('Done')
    && value.children === '2' && !value.changed && value.size === '4', value);
  return steps;
}

// The upload example against its fixture API, tools/upload_server.py. The API keeps the files in memory only.
async function uploadExample(session, sessionId, report) {
  const page = 'examples/forms/upload.html';
  const { server, url } = await pythonServer('upload_server.py', ['--port', '0']);
  try {
    const files = ['receipt-a.pdf', 'receipt-b.pdf', 'receipt-a.txt', 'note.pdf'].map(uploadFile);
    const steps = await uploadExampleChecks(session, sessionId, url.slice(0, url.indexOf('/examples/')), { evaluate, open, sleep }, files);
    report.accessibility.push(...await axErrors(session, sessionId, [['heading', 'Ticket T-2041'], ['group', 'Attach receipts to ticket T-2041'],
      ['button', 'Choose files'], ['list', 'Files'], ['button', 'Remove note.pdf'], ['button', 'Upload']], page));
    return [...steps, ...await pageRules(session, sessionId, page)];
  } finally {
    server.kill();
  }
}

// The offline queue example against its fixture API, tools/queue_server.py (issue 12): an action made offline shows
// as pending, and it goes through after the device reconnects. The flow makes network errors on purpose. Each
// other page error stays a failure.
export async function queueExample(session, sessionId, report, problems) {
  const page = 'examples/cards/queue.html';
  const { server, url } = await pythonServer('queue_server.py', ['--port', '0']);
  const start = problems.length;
  try {
    const steps = await queueExampleChecks(session, sessionId, url.slice(0, url.indexOf('/examples/')), { evaluate, open, sleep });
    report.accessibility.push(...await axErrors(session, sessionId, [['heading', 'Tool library'], ['status', 'Tool library'], ['group', 'Pending actions'],
      ['list', 'Tools'], ['article', 'Ladder'], ['button', 'Reserve Ladder'], ['button', 'Go offline']], page));
    steps.push(...await pageRules(session, sessionId, page));
    const other = plannedErrors(problems, start);
    steps.push({ page, step: 'the flow makes only the planned network errors', ok: other.length === 0, detail: JSON.stringify(other) });
    return steps;
  } finally {
    server.kill();
  }
}

// The example apps in each theme and at the phone width: the page loads with no error, shows its kit elements with no
// refusal, has the roles and names, has no horizontal scroll, and its body text has a contrast of 4.5 or more.
async function appPages(session, sessionId, report) {
  const steps = [];
  const { server, url } = await pythonServer('apps_server.py', ['--port', '0']);
  const base = url.slice(0, url.indexOf('/examples/'));
  try {
    for (const [view, [features, width]] of Object.entries(APP_VIEWS)) {
      await session.send('Emulation.setEmulatedMedia', { features }, sessionId);
      if (width) await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 2, mobile: true }, sessionId);
      else await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
      for (const [page, [elements, expected]] of Object.entries(APPS)) {
        await open(session, sessionId, `${base}/${page}`);
        let found = null;
        for (let i = 0; i < 100; i += 1) {
          found = await evaluate(session, sessionId, `(() => {
            const all = [];
            const walk = (root) => { for (const node of root.querySelectorAll('*')) {
              if (node.tagName.startsWith('MU-')) all.push(node);
              if (node.shadowRoot) walk(node.shadowRoot);
            } };
            walk(document);
            const rgb = (value) => value.match(/[0-9.]+/g).slice(0, 3).map(Number);
            const lum = (value) => { const [r, g, b] = rgb(value).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
              return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
            const style = getComputedStyle(document.body);
            const [light, dark] = [lum(style.color), lum(style.backgroundColor)].sort((a, b) => b - a);
            const main = document.querySelector('body > :is(main, mu-app-shell)');
            const state = main?.dataset.state;
            const readyState = main?.localName === 'mu-app-shell' ? 'default' : 'ready';
            return { ready: Boolean(main) && (!state || state === readyState),
              elements: all.length, refused: all.filter((node) => node.dataset.state === 'refused').length,
              scroll: document.documentElement.scrollWidth - innerWidth, width: innerWidth,
              dark: matchMedia('(prefers-color-scheme: dark)').matches, background: lum(style.backgroundColor),
              contrast: Math.round(((light + 0.05) / (dark + 0.05)) * 10) / 10 };
          })()`);
          if (found.ready && found.elements >= elements) break;
          await sleep(50);
        }
        const theme = view.endsWith('dark') ? found.dark && found.background < 0.1 : !found.dark && found.background > 0.8;
        const ok = found.ready && found.elements === elements && found.refused === 0 && found.scroll <= 0
          && (!width || found.width === width) && theme && found.contrast >= 4.5;
        steps.push({ page, step: `${view}: ${elements} kit elements, no refusal, no horizontal scroll, the theme and a contrast of 4.5`, ok,
          detail: JSON.stringify(found) });
        report.accessibility.push(...await axErrors(session, sessionId, expected, `${page} ${view}`));
      }
    }
  } finally {
    await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    server.kill();
  }
  return steps;
}

async function main() {
  const report = { passed: false, chrome: '', pages: {}, accessibility: [], keyboard: [], examples: [], errors: [],
    scope: 'Headless Chrome on this machine: the long thread bench, the check pages in four media modes, the accessibility tree, the keyboard, the example pages, and the example apps in the light theme, the dark theme and at the phone width. It also checks each example in compact density and the gallery in each preset at 375 CSS pixels, in the light and dark themes. No screen reader.' };
  let chrome, server, imageServer, profile;
  try {
    imageServer = await serve();
    const imageOrigin = `http://127.0.0.1:${imageServer.address().port}`;
    const imageTarget = imageOrigin + IMAGE_TARGET_PATH;
    let imageRequests = 0;
    imageServer.on('request', (request) => {
      if (request.url === IMAGE_TARGET_PATH) imageRequests += 1;
    });
    server = await serve(imageTarget);
    let redirects = 0;
    server.on('request', (request) => {
      if (request.url === IMAGE_REDIRECT_PATH) redirects += 1;
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const imageStart = base + IMAGE_REDIRECT_PATH;
    const imageLocations = [imageStart, imageTarget, imageOrigin, imageOrigin + '/'];
    profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
    const started = await startChrome(profile);
    chrome = started.chrome;
    const session = started.session;
    report.chrome = (await session.send('Browser.getVersion')).product;
    report.closedTabs = session.closedTabs;
    try {
      const { runThreadBench } = await import('./thread_bench.mjs');
      report.threadBench = await runThreadBench(session, base);
      report.errors.push(...report.threadBench.errors);
    } catch (error) {
      report.errors.push(`Thread bench: ${error.message}`);
    }
    const { sessionId } = await newPage(session);
    const problems = [];
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        const entry = message.params.entry;
        // The image guide checks for this policy violation. Other page errors still fail.
        const blockedImage = entry.source === 'security' && entry.text.includes("img-src 'self'")
          && imageLocations.some((url) => entry.text.includes(`'${url}'`));
        const blockedRequest = entry.source === 'network' && [imageStart, imageTarget].includes(entry.url)
          && entry.text === 'Failed to load resource: net::ERR_BLOCKED_BY_CSP';
        if (!blockedImage && !blockedRequest) problems.push(entry.text);
      }
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable', 'Accessibility.enable']) await session.send(method, {}, sessionId);

    for (const [page, expected] of Object.entries(PAGES)) {
      report.pages[page] = {};
      for (const [mode, features] of Object.entries(MODES)) {
        await session.send('Emulation.setEmulatedMedia', { features }, sessionId);
        const before = problems.length;
        await open(session, sessionId, `${base}/${page}?mode=${mode}`, problems);
        let checks = null;
        for (let i = 0; i < 100 && !checks && problems.length === before; i += 1) {
          checks = await evaluate(session, sessionId, 'window.muChecks || null');
          if (!checks) await sleep(50);
        }
        report.pages[page][mode] = checks ? checks.results : [];
        if (!checks) report.errors.push(`${page} ${mode}: the checks did not run`);
        for (const item of report.pages[page][mode]) if (!item.ok) report.errors.push(`${page} ${mode}: ${item.name}: ${item.detail}`);
        if (page === 'tests/browser/image.html' && checks) report.keyboard.push(...await imageKeyboardChecks(session, sessionId, { evaluate, key, axErrors }, page));
        if (page === 'tests/browser/card.html' && checks) report.keyboard.push(...await cardKeyboardChecks(session, sessionId, { evaluate, key }, page));
        if (page === 'tests/browser/read-more.html' && checks) report.keyboard.push(...await readMoreKeyboardChecks(session, sessionId, { evaluate, key }, page));
        if (page === 'tests/browser/states.html' && checks && mode !== 'light') {
          report.keyboard.push(...await stateChecks(session, sessionId, { evaluate, key, pageRules, sleep }, page, mode));
        }
        if (page === 'tests/browser/components.html' && checks && mode !== 'light') {
          report.keyboard.push(...await actionIconChecks(session, sessionId, page, mode));
        }
        if (mode !== 'light' || !checks) continue;
        report.accessibility.push(...await axErrors(session, sessionId, expected, page));
        report.examples.push(...await pageRules(session, sessionId, page));
        // Keyboard: Tab moves the focus to the first button. Enter and Space press it.
        await evaluate(session, sessionId, 'document.activeElement && document.activeElement.blur(), true');
        await key(session, sessionId, 'Tab', 'Tab', 9);
        const focused = await evaluate(session, sessionId, 'document.activeElement?.shadowRoot?.activeElement?.textContent || ""');
        report.keyboard.push({ page, step: 'Tab focuses the first button', ok: focused === 'Keyboard target', detail: focused });
        await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
        await key(session, sessionId, ' ', 'Space', 32, ' ');
        const presses = await evaluate(session, sessionId, 'window.muPresses()');
        report.keyboard.push({ page, step: 'Enter and Space press the button', ok: presses === 2, detail: presses });
        if (page === 'tests/browser/primitives.html') {
          await key(session, sessionId, 'Tab', 'Tab', 9);
          const before = await evaluate(session, sessionId, 'window.muKeyboardCheckbox()');
          await key(session, sessionId, ' ', 'Space', 32, ' ');
          const after = await evaluate(session, sessionId, 'window.muKeyboardCheckbox()');
          report.keyboard.push({ page, step: 'Tab focuses the checkbox and Space checks it',
            ok: before.focused && before.ring && !before.checked && after.focused && after.checked, detail: JSON.stringify({ before, after }) });
        }
        if (page === 'tests/browser/components.html') report.keyboard.push(...await actionIconChecks(session, sessionId, page, mode));
        if (page === 'tests/browser/rich-text.html') report.keyboard.push(...await richTextKeyboardChecks(session, sessionId, { evaluate, key }, page));
        if (page === 'tests/browser/states.html') report.keyboard.push(...await stateChecks(session, sessionId, { evaluate, key, pageRules, sleep }, page, mode));
        if (page === 'tests/browser/data-grid.html') report.keyboard.push(...await dataGridKeyboardChecks(session, sessionId, { evaluate, key, axErrors }, page));
        if (page === 'tests/browser/upload.html') {
          report.keyboard.push(...await uploadKeyboardChecks(session, sessionId, { evaluate, key }, page, uploadFile('receipt-a.txt')));
        }
        if (await evaluate(session, sessionId, 'typeof window.muChartKeys === "function"')) {
          for (const [name, code, expectedPoint] of [['Tab', 9, 0], ['ArrowRight', 39, 1], ['ArrowDown', 40, 2],
            ['ArrowLeft', 37, 1], ['ArrowUp', 38, 0], ['ArrowUp', 38, 5]]) {
            await key(session, sessionId, name, name, code);
            const found = await evaluate(session, sessionId, 'window.muChartKeys()');
            report.keyboard.push({ page, step: `${name} moves to chart point ${expectedPoint}`, ok: found.point === expectedPoint, detail: JSON.stringify(found) });
          }
          await key(session, sessionId, 'Tab', 'Tab', 9);
          for (const [name, code, text, expectedTable] of [['Enter', 13, '\r', true], [' ', 32, ' ', false]]) {
            await key(session, sessionId, name, name === ' ' ? 'Space' : name, code, text);
            const found = await evaluate(session, sessionId, 'window.muChartKeys()');
            report.keyboard.push({ page, step: `${name} toggles the chart table`, ok: found.table === expectedTable, detail: JSON.stringify(found) });
          }
        }
        if (await evaluate(session, sessionId, 'typeof window.muFocusTable === "function"')) {
          await evaluate(session, sessionId, 'window.muFocusTable()');
          for (const [value, code, number, text, sort, first] of [
            ['Enter', 'Enter', 13, '\r', 'ascending', 'Plot A'], [' ', 'Space', 32, ' ', 'descending', 'Plot B']]) {
            await key(session, sessionId, value, code, number, text);
            const found = await evaluate(session, sessionId, 'window.muTableSort()');
            report.keyboard.push({ page, step: `${code} sorts the table and keeps focus`,
              ok: found.sort === sort && found.first === first && found.focused === 'Name', detail: JSON.stringify(found) });
          }
        }
        // The open button of a citation: Enter and Space press it. Each press sends one mu-open event.
        if (await evaluate(session, sessionId, 'typeof window.muFocusCitation === "function"')) {
          await evaluate(session, sessionId, 'window.muFocusCitation()');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          await key(session, sessionId, ' ', 'Space', 32, ' ');
          const opens = await evaluate(session, sessionId, 'window.muCitationOpens()');
          report.keyboard.push({ page, step: 'Enter and Space press the open button of a citation', ok: opens === 2, detail: opens });
        }
        // A part of a diff: Enter on its summary closes the open part, and Space opens it again.
        if (await evaluate(session, sessionId, 'typeof window.muFocusDiff === "function"')) {
          await evaluate(session, sessionId, 'window.muFocusDiff()');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          const closed = await evaluate(session, sessionId, 'window.muDiffOpen()');
          await key(session, sessionId, ' ', 'Space', 32, ' ');
          const reopened = await evaluate(session, sessionId, 'window.muDiffOpen()');
          report.keyboard.push({ page, step: 'Enter closes and Space opens a part of a diff', ok: closed === false && reopened === true,
            detail: `${closed} ${reopened}` });
        }
        if (await evaluate(session, sessionId, 'typeof window.muFocusField === "function"')) {
          await evaluate(session, sessionId, 'window.muFocusField()');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          const submits = await evaluate(session, sessionId, 'window.muFormSubmits()');
          report.keyboard.push({ page, step: 'Enter in a field submits the form', ok: submits === 1, detail: submits });
        }
        // A typed edit: after a change, Tab goes to the edit type group. Space selects the first type, and an arrow key the next.
        if (await evaluate(session, sessionId, 'typeof window.muFocusTyped === "function"')) {
          await evaluate(session, sessionId, 'window.muFocusTyped()');
          await key(session, sessionId, 'Tab', 'Tab', 9);
          await key(session, sessionId, ' ', 'Space', 32, ' ');
          const first = await evaluate(session, sessionId, 'window.muTyped()');
          await key(session, sessionId, 'ArrowDown', 'ArrowDown', 40);
          const next = await evaluate(session, sessionId, 'window.muTyped()');
          report.keyboard.push({ page, step: 'Tab, Space and ArrowDown select the edit type', ok: first === 'judgment' && next === 'correction',
            detail: `${first} ${next}` });
          report.accessibility.push(...await axErrors(session, sessionId, [['group', 'Edit type'], ['radio', 'Judgment'],
            ['radio', 'Correction'], ['radio', 'Override']], page + ' edit type'));
        }
        // Long text: Enter adds a line and does not submit. A choice: an arrow key selects the next choice.
        if (await evaluate(session, sessionId, 'typeof window.muFocusLongText === "function"')) {
          await evaluate(session, sessionId, 'window.muFocusLongText()');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          const text = await evaluate(session, sessionId, 'window.muInputs()');
          report.keyboard.push({ page, step: 'Enter in long text adds a line and does not submit the form',
            ok: text.submits === 0 && text.note === 'Keep dry.\n', detail: JSON.stringify(text) });
          await evaluate(session, sessionId, 'window.muFocusChoice()');
          await key(session, sessionId, 'ArrowDown', 'ArrowDown', 40);
          const choice = await evaluate(session, sessionId, 'window.muInputs()');
          report.keyboard.push({ page, step: 'ArrowDown selects the next choice', ok: choice.branch === 'South' && choice.submits === 0,
            detail: JSON.stringify(choice) });
          report.accessibility.push(...await axErrors(session, sessionId, [['form', 'Input form'], ['textbox', 'Note'],
            ['textbox', 'Copies'], ['textbox', 'Due date'], ['group', 'Branch'], ['radio', 'North'], ['radio', 'South'],
            ['radio', 'Harbor'], ['checkbox', 'Send a reminder'], ['switch', 'Send a notice']], page + ' input types'));
        }
        // A form card: Enter opens the editor of a value, Escape cancels, Enter in the field saves, and Space on Save saves.
        // The focus goes back to the value after each step.
        if (await evaluate(session, sessionId, 'typeof window.muFocusCardValue === "function"')) {
          const card = () => evaluate(session, sessionId, 'window.muCard()');
          const push = (step, ok, detail) => report.keyboard.push({ page, step, ok, detail: JSON.stringify(detail) });
          await evaluate(session, sessionId, 'window.muFocusCardValue()');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          let state = await card();
          push('Enter on a value of a form card opens its editor', state.editing && state.inner === 'input', state);
          report.accessibility.push(...await axErrors(session, sessionId, [['form', 'Keyboard card'], ['group', 'Household'],
            ['group', 'Edit Children'], ['textbox', 'Children'], ['button', 'Save'], ['button', 'Cancel'], ['button', 'Edit Adults: 2']],
          page + ' form card editor'));
          await key(session, sessionId, 'Escape', 'Escape', 27);
          state = await card();
          push('Escape cancels the editor and the focus goes back to the value', !state.editing && state.focus === 'Edit Children: 1', state);
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          await evaluate(session, sessionId, 'window.muCardType("4")');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          state = await card();
          push('Enter in the field saves and the focus goes back to the value', !state.editing && state.value === '4'
            && state.focus === 'Edit Children: 4, changed', state);
          await key(session, sessionId, ' ', 'Space', 32, ' ');
          await key(session, sessionId, 'Tab', 'Tab', 9);
          await key(session, sessionId, ' ', 'Space', 32, ' ');
          state = await card();
          push('Space opens the editor, and Tab and Space on Save save', !state.editing && state.value === '4'
            && state.focus === 'Edit Children: 4, changed', state);
        }
        // The confirm step: Enter opens it, Escape closes it, and only the confirm button sends the action.
        // The accessibility tree must name the group and its buttons. See catalog/README.md#actions.
        if (await evaluate(session, sessionId, 'typeof window.muFocusConfirm === "function"')) {
          const active = () => evaluate(session, sessionId, 'document.activeElement?.shadowRoot?.activeElement?.textContent || ""');
          const confirm = () => evaluate(session, sessionId, 'window.muConfirm()');
          const push = (step, ok, detail) => report.keyboard.push({ page, step, ok, detail: JSON.stringify(detail) });
          await evaluate(session, sessionId, 'window.muFocusConfirm()');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          let state = await confirm();
          let focus = await active();
          push('Enter opens the confirm step with the focus on Cancel', state.presses === 0 && state.state === 'confirm' && focus === 'Cancel', { state, focus });
          report.accessibility.push(...await axErrors(session, sessionId, [['group', 'Cancel the loan? You cannot undo this.'],
            ['button', 'Cancel'], ['button', 'Yes, cancel']], page + ' confirm step'));
          await key(session, sessionId, 'Escape', 'Escape', 27);
          state = await confirm();
          focus = await active();
          push('Escape closes the confirm step and sends no action', state.presses === 0 && state.state === 'default' && focus === 'Confirm target', { state, focus });
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          await key(session, sessionId, 'Tab', 'Tab', 9);
          focus = await active();
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          state = await confirm();
          push('Tab and Enter on the confirm button send one action', focus === 'Yes, cancel' && state.presses === 1, { state, focus });
          await evaluate(session, sessionId, 'window.muFocusConfirmField()');
          await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
          state = await confirm();
          focus = await active();
          push('Enter in a field opens the confirm step of the form', state.submits === 0 && state.formState === 'confirm' && focus === 'Cancel', { state, focus });
          report.accessibility.push(...await axErrors(session, sessionId, [['group', 'Save the new shelf?'], ['button', 'Yes, save']],
            page + ' form confirm step'));
          await key(session, sessionId, 'Tab', 'Tab', 9);
          await key(session, sessionId, ' ', 'Space', 32, ' ');
          state = await confirm();
          push('Space on the confirm button submits the form one time', state.submits === 1, { state });
        }
        // These checks move the focus and the start point of Tab, so they are the last ones of the page.
        if (page === 'tests/browser/components.html') {
          report.accessibility.push(...await refusedFieldChecks(session, sessionId, [['form', 'textbox', 'Shelf'], ['card', 'button', 'Shelf']],
            'Shelf codes go from A1 to F9. Code: range.', page));
        }
        if (page === 'tests/browser/data-grid.html') {
          report.accessibility.push(...await refusedFieldChecks(session, sessionId, [['grid', 'gridcell', '990']],
            'Give an amount up to 950. Code: range.', page));
        }
      }
    }

    // Each example page loads with no error, shows its kit elements and refuses only the planned fills.
    await session.send('Emulation.setEmulatedMedia', { features: MODES.light }, sessionId);
    for (const [page, [elements, refused, expected, ready]] of Object.entries(EXAMPLES)) {
      await open(session, sessionId, `${base}/${page}`, problems);
      if (ready) {
        for (let i = 0; i < 100; i += 1) {
          if (await evaluate(session, sessionId, `Boolean(document.querySelector(${JSON.stringify(ready)}))`)) break;
          await sleep(50);
        }
      } else await sleep(200);
      const found = await evaluate(session, sessionId, `(() => {
        const all = [];
        const walk = (root) => { for (const node of root.querySelectorAll('*')) {
          if (node.tagName.startsWith('MU-')) all.push(node);
          if (node.shadowRoot) walk(node.shadowRoot);
        } };
        walk(document);
        return { elements: all.length, refused: all.filter((node) => node.dataset.state === 'refused').length };
      })()`);
      report.examples.push({ page, step: `${elements} kit elements and ${refused} refused`,
        ok: found.elements === elements && found.refused === refused, detail: JSON.stringify(found) });
      report.accessibility.push(...await axErrors(session, sessionId, expected, page));
      report.examples.push(...await pageRules(session, sessionId, page));
    }
    report.keyboard.push(...await noticeSwitchChecks(session, sessionId, base, problems));
    report.keyboard.push(...await dialogExampleChecks(session, sessionId, base, MODES,
      { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await popoverExampleChecks(session, sessionId, base, MODES,
      { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await settingsExampleChecks(session, sessionId, base, MODES,
      { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await libraryExampleChecks(session, sessionId, base, MODES,
      { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await researchExampleChecks(session, sessionId, base, MODES,
      { evaluate, open, key, pageRules }, problems));
    report.examples.push(...await runStepsExampleChecks(session, sessionId, base, MODES,
      { evaluate, open, key, pageRules, axErrors }, problems));
    report.examples.push(...await producersExampleChecks(session, sessionId, base,
      { evaluate, open, key, pageRules, axErrors }, problems));
    report.examples.push(...await arrangeExampleChecks(session, sessionId, base,
      { evaluate, open, key, pageRules }, problems));
    report.keyboard.push(...await richTextFieldChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules }, problems));
    report.keyboard.push(...await compactControlChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules }, problems));
    report.keyboard.push(...await serviceStatusChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await comparisonChecks(session, sessionId, base, MODES, { evaluate, open, pageRules, axErrors }, problems));
    report.keyboard.push(...await stepListChecks(session, sessionId, base, MODES, { evaluate, open, pageRules, axErrors }, problems));
    report.examples.push(...await freshnessChecks(session, sessionId, base, { evaluate, open, pageRules, axErrors }, problems));
    report.keyboard.push(...await pageWidthChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await (await import('../tests/browser/services.js')).servicesExampleChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await groupedSourceChecks(session, sessionId, base, MODES,
      { evaluate, open, key, axErrors }, problems));
    report.keyboard.push(...await tableWidthChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await tableRowsChecks(session, sessionId, base, MODES, { evaluate, open, pageRules, axErrors }, problems));
    report.examples.push(...await newsletterExampleChecks(session, sessionId, base, MODES, { evaluate, open, pageRules }, problems));
    report.keyboard.push(...await rangeExampleChecks(session, sessionId, base, MODES, { evaluate, open, key }, problems));
    report.keyboard.push(...await typedFieldChecks(session, sessionId, base, MODES, { evaluate, open, key }, problems));
    report.keyboard.push(...await compactFieldChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await questionChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules, axErrors }, problems));
    report.keyboard.push(...await fieldGroupChecks(session, sessionId, base, MODES, { evaluate, open, key }, problems));
    report.keyboard.push(...await selectExampleChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules }, problems));
    report.keyboard.push(...await multiChoiceExampleChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules }, problems));
    report.keyboard.push(...await bookingExampleChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules }, problems));
    report.keyboard.push(...await colorExampleChecks(session, sessionId, base, MODES, { evaluate, open, key, pageRules }, problems));
    report.examples.push(...await contactExampleChecks(session, sessionId, base, { evaluate, open }, problems));
    // The fixture of decision 0006 has one defect of each kind. The generic rules must find each one.
    await open(session, sessionId, `${base}/tests/browser/rules.html`);
    for (let i = 0; i < 100 && !await evaluate(session, sessionId, 'window.muRulesReady === true'); i += 1) await sleep(50);
    const [names, markup, targets] = await pageRules(session, sessionId, 'tests/browser/rules.html');
    const found = markup.detail.split('; ');
    const wanted = ['document: the id twice shows 2 times', 'document: input refers to the missing id nowhere',
      'document: the role bogus is not known', 'document: aria-live="loud"', 'document: aria-modal="yes"',
      'document: aria-multiselectable="yes"', 'document: tabindex="3"', 'div: label refers to the missing id missing'];
    report.examples.push({ page: 'tests/browser/rules.html', step: 'the generic rules find each defect of the fixture',
      ok: !names.ok && names.detail === 'button' && !markup.ok && found.length === wanted.length && wanted.every((item) => found.includes(item))
        && !targets.ok && targets.detail === 'div: button Go is 20 by 20',
      detail: `${names.detail} | ${markup.detail} | ${targets.detail}` });
    // The guide pages of docs/guides/. tests/browser/guides.mjs gives the expected results.
    const guides = await guideChecks(session, sessionId, base, { evaluate, open, sleep, pageRules },
      { path: IMAGE_REDIRECT_PATH, origin: imageOrigin, counts: () => ({ redirects, imageRequests }) });
    report.examples.push(...guides.steps);
    report.accessibility.push(...guides.accessibility);
    if (process.env.MUGHAM_GALLERY_SHOTS) report.galleryScreenshots = guides.screenshots;
    // The index of the examples and the frame of each example page. tests/browser/examples-index.mjs gives the expected results.
    report.examples.push(...await exampleIndexChecks(session, sessionId, base, { evaluate, open, sleep, pythonServer, key, touchTargetProblems }));
    report.examples.push(...await threadExample(session, sessionId, report));
    report.examples.push(...await offlineExample(session, sessionId, base));
    report.examples.push(...await membershipFlow(session, sessionId, base));
    report.examples.push(...await budgetExampleChecks(session, sessionId, base, { evaluate, open, sleep, key }));
    report.examples.push(...await reviewQueueChecks(session, sessionId, base, { evaluate, open, sleep }));
    report.examples.push(...await snapshotChecks(session, sessionId, base, { evaluate, open, sleep }));
    report.examples.push(...await uploadExample(session, sessionId, report));
    report.examples.push(...await queueExample(session, sessionId, report, problems));
    report.examples.push(...await updateChecks(session, base, { evaluate, newPage, open, sleep }));
    await session.send('Page.bringToFront', {}, sessionId);
    report.examples.push(...await appPages(session, sessionId, report));
    report.examples.push(...await coverSteps(session, sessionId));
    for (const item of report.accessibility) if (!item.ok) report.errors.push(`accessibility: ${item.where}: no ${item.role} named ${item.name}`);
    for (const step of [...report.keyboard, ...report.examples]) if (!step.ok) report.errors.push(`${step.page}: ${step.step}: ${step.detail}`);
    for (const problem of problems) report.errors.push('page error: ' + problem);
  } catch (error) {
    report.errors.push(String(error.message || error));
  } finally {
    if (chrome) chrome.kill();
    server?.close();
    imageServer?.close();
    await sleep(200);
    if (profile) rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    if (uploadFolder) rmSync(uploadFolder, { recursive: true, force: true });
  }
  report.passed = report.errors.length === 0;
  // Exit only after the report is written. A pipe can take less than the full report at one time.
  process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
}

// Run the check only when Node runs this file. tools/screenshots.mjs imports the helpers.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
