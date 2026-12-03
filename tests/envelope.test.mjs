// The envelope reader gives the expected result for each conformance case in conformance/v1/envelope/.
// Each result agrees with docs/contracts/envelope-v1.schema.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { schemaErrors } from '../src/render/validate.js';
import { createReader, readEnvelope, readStream, FALLBACK_TEXT, FILL_FORMAT } from '../src/envelope/envelope.js';

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const SCHEMA = load('../docs/contracts/envelope-v1.schema.json');
const CONTRACT = load('../catalog/schema/contract.schema.json');
const ENVELOPES = load('../conformance/v1/envelope/envelopes.json');
const STREAMS = load('../conformance/v1/envelope/streams.json');
const EVENT = { $ref: '#/$defs/event' };
const READ_TYPES = ['RUN_STARTED', 'RUN_FINISHED', 'RUN_ERROR', 'TEXT_MESSAGE_START', 'TEXT_MESSAGE_CONTENT',
  'TEXT_MESSAGE_END', 'ACTIVITY_SNAPSHOT'];

const envelopeErrors = (value) => schemaErrors(value, SCHEMA, SCHEMA, '', '(envelope)');

test('the history actor check requires a valid actor with the same type and id', () => {
  const head = { envelope: 1, agui: '1.0', messageId: 'm-1' };
  const actor = { type: 'agent', id: 'agent-plan', name: 'Planner' };
  const value = { ...head, actor, state: 'final', parts: [{ type: 'text', text: 'A plan.' }] };
  const read = (actorFor) => readEnvelope(value, undefined, { actorFor });
  assert.deepEqual(readEnvelope({ ...value, actorFor: () => undefined }), value);
  assert.deepEqual(read(undefined), value);
  assert.deepEqual(read(null), value);
  assert.deepEqual(read((message) => {
    assert.deepEqual(message, value);
    message.parts[0].text = 'A different plan.';
    message.actor.type = 'human';
    return { ...actor, name: 'A different name' };
  }), value);
  for (const actorFor of [
    () => undefined,
    () => ({ ...actor, name: '' }),
    () => ({ ...actor, type: 'human' }),
    () => ({ ...actor, id: 'agent-other' }),
    () => { throw new Error('A private error.'); },
    'agent-plan',
  ]) {
    const result = read(actorFor);
    assert.deepEqual(result, { ...head, state: 'refused', errors: ['Actor check failed.'] });
    assert.deepEqual(envelopeErrors(result), []);
  }
  const refused = { ...head, state: 'refused', errors: ['A prior refusal.'] };
  assert.deepEqual(readEnvelope(refused, undefined, { actorFor: () => assert.fail('a prior refusal needs no check') }), refused);
});

// Decision 0010: the page can require the actor check. With the setting on and no hook, each check fails.
test('the setting requireActor refuses an envelope that has no actor check (#234)', () => {
  const head = { envelope: 1, agui: '1.0', threadId: 't-1', messageId: 'm-1' };
  const actor = { type: 'human', id: 'person-1' };
  const value = { ...head, actor, state: 'final', parts: [{ type: 'text', text: 'Yes.' }] };
  const failed = { ...head, state: 'refused', errors: ['Actor check failed.'] };
  // The default and each off value work as in release 1.0.0.
  for (const options of [undefined, {}, { requireActor: undefined }, { requireActor: null }, { requireActor: false },
    { requireActor: false, actorFor: null }]) {
    assert.deepEqual(readEnvelope(value, undefined, options), value);
  }
  // Each other value turns the setting on, so a value of a wrong type fails closed.
  for (const requireActor of [true, 'no', 'false', 0, '', 1, {}]) {
    for (const actorFor of [undefined, null]) {
      const result = readEnvelope(value, undefined, { requireActor, actorFor });
      assert.deepEqual(result, failed);
      assert.deepEqual(envelopeErrors(result), []);
    }
  }
  // With a hook, the rules of the hook do not change.
  assert.deepEqual(readEnvelope(value, undefined, { requireActor: true, actorFor: () => actor }), value);
  assert.deepEqual(readEnvelope(value, undefined, { requireActor: true, actorFor: () => ({ ...actor, type: 'agent' }) }), failed);
  assert.deepEqual(readEnvelope(value, undefined, { requireActor: true, actorFor: 'person-1' }), failed);
  // An envelope with a different error keeps that error. A refused envelope needs no check.
  assert.deepEqual(readEnvelope({ ...value, actor: undefined }, undefined, { requireActor: true }),
    { ...head, state: 'refused', errors: ['actor: a required field is missing'] });
  const refused = { ...head, state: 'refused', errors: ['A prior refusal.'] };
  assert.deepEqual(readEnvelope(refused, undefined, { requireActor: true }), refused);
});

