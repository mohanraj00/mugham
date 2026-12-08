import { bindSource, brief, checkFill, correction, createKit, fill, onAction, surface, validateCompose } from '../../src/kit.js';
// Internal modules supply structured Arrange errors, operation keys and preview diagnostics.
import { diagnostic } from '../../src/render/diagnostics.js';
import { arrangeDiagnostics, operationOf } from '../../src/render/arrange.js';
import { CONTRACTS } from '../../src/render/registry.js';
import { products } from './products.js';

export const MAX_OUTPUT = 16_384;
export const PROMPT_LIMIT = 16_000;
const DECLINE = 'Request unavailable';
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function promptPolicy(product) {
  const { regions, compose, fixed, actions, sources } = product.surface;
  return {
    fill: { component: product.fill },
    arrange: { regions },
    compose: { areas: compose, fixed },
    actions: Object.fromEntries(Object.entries(actions).map(([name, { label, description, confirm }]) =>
      [name, { label, description, confirm }])),
    sources: Object.fromEntries(Object.entries(sources).map(([name, columns]) =>
      [name, product.sources[name].columns.filter((column) => columns.includes(column.name))])),
  };
}

export function systemPrompt(product) {
  const { title, surface: { regions, compose, actions, values } } = product;
  const components = [...new Set([product.fill, ...regions.flatMap(({ allow }) => allow), ...compose.flatMap(({ allow }) => allow)])];
  const actionLabels = Object.values(actions).map(({ label }) => label);
  const labels = actionLabels.length ? { 'action-button': actionLabels } : {};
  const contractBrief = brief(components, { labels, values, bound: compose[0].bound });
  return [
    `You write screen data for the ${title}.`,
    `Give one JSON object. Keep the JSON below ${PROMPT_LIMIT} characters. Omit Markdown fences. Give plain text in text fields. Do not give markup, style, or code.`,
    'Use only the Facts below for instructions and definitions. Decline a request for instructions or a definition that the Facts do not support.',
    'Use the first level below that can answer the question.',
    `Fill: For a definition or a decline in the note, give one ${product.fill} fill with component, version, and data.`,
    'Arrange: For instructions or a bound button, give an object with arrange (the region name) and items (a list of fills).',
    ...(product.regionLabels ? ['Choose the region for the request from the policy. Update only that region.'] : []),
    'Compose: To show bound rows or a new layout, give { "compose": "<area>", "root": <node> }. A node is a fill. Only layout parts have children. Give one child for each tab in tab order. Use selected to set the first tab that shows.',
    'Omit slots. The page gives the actor. Use only the components, placements, and limits of the policy. Leave fixed regions in place.',
    ...(actionLabels.length ? ['Give an action id in action on an action button. Copy its label and description. Omit icon and display. Use the action once. Never give a tool name or arguments. Never say that an action is complete before a receipt.'] : []),
    ...(Object.values(actions).some(({ confirm }) => confirm) ? ['The page owns the confirm step. Omit confirm from the output.'] : []),
    ...(values ? ['Use fact.value bindings only in Compose. Give the bind object and omit the fact label.'] : []),
    `In Compose, give source and declared columns instead of inline data for these components: ${product.sourceOnly.join(', ')}.`,
    'Use only literal view settings. Do not guess rows, values, or access. Use a follow-up only if the policy gives its binding.',
    `If the facts, policy, and bindings give no way to answer the request, give a Fill with the title "${DECLINE}" and a short reason in summary. If no fact gives the reason, use this summary: "${product.noAnswer}"`,
    ...(product.keepDefault ? ['For a request to keep the default view, give this exact Fill:', JSON.stringify(fill(product.fill, product.defaultFill))] : []),
    'Use these page instructions if the contract brief gives a more general option.',
    '',
    'Facts',
    ...product.facts.map((fact) => `- ${fact}`),
    '',
    'Surface policy',
    JSON.stringify(promptPolicy(product), null, 2),
    '',
    'Contract brief',
    contractBrief.trimEnd(),
  ].join('\n') + '\n';
}

function sourceErrors(node, sourceOnly, path = 'root') {
  if (sourceOnly.includes(node.component) && !Object.hasOwn(node.data, 'source')) {
    return [diagnostic(path + '.data', 'not-allowed-value', `the preview needs a bound source for ${node.component}`,
      { hint: 'Give source and omit inline data.' })];
  }
  return node.children?.flatMap((child, index) => sourceErrors(child, sourceOnly, `${path}.children[${index}]`)) ?? [];
}

