export interface ReactionFields {
  my_reaction?: string | null;
  is_liked: boolean;
  likes_count: number;
  reaction_counts?: Record<string, number>;
}

export function optimisticReaction(post: ReactionFields, reaction: string | null): ReactionFields {
  const previous = post.my_reaction || (post.is_liked ? 'like' : null);
  const counts = { ...post.reaction_counts };
  if (previous && counts[previous]) {
    counts[previous] -= 1;
    if (!counts[previous]) delete counts[previous];
  }
  if (reaction) counts[reaction] = (counts[reaction] || 0) + 1;
  return {
    my_reaction: reaction,
    is_liked: !!reaction,
    likes_count: Math.max(0, post.likes_count + Number(!!reaction) - Number(!!previous)),
    reaction_counts: counts,
  };
}