test('the setting requireActor refuses each message of a stream that has no actor check (#234)', () => {
  const person = { type: 'human', id: 'person-1' };
  const metadata = { mugham: { actor: person } };
  const events = [
    { type: 'RUN_STARTED', threadId: 't-1', runId: 'r-1' },
    { type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'user', metadata },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'I am a person.' },
    { type: 'TEXT_MESSAGE_END', messageId: 'm-1' },
    { type: 'ACTIVITY_SNAPSHOT', activityType: 'mugham.fill', messageId: 'm-2', metadata, content: {} },
    { type: 'RUN_FINISHED', threadId: 't-1', runId: 'r-1' },
  ];
  const read = (options) => {
    const reader = createReader();
    for (const event of events) reader.push(event, options);
    return reader.result();
  };
  // The default and the off value work as in release 1.0.0.
  for (const options of [undefined, {}, { requireActor: false }]) {
    const { messages, ignored, errors } = read(options);
    assert.deepEqual(messages.map((message) => [message.state, message.actor]), [['final', person], ['final', person]]);
    assert.deepEqual(messages[0].parts, [{ type: 'text', text: 'I am a person.' }]);
    assert.deepEqual([ignored, errors], [0, []]);
  }
  for (const requireActor of [true, 'no', 0]) {
    const { runs, messages, ignored, errors } = read({ requireActor });
    const head = { envelope: 1, agui: '1.0', threadId: 't-1', runId: 'r-1' };
    assert.deepEqual(messages, ['m-1', 'm-2'].map((messageId) => ({
      ...head, messageId, state: 'refused', errors: ['Actor check failed.'],
    })));
    // The reader ignores the content event and the end event of the refused message.
    assert.deepEqual([runs[0].state, ignored, errors], ['finished', 2, []]);
  }
  // With a hook, the rules of the hook do not change.
  const checked = read({ requireActor: true, actorFor: () => person });
  assert.deepEqual(checked.messages.map((message) => message.state), ['final', 'final']);
});

test('the setting requireActor stops each later event of an open message that has no actor check (#234)', () => {
  const reader = createReader();
  const person = { type: 'human', id: 'person-1' };
  const strict = { requireActor: true };
  reader.push({ type: 'RUN_STARTED', threadId: 't-1', runId: 'r-1' });
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', metadata: { mugham: { actor: person } } });
  reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'Yes.' });
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: ' Other text.' }, strict), true);
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-1' }, strict), true);
  assert.equal(reader.push({ type: 'RUN_ERROR', message: 'The run stopped.' }, strict), true);
  const { runs, messages, errors } = reader.result();
  assert.equal(runs[0].state, 'error');
  assert.deepEqual(messages[0], {
    envelope: 1, agui: '1.0', threadId: 't-1', runId: 'r-1', messageId: 'm-1', actor: person, state: 'partial',
    parts: [{ type: 'text', text: 'Yes.' }],
  });
  assert.deepEqual(errors, ['events[3]: the actor check failed', 'events[4]: the actor check failed',
    'events[5]: the actor check failed for a message of the run']);
});

test('the stream actor check refuses a text start and a replacement snapshot', () => {
  const reader = createReader();
  const actor = { type: 'agent', id: 'agent-plan' };
  const metadata = { mugham: { actor } };
  const checked = [];
  const options = { actorFor: ({ messageId, role }) => {
    checked.push([messageId, role]);
    return messageId === 'm-1' ? { ...actor, type: 'human' } : actor;
  } };
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', metadata, role: 'assistant', actorFor: () => actor }, options);
  reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'A plan.' }, options);
  reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-1' }, options);
  const snapshot = { type: 'ACTIVITY_SNAPSHOT', activityType: 'mugham.fill', messageId: 'm-2', metadata, content: {} };
  reader.push(snapshot, options);
  assert.equal(reader.result().messages[1].state, 'final');
  reader.push(snapshot, { actorFor: () => { throw new Error('A private error.'); } });
  reader.push(snapshot, options);
  const result = reader.result();
  assert.deepEqual(checked, [['m-1', 'assistant'], ['m-2', 'activity']]);
  assert.equal(result.ignored, 3);
  assert.deepEqual(result.messages, ['m-1', 'm-2'].map((messageId) => ({
    envelope: 1, agui: '1.0', messageId, state: 'refused', errors: ['Actor check failed.'],
  })));
});

