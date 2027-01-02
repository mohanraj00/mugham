// Run the action cases of the conformance set that need an element (conformance/README.md, "Action cases").
// The expected results are in the set. tools/browser_check.mjs reads window.muChecks.
import elements from '../../conformance/v1/action/elements.json' with { type: 'json' };
import receipts from '../../conformance/v1/action/receipts.json' with { type: 'json' };
import { elementSteps, trace } from '../../conformance/action.js';
import { define } from '../../src/components/index.js';
import { CATALOG } from '../../src/render/catalog.js';

define();

const stage = document.getElementById('stage');
// An action button must agree with the action path, so it also runs the cases that have no fill.
const button = (item) => ({ ...item, binding: { ...item.binding, label: 'Renew' },
  fill: { component: 'action-button', version: CATALOG['action-button'].version, data: { label: 'Renew' } } });
// Compare two JSON values. The order of the keys of an object does not count.
const ordered = (value) => JSON.stringify(value, (key, item) => (item !== null && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([one], [two]) => (one < two ? -1 : 1))) : item));
const results = [...elements.cases, ...receipts.cases.map(button)].map((item) => {
  const node = stage.appendChild(document.createElement('mu-' + item.fill.component));
  let found;
  try {
    found = ordered(trace(item.events, elementSteps(node, item)));
  } catch (error) {
    found = String(error);
  }
  node.remove();
  return { name: 'action case: ' + item.name, ok: found === ordered(item.expected), detail: found };
});
// The cases leave no element. The shared runner checks this button.
const target = document.createElement('mu-button');
target.fill = { component: 'button', version: '1.0.0', data: { label: 'Keyboard target' } };
let presses = 0;
target.addEventListener('mu-press', () => { presses += 1; });
document.getElementById('keyboard').append(target);
window.muPresses = () => presses;
window.muChecks = { mode: new URLSearchParams(location.search).get('mode') || 'light', results };
