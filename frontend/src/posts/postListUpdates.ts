/** Pure, immutable post-list updates used for optimistic UI (unit tested under Node). */
export type PostLike = { id: number; is_liked?: boolean; likes_count?: number; is_saved?: boolean; [key: string]: any };

export function togglePraise<T extends PostLike>(posts: T[], id: number): T[] {
  return posts.map((post) => {
    if (post.id !== id) return post;
    const liked = !!post.is_liked;
    return { ...post, is_liked: !liked, likes_count: Math.max(0, (post.likes_count ?? 0) + (liked ? -1 : 1)) };
  });
}

export function toggleSave<T extends PostLike>(posts: T[], id: number): T[] {
  return posts.map((post) => (post.id === id ? { ...post, is_saved: !post.is_saved } : post));
}

export function removePost<T extends PostLike>(posts: T[], id: number): T[] {
  return posts.filter((post) => post.id !== id);
}

export function replacePost<T extends PostLike>(posts: T[], updated: T): T[] {
  return posts.map((post) => (post.id === updated.id ? { ...post, ...updated } : post));
}

/** Text placed in the system share sheet. Never doubles up the prompt when a post has no text. */
export function shareMessage(content?: string | null): string {
  const text = (content || '').trim();
  return text ? `Check this out on WSON: ${text}` : 'Check this out on WSON';
}