test('the stream actor check refuses a content or end event of a different actor (#237)', () => {
  const reader = createReader();
  const person = { type: 'human', id: 'person-1' };
  const agent = { type: 'agent', id: 'agent-plan' };
  const as = (actor) => ({ actorFor: () => actor });
  const failed = (at) => `events[${at}]: the actor check failed`;
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', metadata: { mugham: { actor: person } } },
    as(person)), true);
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'Yes.' }, as(person)), true);
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: ' Other text.' }, as(agent)), true);
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-1' }, as(agent)), true);
  reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: ' More.' },
    { actorFor: () => { throw new Error('A private error.'); } });
  let result = reader.result();
  assert.deepEqual(result.errors, [failed(2), failed(3), failed(4)]);
  assert.deepEqual(result.messages[0], {
    envelope: 1, agui: '1.0', messageId: 'm-1', actor: person, state: 'partial', parts: [{ type: 'text', text: 'Yes.' }],
  });
  reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-1' }, as(person));
  result = reader.result();
  assert.equal(result.messages[0].state, 'final');
  assert.deepEqual(result.messages[0].parts, [{ type: 'text', text: 'Yes.' }]);
  assert.equal(result.errors.length, 3);
});

test('the stream actor check keeps a run error out of a message of a different actor (#237)', () => {
  const reader = createReader();
  const person = { type: 'human', id: 'person-1' };
  const agent = { type: 'agent', id: 'agent-plan' };
  const options = { actorFor: () => agent };
  reader.push({ type: 'RUN_STARTED', threadId: 't-1', runId: 'r-1' }, options);
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', metadata: { mugham: { actor: person } } },
    { actorFor: () => person });
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-2', metadata: { mugham: { actor: agent } } }, options);
  reader.push({ type: 'RUN_ERROR', message: 'The run stopped.' }, options);
  const { runs, messages, errors } = reader.result();
  assert.equal(runs[0].state, 'error');
  assert.deepEqual(messages[0].parts, [{ type: 'text', text: '' }]);
  assert.equal(messages[0].state, 'partial');
  assert.deepEqual(messages[1].parts, [{ type: 'text', text: '' }, { type: 'status', state: 'error', text: 'The run stopped.' }]);
  assert.deepEqual(errors, ['events[3]: the actor check failed for a message of the run']);
});

test('the stream actor check of a delta takes no parts and comes after the checks of the event (#237)', () => {
  const reader = createReader();
  const person = { type: 'human', id: 'person-1' };
  const inputs = [];
  const options = { actorFor: (message) => {
    inputs.push(message);
    return person;
  } };
  const text = 'a'.repeat(100000);
  for (let i = 0; i < 10; i += 1) {
    reader.push({ type: 'TEXT_MESSAGE_START', messageId: `m-${i}`, metadata: { mugham: { actor: person } } }, options);
    reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: `m-${i}`, delta: text }, options);
  }
  // Each start and each delta calls the hook one time. The hook of a delta takes no parts.
  assert.equal(inputs.length, 20);
  for (const input of inputs.filter((_, at) => at % 2 === 1)) {
    assert.equal(Object.hasOwn(input, 'parts'), false);
    assert.deepEqual(input.actor, person);
  }
  // The data of the stream is full. A refused delta and an empty delta do not call the hook.
  reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-0', delta: 'b' }, options);
  reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-0', delta: '' }, options);
  assert.equal(inputs.length, 20);
  const { messages, errors } = reader.result();
  assert.equal(messages[0].parts[0].text, text);
  assert.deepEqual(errors, ['events[20].delta: the stream has 1000000 characters of data',
    'events[21].delta: must be a text of 1 character minimum']);
});

test('a run error gives a change when the error list of the stream is full (#237)', () => {
  const reader = createReader();
  const person = { type: 'human', id: 'person-1' };
  const agent = { type: 'agent', id: 'agent-plan' };
  reader.push({ type: 'RUN_STARTED', threadId: 't-1', runId: 'r-1' });
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', metadata: { mugham: { actor: person } } });
  for (let i = 0; i < 100; i += 1) reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'none' });
  assert.equal(reader.result().errors.length, 100);
  assert.equal(reader.push({ type: 'RUN_ERROR', message: 'The run stopped.' }, { actorFor: () => agent }), true);
  const { runs, messages, errors } = reader.result();
  assert.equal(runs[0].state, 'error');
  assert.deepEqual(messages[0].parts, [{ type: 'text', text: '' }]);
  assert.equal(errors.length, 100);
});