export function checkOutput(text, product) {
  const problem = (path, code, detail, hint) => ({ errors: [diagnostic(path, code, detail, { hint })] });
  if (text.length > MAX_OUTPUT) {
    return problem('(output)', 'too-long', `give at most ${MAX_OUTPUT} UTF-16 code units`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return problem('(output)', 'invalid-format', 'give one JSON object', 'Give one JSON object with no Markdown fences.');
  }
  if (!isObject(value)) return problem('(output)', 'type-mismatch', 'give one JSON object');
  const declaration = product.surface;
  if (Object.hasOwn(value, 'compose')) {
    const errors = validateCompose(value, declaration);
    return { level: 'compose', value, errors: errors.length ? errors : sourceErrors(value.root, product.sourceOnly) };
  }
  if (Object.hasOwn(value, 'arrange')) return { level: 'arrange', value, errors: arrangeDiagnostics(value, declaration, CONTRACTS) };
  if (value.component !== product.fill) {
    return problem('component', 'not-allowed-value', `Fill permits only ${product.fill}`, `Use ${product.fill}.`);
  }
  if (Object.hasOwn(value, 'slots')) return problem('slots', 'not-allowed-value', 'the page gives the slots', 'Omit slots.');
  if (isObject(value.data) && Object.hasOwn(value.data, 'follow_up')) {
    return problem('data.follow_up', 'not-allowed-value', 'the page binds no follow-up', 'Omit follow_up.');
  }
  const { slots } = createKit({ actor: declaration.actor }).outer(product.fill, value.data);
  const checked = { ...value, ...(slots ? { slots } : {}) };
  return { level: 'fill', value: checked, errors: checkFill(checked) };
}

function block(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function previewPlaces(root, product) {
  for (const [name, text] of Object.entries(product.fixed)) {
    const note = block('p', text);
    note.dataset.muFixed = name;
    root.append(note);
  }
  const group = (names = []) => {
    const section = document.createElement('div');
    for (const { name } of names) {
      const place = document.createElement('div');
      place.dataset.muRegion = name;
      if (product.regionLabels?.[name]) section.append(block('h3', product.regionLabels[name]));
      section.append(place);
    }
    section.hidden = true;
    root.append(section);
    return section;
  };
  const fill = group();
  fill.hidden = false;
  return { fill, arrange: group(product.surface.regions), compose: group(product.surface.compose) };
}

async function start(product) {
  const { define } = await import('../../src/components/index.js');
  define();
  const get = (id) => document.getElementById(id);
  document.title = `${product.title} | Prompt cookbook`;
  get('title').textContent = product.title;
  const preview = get('preview');
  const places = previewPlaces(preview, product);
  const { surface: declaration } = product;
  const kit = createKit({ actor: declaration.actor });
  const note = kit.mount(product.fill, product.defaultFill, { parent: places.fill });
  for (const [name, spec] of Object.entries(product.sources)) {
    const { errors } = bindSource(preview, name, spec);
    if (errors.length) throw new TypeError(errors.join('\n'));
  }
  const desk = surface(preview, declaration);
  const receipts = new Map(Object.entries(product.receipts).map(([name, message]) => {
    const { tool, arguments: args } = declaration.actions[name];
    return [operationOf(tool, args), message];
  }));
  onAction(preview, (tool, args, id) => {
    const message = receipts.get(operationOf(tool, args));
    return message ? { ok: true, id, message } : { ok: false, id, message: 'This action is unavailable.' };
  });

  const samples = get('samples');
  const input = get('model-output');
  input.maxLength = MAX_OUTPUT;
  get('output-limit').textContent = `Limit ${MAX_OUTPUT.toLocaleString('en')} UTF-16 code units.`;
  product.samples.forEach(({ id, question, label }) => {
    const option = block('option', label ? `${question} (${label})` : question);
    option.value = id;
    samples.append(option);
  });
  get('load-sample').addEventListener('click', () => {
    input.value = product.samples[samples.selectedIndex].output;
    input.focus();
  });

  const status = get('result');
  const refusal = get('refusal');
  const details = get('errors');
  const message = get('correction');
  const show = (errors, level) => {
    const hint = correction(errors);
    status.textContent = errors.length ? 'Output refused. The preview stays in place.' : `Preview updated. ${level}.`;
    refusal.hidden = !errors.length;
    details.replaceChildren(...errors.map(({ code, message: detail }) => block('li', `[${code}] ${detail}`)));
    message.textContent = hint;
    get('correction-section').hidden = !hint;
  };

  get('render-answer').addEventListener('click', () => {
    const { level, value, errors } = checkOutput(input.value, product);
    if (errors.length) return show(errors, level);
    if (level === 'compose') errors.push(...desk.compose(value));
    if (level === 'arrange') {
      errors.push(...desk.arrange(value).map((message) => {
        const code = message.startsWith('items[') ? 'not-allowed-value' : 'page-state';
        return diagnostic('(arrange)', code, '', { message });
      }));
    }
    if (level === 'fill') note.fill = value;
    if (!errors.length) {
      for (const [name, place] of Object.entries(places)) place.hidden = name !== level;
    }
    show(errors, level);
  });
  get('workbench').hidden = false;
}

if (typeof document !== 'undefined') {
  const name = new URL(location.href).searchParams.get('product') ?? Object.keys(products)[0];
  if (Object.hasOwn(products, name)) {
    await start(products[name]);
  } else {
    document.getElementById('title').textContent = 'Product unavailable';
  }
}
