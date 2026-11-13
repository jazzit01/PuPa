import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeMessages } from '../src/utils/chatSync.ts';
const m = (id, extra = {}) => ({ id, timestamp: `2026-11-12T12:00:0${typeof id === 'number' ? id : 3}Z`, ...extra });
test('a new socket message does not erase the conversation', () => {
  assert.deepEqual(mergeMessages([m(3)], [m(1), m(2)]).map((v) => v.id), [1, 2, 3]);
});
test('confirmation and socket echo deduplicate a pending message', () => {
  const pending = m('temp', { client_id: 'request-a', localStatus: 'sending' });
  const result = mergeMessages([m(3, { client_id: 'request-a' })], [m(1), pending]);
  assert.deepEqual(result.map((v) => v.id), [1, 3]);
  assert.equal(mergeMessages([m(3, { client_id: 'request-a' })], result).length, 2);
});
test('snapshot reconciles deleted messages and keeps unsent drafts', () => {
  const result = mergeMessages([m(2), m(4)], [m(2), m(3), m('draft', { localStatus: 'failed' })], 'snapshot');
  assert.deepEqual(result.map((v) => v.id), [2, 'draft', 4]);
});
test('empty snapshot clears sent messages', () => assert.deepEqual(mergeMessages([], [m(1), m(2)], 'snapshot'), []));
test('snapshot keeps older loaded history while refreshing read state', () => {
  const result = mergeMessages([m(3, { is_read: true })], [m(1), m(3, { is_read: false })], 'snapshot', 3);
  assert.deepEqual(result.map((v) => v.id), [1, 3]); assert.equal(result[1].is_read, true);
});

test('snapshot removes a deleted oldest message when no older page is loaded', () => assert.deepEqual(mergeMessages([m(2)], [m(1), m(2)], 'snapshot').map(v => v.id), [2]));
