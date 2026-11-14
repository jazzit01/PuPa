/** Mirrors existing normal/partner types, signup choices and staging persona labels.
 * Catalog categories are editable; unknown category names retain a neutral business icon.
 * Never derive verification from an account category.
 */
export type AccountMetadata = { user_type?: string | null; partner_details?: string | null };
const definitions = {
  student: { name: 'Student', icon: 'person-outline' },
  food: { name: 'Food & Cafe', icon: 'cafe-outline' },
  shop: { name: 'Shop / Store', icon: 'storefront-outline' },
  books: { name: 'Stationery & Books', icon: 'book-outline' },
  housing: { name: 'Hostel & PG', icon: 'bed-outline' },
  hangout: { name: 'Hangout Spots', icon: 'game-controller-outline' },
  college: { name: 'College', icon: 'school-outline' },
  coaching: { name: 'Coaching Center', icon: 'library-outline' },
  business: { name: 'Business', icon: 'briefcase-outline' },
  account: { name: 'Account', icon: 'person-circle-outline' },
} as const;
const aliases: Record<string, keyof typeof definitions> = {
  'food & cafe': 'food', 'cafe / restaurant': 'food', 'cafe': 'food',
  'shop / store': 'shop', 'stationery & books': 'books', 'hostel & pg': 'housing',
  'hangout spots': 'hangout', 'college': 'college', 'coaching center': 'coaching', 'other business': 'business',
};
export function accountCategory(account: AccountMetadata) {
  if (account.user_type === 'normal') return { ...definitions.student, key: 'student' };
  if (account.user_type !== 'partner') return { ...definitions.account, key: 'account' };
  const details = account.partner_details?.trim() || '';
  const explicit = /^Category:\s*([^\n·|]+)/i.exec(details)?.[1].trim();
  const label = explicit || details.split(/[\n·|]/)[0].trim();
  const key = aliases[label.toLowerCase()] || 'business';
  return { ...definitions[key], key, name: explicit || (aliases[label.toLowerCase()] ? label : definitions.business.name) };
}

/** Small, session-owned cache: coalesces duplicate profile reads and bounds memory/retries. */
export class AccountMetadataCache {
  private entries = new Map<number, { expires: number; value: Promise<AccountMetadata | undefined> }>();
  private load: (id: number) => Promise<AccountMetadata>;
  private now: () => number;
  constructor(load: (id: number) => Promise<AccountMetadata>, now = Date.now) { this.load = load; this.now = now; }
  get(id: number): Promise<AccountMetadata | undefined> {
    const saved = this.entries.get(id);
    if (saved && saved.expires > this.now()) return saved.value;
    const entry = { expires: this.now() + 60000, value: Promise.resolve(undefined) as Promise<AccountMetadata | undefined> };
    entry.value = this.load(id).catch(() => { entry.expires = this.now() + 10000; return undefined; });
    this.entries.delete(id);
    this.entries.set(id, entry);
    if (this.entries.size > 200) this.entries.delete(this.entries.keys().next().value!);
    return entry.value;
  }
}

/** Hide only the category label, retaining business hours/bio supplied alongside it. */
export function accountDescription(details?: string | null) {
  if (!details) return '';
  const explicit = /^Category:\s*[^\n·|]+(?:[\n·|]\s*)?/i;
  if (explicit.test(details)) return details.replace(explicit, '').trim();
  const first = details.split(/[\n·|]/)[0].trim();
  return aliases[first.toLowerCase()] ? details.slice(first.length).replace(/^[\s\n·|]+/, '').trim() : details;
}
