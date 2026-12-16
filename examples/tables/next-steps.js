// The next steps of a synthetic chess club at a library desk (mohanraj00/mugham#350). The list comes from a plain JSON
// file, so a ranking library or a rule can write it. The page declares each step, and the fill only names the steps
// in their order. After each receipt, the page sends a new list: the open steps first, then the done steps.
import { define } from '../../src/components/index.js';
import { define as defineStepList } from '../../src/components/step-list.js';
import { fill, onAction } from '../../src/kit.js';
import STEPS from './next-steps.json' with { type: 'json' };

define();
defineStepList();
const ACTOR = { type: 'system', id: 'library-desk', name: 'Library desk' };
const steps = structuredClone(STEPS.steps);
const list = document.createElement('mu-step-list');
list.actor = ACTOR;

function show() {
  list.declaration = { empty: STEPS.empty, steps };
  const open = steps.filter(({ state }) => state !== 'done');
  const shown = open.length ? [...open, ...steps.filter(({ state }) => state === 'done')] : [];
  list.fill = { ...fill('step-list', { label: STEPS.label, steps: shown.map(({ id }) => id) }), slots: { authorship: ACTOR } };
}

// The synthetic service accepts each action. The page changes the state of the step after the receipt.
const STEP_OF = Object.fromEntries(steps.map((step) => [step.action.tool, step]));
onAction(list, async (tool) => {
  setTimeout(() => {
    STEP_OF[tool].state = 'done';
    show();
  });
  return { ok: true, message: 'The desk saved the step.' };
});

show();
document.getElementById('main').append(list);
