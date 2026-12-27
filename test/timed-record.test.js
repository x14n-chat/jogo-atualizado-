import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTimedRecord } from '../src/ui/timed-record.js';

test('record survives reload and only increases', () => {
  const items = new Map();
  const storage = { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value) };
  const record = createTimedRecord(storage);
  assert.equal(record.best, 0);
  assert.equal(record.finish(400), true);
  assert.equal(record.finish(400), false);
  assert.equal(record.finish(200), false);
  assert.equal(createTimedRecord(storage).best, 400);
});

test('invalid scores are ignored and blocked storage keeps a session record', () => {
  const badStore = { getItem: () => '400junk', setItem() { throw new Error('blocked'); } };
  const record = createTimedRecord(badStore);
  assert.equal(record.best, 0);
  for (const score of [NaN, Infinity, -1, '500', 1.5]) assert.equal(record.finish(score), false);
  assert.equal(record.finish(100), true);
  assert.equal(record.best, 100);
});