test('the fallback text of the vectors is the text of the kit', () => {
  assert.equal(ENVELOPES.fallback, FALLBACK_TEXT);
});

test('the envelope schema and the reader use the fill format of the catalog', () => {
  assert.equal(FILL_FORMAT, CONTRACT.properties.format.const);
  assert.equal(SCHEMA.$defs.componentPart.properties.format.const, FILL_FORMAT);
  assert.equal(SCHEMA.$defs.ACTIVITY_SNAPSHOT.properties.content.properties.format.const, FILL_FORMAT);
});

for (const item of ENVELOPES.cases) {
  test(`envelope: ${item.name}`, () => {
    const before = JSON.stringify(item.envelope);
    const result = readEnvelope(item.envelope, undefined, item.options);
    assert.deepEqual(result, item.result);
    assert.equal(JSON.stringify(item.envelope), before, 'the reader must not change the envelope');
    assert.equal(envelopeErrors(item.envelope).length === 0, item.schema, 'the schema result of the input');
    assert.deepEqual(envelopeErrors(result), [], 'the result must agree with the schema');
  });
}

for (const item of STREAMS.cases) {
  test(`stream: ${item.name}`, () => {
    const before = JSON.stringify(item.events);
    const result = readStream(item.events);
    assert.deepEqual(result, item.expected);
    assert.equal(JSON.stringify(item.events), before, 'the reader must not change the events');
    for (const message of result.messages) assert.deepEqual(envelopeErrors(message), [], message.messageId);
  });
}

test('each event of the thread case agrees with the event schema', () => {
  const thread = STREAMS.cases.find((item) => item.name === 'two people and two agents in one thread');
  for (const event of thread.events) assert.deepEqual(schemaErrors(event, EVENT, SCHEMA, '', '(event)'), [], event.type);
  assert.deepEqual(new Set(thread.events.map((event) => event.type)), new Set(READ_TYPES.filter((type) => type !== 'RUN_ERROR')));
});

test('the event schema refuses an event with no actor and a snapshot of a different activity', () => {
  const start = { type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'assistant' };
  const other = { type: 'ACTIVITY_SNAPSHOT', messageId: 'm-1', activityType: 'other.progress', content: {},
    metadata: { mugham: { actor: { type: 'agent', id: 'agent-plan' } } } };
  assert.notDeepEqual(schemaErrors(start, EVENT, SCHEMA, '', '(event)'), []);
  assert.notDeepEqual(schemaErrors(other, EVENT, SCHEMA, '', '(event)'), []);
});

test('the reader shows each step of a stream with the honest state', () => {
  const reader = createReader();
  const actor = { type: 'agent', id: 'agent-plan' };
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'assistant', metadata: { mugham: { actor } } });
  reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'Half' });
  const middle = reader.result();
  assert.equal(middle.messages[0].state, 'partial');
  assert.equal(middle.messages[0].parts[0].text, 'Half');
  middle.messages[0].state = 'final';
  assert.equal(reader.result().messages[0].state, 'partial', 'a result is a copy');
  reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-1' });
  assert.equal(reader.result().messages[0].state, 'final');
});

test('the reader keeps the refused component name for display', () => {
  const reader = createReader();
  const metadata = { mugham: { actor: { type: 'agent', id: 'agent-plan' } } };
  const snapshot = (component, format, data = { text: 'Note' }, replace = true) => ({
    type: 'ACTIVITY_SNAPSHOT', activityType: 'mugham.fill', messageId: 'm-1', metadata, replace,
    content: { format, fill: { component, version: '1.0.0', data } },
  });
  reader.push(snapshot('text', 1));
  assert.equal(reader.refusedComponent('m-1'), 'text');
  assert.deepEqual(reader.result().messages[0].parts, [{ type: 'refusal', errors: ['content.format: must be 2'] }]);
  reader.push(snapshot('button', 1, {}, false));
  assert.equal(reader.refusedComponent('m-1'), 'text');
  reader.push(snapshot('button', 1));
  assert.equal(reader.refusedComponent('m-1'), 'button');
  reader.push(snapshot('text', 2));
  assert.equal(reader.refusedComponent('m-1'), undefined);
});

