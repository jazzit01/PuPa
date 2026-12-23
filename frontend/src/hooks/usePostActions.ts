import { useCallback, useMemo, useRef } from 'react';
import { Alert, Share } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { api, apiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../feedback/Feedback';
import { removePost, replacePost, shareMessage, togglePraise, toggleSave } from '../posts/postListUpdates';

type Post = { id: number; owner?: { id?: number | string }; is_saved?: boolean; content?: string | null; [key: string]: any };
type ListUpdate = (updater: (posts: any[]) => any[]) => void;

/**
 * One implementation of the post actions every feed shares (Home, Explore, topics, hotspots).
 *
 * - Optimistic updates roll back on failure and explain why with a non-blocking toast.
 * - A second tap while the same action is still in flight is ignored, so rapid taps cannot
 *   toggle the server state twice or leave the counter out of step.
 * - Destructive actions (delete) and public ones (repost) ask first.
 */
export function usePostActions({ update, refresh }: { update: ListUpdate; refresh: () => void }) {
  const { userData } = useAuth();
  const navigation = useNavigation<any>();
  const { show } = useToast();
  const inFlight = useRef(new Set<string>());

  const once = useCallback(async (key: string, work: () => Promise<void>) => {
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    try { await work(); } finally { inFlight.current.delete(key); }
  }, []);

  const praise = useCallback((post: Post) => once(`praise:${post.id}`, async () => {
    update((posts) => togglePraise(posts, post.id));
    try { await api.post(`/posts/${post.id}/praise`, {}); }
    catch (error) {
      update((posts) => togglePraise(posts, post.id));
      show(apiErrorMessage(error, "Couldn't update your like."), 'error');
    }
  }), [once, update, show]);

  const save = useCallback((post: Post) => once(`save:${post.id}`, async () => {
    const wasSaved = !!post.is_saved;
    update((posts) => toggleSave(posts, post.id));
    try {
      await api.post(`/posts/${post.id}/save`, {});
      show(wasSaved ? 'Removed from saved' : 'Saved', 'success');
    } catch (error) {
      update((posts) => toggleSave(posts, post.id));
      show(apiErrorMessage(error, wasSaved ? "Couldn't remove it from saved." : "Couldn't save this post."), 'error');
    }
  }), [once, update, show]);

  const react = useCallback((postId: number, reaction: string | null) => once(`react:${postId}`, async () => {
    try {
      const result = await api.post(`/posts/${postId}/reaction`, { reaction });
      update((posts) => replacePost(posts, result.data));
    } catch (error) { show(apiErrorMessage(error, "Couldn't update your reaction."), 'error'); }
  }), [once, update, show]);

  const remove = useCallback((post: Post) => {
    Alert.alert('Delete this post?', "It will be removed from WSON. This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => once(`delete:${post.id}`, async () => {
        update((posts) => removePost(posts, post.id));
        try {
          await api.delete(`/posts/${post.id}`);
          show('Post deleted', 'success');
        } catch (error) {
          refresh();
          show(apiErrorMessage(error, "Couldn't delete the post."), 'error');
        }
      }) },
    ]);
  }, [once, update, refresh, show]);

  const shoutout = useCallback((post: Post) => {
    Alert.alert('Repost this?', 'It will appear on your profile and in your followers’ feeds.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Repost', onPress: () => once(`shoutout:${post.id}`, async () => {
        try {
          await api.post(`/posts/${post.id}/shoutout`, {});
          show('Reposted', 'success');
          refresh();
        } catch (error) { show(apiErrorMessage(error, "Couldn't repost this."), 'error'); }
      }) },
    ]);
  }, [once, refresh, show]);

  const share = useCallback(async (post: Post) => {
    try { await Share.share({ message: shareMessage(post.content) }); } catch { /* Dismissed share sheet. */ }
  }, []);

  const report = useCallback((post: Post) => {
    navigation.navigate('Safety', { target: { type: 'post', id: post.id, label: `post #${post.id}` } });
  }, [navigation]);

  const options = useCallback((post: Post) => {
    const isOwner = String(userData?.user_id) === String(post.owner?.id);
    const saveLabel = post.is_saved ? 'Remove from saved' : 'Save';
    Alert.alert('Post options', undefined, isOwner ? [
      { text: 'Delete', style: 'destructive', onPress: () => remove(post) },
      { text: saveLabel, onPress: () => save(post) },
      { text: 'Cancel', style: 'cancel' },
    ] : [
      { text: saveLabel, onPress: () => save(post) },
      { text: 'Report', onPress: () => report(post) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [userData?.user_id, remove, save, report]);

  return useMemo(() => ({ praise, save, react, remove, shoutout, share, report, options }),
    [praise, save, react, remove, shoutout, share, report, options]);
}
