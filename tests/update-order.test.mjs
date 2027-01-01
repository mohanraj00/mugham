// The expected results come from "Updates of a mounted form" in catalog/README.md, rules 1 and 2 (#359).
import assert from 'node:assert/strict';
import test from 'node:test';
import { UpdateOrder } from '../src/update-order.js';

const good = () => ({ errors: [], entries: [1] });

test('an update needs a safe integer of 1 or more', () => {
  const order = new UpdateOrder();
  for (const sequence of [undefined, null, 0, -1, 1.5, '1', NaN, Infinity, 2 ** 53]) {
    let applied = false;
    assert.equal(order.run({}, sequence, good, () => { applied = true; }).length, 1, String(sequence));
    assert.equal(applied, false);
  }
});

test('only a larger sequence applies, and an error keeps the sequence', () => {
  const order = new UpdateOrder();
  const applied = [];
  const run = (sequence, read = good) => order.run({}, sequence, read, () => { applied.push(sequence); });
  assert.deepEqual(run(5), []);
  assert.deepEqual(run(5), []);
  assert.deepEqual(run(4), []);
  assert.deepEqual(run(6, () => ({ errors: ['bad'] })), ['bad']);
  assert.deepEqual(run(6), []);
  assert.deepEqual(applied, [5, 6]);
  order.reset();
  assert.deepEqual(run(1), []);
  assert.deepEqual(applied, [5, 6, 1]);
});

test('a late update does not read its values', () => {
  const order = new UpdateOrder();
  order.run({}, 3, good, () => {});
  assert.deepEqual(order.run({}, 2, () => assert.fail('read'), () => assert.fail('applied')), []);
});