test('a text longer than 100000 characters refuses the message', () => {
  const actor = { type: 'agent', id: 'agent-plan' };
  const result = readStream([
    { type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'assistant', metadata: { mugham: { actor } } },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'a'.repeat(99999) },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: '\u{1F600}' },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'b' },
    { type: 'TEXT_MESSAGE_END', messageId: 'm-1' },
  ]);
  assert.deepEqual(result.messages, [{ envelope: 1, agui: '1.0', messageId: 'm-1', state: 'refused',
    errors: ['text: more than 100000 characters'] }]);
  assert.equal(result.ignored, 1);
  assert.deepEqual(result.errors, []);
});

test('the actor never comes from the AG-UI role', () => {
  const result = readStream([{ type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'user', metadata: {} }]);
  assert.equal(result.messages[0].state, 'refused');
  assert.equal(result.messages[0].actor, undefined);
});

test('the stream keeps 100 errors at most', () => {
  const result = readStream(new Array(150).fill(null));
  assert.equal(result.errors.length, 100);
});

test('the stream keeps 1000 messages, 1000 runs and 1000000 characters of data at most', () => {
  const actor = { type: 'agent', id: 'agent-plan' };
  const start = (id) => ({ type: 'TEXT_MESSAGE_START', messageId: id, role: 'assistant', metadata: { mugham: { actor } } });
  const many = readStream(Array.from({ length: 1001 }, (_, i) => start(`m-${i}`)));
  assert.equal(many.messages.length, 1000);
  assert.deepEqual(many.errors, ['events[1000]: the stream has 1000 messages']);

  const runs = Array.from({ length: 1001 }, (_, i) => [{ type: 'RUN_STARTED', threadId: 't-1', runId: `r-${i}` },
    { type: 'RUN_FINISHED', threadId: 't-1', runId: `r-${i}` }]).flat();
  const longRuns = readStream(runs);
  assert.equal(longRuns.runs.length, 1000);
  assert.deepEqual(longRuns.errors, ['events[2000]: the stream has 1000 runs',
    'events[2001]: no active run has this threadId and runId']);

  const text = [];
  for (let i = 0; i < 11; i += 1) text.push(start(`m-${i}`), { type: 'TEXT_MESSAGE_CONTENT', messageId: `m-${i}`, delta: 'a'.repeat(100000) });
  const long = readStream(text);
  assert.equal(long.messages[9].parts[0].text.length, 100000);
  assert.equal(long.messages[10].parts[0].text, '');
  assert.deepEqual(long.errors, ['events[21].delta: the stream has 1000000 characters of data']);
});

test('repeated run errors with no run add no status part', () => {
  const actor = { type: 'agent', id: 'agent-plan' };
  const events = [{ type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'assistant', metadata: { mugham: { actor } } }];
  for (let i = 0; i < 200; i += 1) events.push({ type: 'RUN_ERROR', message: 'Failed' });
  const result = readStream(events);
  assert.deepEqual(result.messages[0].parts, [{ type: 'text', text: '' }]);
  assert.equal(result.errors.length, 100);
});

test('the fills of snapshots count in the data of the stream', () => {
  const actor = { type: 'agent', id: 'agent-plan' };
  const fill = { component: 'text', version: '1.0.0', data: { text: 'a'.repeat(10000) } };
  const snapshot = (id) => ({ type: 'ACTIVITY_SNAPSHOT', messageId: id, activityType: 'mugham.fill',
    content: { format: 2, fill }, metadata: { mugham: { actor } } });
  const fit = Math.floor(1000000 / JSON.stringify(fill).length);
  const full = readStream(Array.from({ length: fit + 1 }, (_, i) => snapshot(`m-${i}`)));
  assert.equal(full.messages.length, fit);
  assert.deepEqual(full.errors, [`events[${fit}].content: the stream has 1000000 characters of data`]);

  const replaced = readStream(Array.from({ length: fit + 50 }, () => snapshot('m-1')));
  assert.equal(replaced.messages.length, 1);
  assert.deepEqual(replaced.errors, []);
});

test('push tells if an event changed the state of the reader', () => {
  const reader = createReader();
  const actor = { type: 'agent', id: 'agent-plan' };
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', metadata: { mugham: { actor } } }), true);
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'Half' }), true);
  assert.equal(reader.push({ type: 'CUSTOM', name: 'x' }), false, 'an unknown event');
  assert.equal(reader.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'a-1', activityType: 'other' }), false, 'an ignored snapshot');
  assert.equal(reader.push('not an event'), true, 'a new stream error');
  for (let count = 1; count < 100; count += 1) reader.push('not an event');
  assert.equal(reader.result().errors.length, 100);
  assert.equal(reader.push('not an event'), false, 'an error after the error list is full');
  assert.equal(reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-1' }), true);
});

