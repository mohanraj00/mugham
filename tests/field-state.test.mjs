import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldState, fieldStateKey, localFieldState, pageFieldState } from '../src/components/field-state.js';

test('the field state has eight closed codes and fixed display keys', () => {
  assert.deepEqual(fieldStateKey, {
    base: null, proposed: 'field.state_proposed', changed: 'form.changed', invalid: 'field.state_invalid',
    pending: 'action.pending', stalled: 'action.pending', refused: 'action.not_done', stale: 'field.state_stale',
  });
  assert.equal(fieldState(), 'base');
  assert.equal(fieldState('base', 'proposed'), 'proposed');
  assert.equal(fieldState('base', 'stale'), 'stale');
  for (const page of ['base', 'proposed', 'stale']) {
    for (const local of ['changed', 'invalid', 'pending', 'stalled', 'refused']) {
      assert.equal(fieldState(local, page), local);
    }
  }
});

test('a form gives priority to a sent value, a local problem and a refused draft in that order', () => {
  assert.equal(localFieldState({}), 'base');
  assert.equal(localFieldState({ draft: true }), 'changed');
  assert.equal(localFieldState({ draft: true, refused: true }), 'refused');
  assert.equal(localFieldState({ draft: true, refused: true, invalid: true }), 'invalid');
  assert.equal(localFieldState({ draft: true, invalid: true, pending: true }), 'pending');
  assert.equal(localFieldState({ pending: true, stalled: true }), 'stalled');
  assert.equal(localFieldState({ stalled: true }), 'base');
});

test('only page states and the independent mark can come from page code', () => {
  for (const state of ['base', 'proposed', 'stale', 'base-changed']) assert.equal(pageFieldState(state), state);
  for (const state of ['changed', 'invalid', 'pending', 'stalled', 'refused', 'done', 'constructor', '__proto__', null, {}, 0]) {
    assert.throws(() => pageFieldState(state), TypeError);
  }
});
