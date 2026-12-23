import test from 'node:test';
import assert from 'node:assert/strict';
import { togglePraise, toggleSave, removePost, replacePost, shareMessage } from '../src/posts/postListUpdates.ts';

const posts = Object.freeze([
  Object.freeze({ id: 1, is_liked: false, likes_count: 0, is_saved: false, content: 'a' }),
  Object.freeze({ id: 2, is_liked: true, likes_count: 3, is_saved: true, content: 'b' }),
]);

test('praise toggles only the target post and its rollback is exact', () => {
  const liked = togglePraise(posts, 1);
  assert.deepEqual(liked.map((p) => [p.is_liked, p.likes_count]), [[true, 1], [true, 3]]);
  assert.equal(liked[1], posts[1], 'untouched posts keep identity (no needless re-render)');
  assert.deepEqual(togglePraise(liked, 1), posts);
  assert.equal(togglePraise([{ id: 9, is_liked: true, likes_count: 0 }], 9)[0].likes_count, 0, 'never negative');
});

test('save toggles and rolls back; remove and replace are immutable', () => {
  assert.deepEqual(toggleSave(toggleSave(posts, 2), 2), posts);
  assert.deepEqual(removePost(posts, 1).map((p) => p.id), [2]);
  assert.equal(posts.length, 2);
  const replaced = replacePost(posts, { id: 2, my_reaction: 'fire' });
  assert.equal(replaced[1].my_reaction, 'fire');
  assert.equal(replaced[1].content, 'b', 'partial server payloads keep existing fields');
});

test('share text never doubles up when a post has no text', () => {
  assert.equal(shareMessage('Hello Pune'), 'Check this out on WSON: Hello Pune');
  assert.equal(shareMessage(''), 'Check this out on WSON');
  assert.equal(shareMessage(null), 'Check this out on WSON');
});