test('a snapshot with very many fill errors gives one refusal, and the reader reads the next event', () => {
  const actor = { type: 'agent', id: 'agent-plan' };
  // 100 lists of 50 items of 50 inline nodes that are not objects: 250000 errors in less than 1000000 characters.
  const paragraph = { component: 'rich-paragraph', version: '1.0.0', data: { content: Array(50).fill(0) } };
  const list = { component: 'rich-list', version: '1.0.0', data: { items: Array(50).fill(paragraph) } };
  const fill = { component: 'rich-text', version: '1.0.0', data: { blocks: Array(100).fill(list) }, slots: { authorship: actor } };
  assert.ok(JSON.stringify(fill).length < 1000000);
  const reader = createReader();
  reader.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'a-1', activityType: 'mugham.fill', content: { format: 2, fill },
    metadata: { mugham: { actor } } });
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'assistant', metadata: { mugham: { actor } } });
  const result = reader.result();
  assert.deepEqual(result.errors, []);
  assert.equal(result.messages.length, 2);
  assert.equal(result.messages[0].parts[0].type, 'refusal');
  assert.equal(result.messages[0].parts[0].errors.length, 20);
  assert.equal(result.messages[1].messageId, 'm-1');
});

test('the reader checks the stream data limit before it reads or copies a fill', () => {
  const actor = { type: 'agent', id: 'agent-plan' };
  let reads = 0;
  // A fill over the limit. The reader must not validate it, so no key of data is read.
  const data = new Proxy({ text: 'a'.repeat(1000000) }, { get(target, key) { reads += 1; return target[key]; } });
  const fill = { component: 'text', version: '1.0.0', data };
  const result = readStream([{ type: 'ACTIVITY_SNAPSHOT', messageId: 'a-1', activityType: 'mugham.fill',
    content: { format: 2, fill }, metadata: { mugham: { actor } } },
  { type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'assistant', metadata: { mugham: { actor } } }]);
  assert.deepEqual(result.errors, ['events[0].content: the stream has 1000000 characters of data']);
  assert.deepEqual(result.messages.map((message) => message.messageId), ['m-1']);
  assert.ok(reads <= 1, `the reader read the data ${reads} times`);
});

test('the reader refuses a very large string in a fill quickly, with no copy of the string', () => {
  const actor = { type: 'agent', id: 'agent-plan' };
  const event = (text) => ({ type: 'ACTIVITY_SNAPSHOT', messageId: 'a-1', activityType: 'mugham.fill',
    content: { format: 2, fill: { component: 'text', version: '1.0.0', data: { [text]: text } } }, metadata: { mugham: { actor } } });
  const large = '\u0000'.repeat(20000000);
  const start = performance.now();
  const result = readStream([event(large)]);
  const time = performance.now() - start;
  assert.deepEqual(result.errors, ['events[0].content: the stream has 1000000 characters of data']);
  assert.ok(time < 500, `the reader took ${Math.round(time)} ms`);
  // A string under the length bound with many escapes also goes over the limit, and the count stops there.
  const escaped = readStream([event('\u0000'.repeat(400000))]);
  assert.deepEqual(escaped.errors, ['events[0].content: the stream has 1000000 characters of data']);
});

test('the actor check hook gets the producer record, and a later event keeps it', () => {
  const actor = { type: 'agent', id: 'agent-help' };
  const producer = { label: 'local', model: { name: 'small-local', version: '1.2' }, lock: '7f3a' };
  const value = { envelope: 1, agui: '1.0', messageId: 'm-1', actor, producer, state: 'final', parts: [] };
  const seen = [];
  const actorFor = (message) => {
    seen.push(message.producer);
    return actor;
  };
  assert.deepEqual(readEnvelope(value, undefined, { actorFor }), value);
  const reader = createReader();
  reader.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-2', metadata: { mugham: { actor, producer } } }, { actorFor });
  reader.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-2', delta: 'Open at 10:00.' }, { actorFor });
  reader.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-2' }, { actorFor });
  assert.deepEqual(seen, [producer, producer, producer, producer]);
  const [message] = reader.result().messages;
  assert.deepEqual(message.producer, producer);
  assert.equal(message.state, 'final');
  assert.deepEqual(envelopeErrors(message), []);
  // The copy of the reader is not the object of the event.
  producer.label = 'remote';
  assert.equal(reader.result().messages[0].producer.label, 'local');
});
