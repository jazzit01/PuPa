export interface PostReply {
  id: number | string;
  parent_id: number | null;
  content: string;
  username: string;
  user_id: number;
  created_at: string;
  is_liked: boolean;
  likes_count: number;
  replies: PostReply[];
}

export function addReply(tree: PostReply[], reply: PostReply): PostReply[] {
  if (reply.parent_id === null) return [...tree.filter(item => item.id !== reply.id), reply];
  return tree.map(item => {
    if (item.id === reply.parent_id) {
      return { ...item, replies: [...item.replies.filter(child => child.id !== reply.id), reply] };
    }
    return item.replies.length > 0 ? { ...item, replies: addReply(item.replies, reply) } : item;
  });
}

export function flattenReplies(tree: PostReply[], depth = 0): (PostReply & { depth: number })[] {
  return tree.flatMap(item => [{ ...item, depth }, ...flattenReplies(item.replies, depth + 1)]);
}
