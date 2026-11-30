export const ENTRY_KINDS = ['discussion', 'review', 'project', 'collaboration', 'event', 'service', 'opportunity', 'offer'] as const;
export type EntryKind = typeof ENTRY_KINDS[number];
export type CatalogItem = { id: number; kind: 'college' | 'category' | 'place'; name: string; description: string };
export type CommunityEntry = {
  latitude?: number | null; longitude?: number | null;
  id: number; is_saved: boolean; kind: EntryKind; title: string; body: string; status: 'open' | 'closed'; is_expired: boolean;
  college_id: number | null; college_name: string | null; category_id: number | null; category_name: string | null;
  place_id: number | null; place_name: string | null; rating: number | null; starts_at: string | null;
  expires_at: string | null; external_url: string | null; created_at: string; reply_count: number;
  author: { id: number; username: string; full_name: string; is_verified_partner: boolean };
};
