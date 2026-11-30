import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMicroClip, visibleFraction } from '../src/utils/feedVisibility.ts';
import { optimisticReaction } from '../src/utils/postReaction.ts';
import { addReply, flattenReplies } from '../src/utils/postReplies.ts';

test('a clip reaches the playback threshold based on the clip, including partial overlap at either edge', () => {
  assert.equal(visibleFraction(70, 100, 100, 200), .7);
  assert.ok(visibleFraction(69, 100, 100, 200) < .7);
  assert.equal(visibleFraction(230, 100, 100, 200), .7);
  assert.equal(visibleFraction(300, 100, 100, 200), 0);
  assert.equal(visibleFraction(100, 100, 100, 0), 0);
});

test('optimistic reaction switches type without adding a vote and removal keeps other voters', () => {
  const previous = { my_reaction: 'fire', is_liked: true, likes_count: 3, reaction_counts: { fire: 1, like: 2 } };
  const next = optimisticReaction(previous, 'like');
  assert.deepEqual(next, { my_reaction: 'like', is_liked: true, likes_count: 3, reaction_counts: { like: 3 } });
  assert.deepEqual(previous.reaction_counts, { fire: 1, like: 2 });
  assert.deepEqual(optimisticReaction(next, null), { my_reaction: null, is_liked: false, likes_count: 2, reaction_counts: { like: 2 } });
});

test('optimistic replies nest beneath the parent without mutating the confirmed tree', () => {
  const confirmed = [{ id: 1, parent_id: null, replies: [{ id: 2, parent_id: 1, replies: [] }] }];
  const draft = { id: 'pending', parent_id: 2, replies: [] };
  const optimistic = addReply(confirmed, draft);
  assert.deepEqual(flattenReplies(optimistic).map(({ id, depth }) => [id, depth]), [[1, 0], [2, 1], ['pending', 2]]);
  assert.equal(confirmed[0].replies[0].replies.length, 0);
  const delivered = { ...draft, id: 3 };
  assert.equal(flattenReplies(addReply(addReply(confirmed, delivered), delivered)).length, 3);
});

test('autoplay waits for a known duration at or below 15 seconds', () => {
  assert.equal(isMicroClip(15), true);
  for (const duration of [0, 15.001, Infinity, NaN]) assert.equal(isMicroClip(duration), false);
});
