// The guided tour of the examples (#288). It shows the steps of tour.json in order. Each step has a short text, the
// live example, the fill that made it, and links to the guide and the contract. The query ?step=<id> selects a
// step. Each name, each text and each fill goes into the page as text.
import TOUR from './tour.json' with { type: 'json' };
import LIST from '../examples.json' with { type: 'json' };
import DOCS from '../docs.json' with { type: 'json' };

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const EXAMPLES = new Map(LIST.groups.flatMap((group) => group.examples.map((example) => [example.path, example])));
const steps = TOUR.steps;
const wanted = new URLSearchParams(location.search).get('step');
const index = Math.max(0, steps.findIndex((step) => step.id === wanted));
const step = steps[index];
const example = EXAMPLES.get(step.page);
const href = (id) => `?step=${encodeURIComponent(id)}`;

const list = document.getElementById('steps');
steps.forEach((item, position) => {
  const link = el('a', { href: href(item.id) }, item.title);
  if (position === index) link.setAttribute('aria-current', 'step');
  list.append(el('li', {}, link));
});

const section = document.getElementById('step');
section.append(
  el('p', { className: 'tour-count' }, `Step ${index + 1} of ${steps.length}`),
  el('h2', { id: 'step-title' }, step.title),
  el('p', {}, step.text),
);
if (example?.needs) {
  section.append(el('p', { className: 'tour-needs' }, 'This example reads a fixture API. ', el('code', {}, 'python3 tools/serve.py'),
    ' starts it on the first request.'));
}
section.append(el('iframe', { className: 'tour-live', src: '../' + step.page, title: 'Live example: ' + (example?.name ?? step.title) }));

// A step gives its own fill, or it shows the sample of its component.
const sample = step.sample ?? DOCS.components[step.component]?.sample;
if (sample) {
  const summary = step.component ? `The fill of the ${step.component} component` : `The ${step.id} fill of this step`;
  section.append(el('details', { className: 'tour-fill' }, el('summary', {}, summary),
    el('pre', {}, el('code', {}, JSON.stringify(sample, null, 2)))));
}

const guide = DOCS.guides[step.guide];
const links = el('ul', { className: 'tour-links' },
  el('li', {}, el('a', { href: '../' + step.page }, 'Open the example on its own page')));
if (guide) links.append(el('li', {}, el('a', { href: DOCS.repository + guide.path }, 'Guide: ' + guide.text)));
if (DOCS.components[step.component]) {
  links.append(el('li', {}, el('a', { href: `../../catalog/${step.component}.json` }, `Contract: ${step.component}`)));
} else if (step.contract) {
  links.append(el('li', {}, el('a', { href: DOCS.repository + step.contract }, 'Contract: ' + step.contract.split('/').pop())));
}
section.append(links);

const nav = el('nav', { className: 'tour-next' });
nav.setAttribute('aria-label', 'Previous and next step');
if (index > 0) nav.append(el('a', { href: href(steps[index - 1].id), rel: 'prev' }, 'Previous: ' + steps[index - 1].title));
if (index < steps.length - 1) nav.append(el('a', { href: href(steps[index + 1].id), rel: 'next' }, 'Next: ' + steps[index + 1].title));
section.append(nav);
document.title = `Mugham tour: ${step.title}`;
