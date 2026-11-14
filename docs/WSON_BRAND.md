# WSON brand lock

The canonical UI brand is the **original teal palette**, recovered from commit `58ce761`, immediately before redesign commit `33a02e0`. The violet substitution in `33a02e0`–`24fba23` was incorrect. Approved app artwork is unchanged and is not a source for inventing replacement UI colors.

| Token | Exact recovered value | Historical evidence at 58ce761 |
| --- | --- | --- |
| Primary | `#008080` | Home brand/selected feed tabs; TabNavigator active tint; PostCard actions |
| Supporting action teal | `#007367` | CommunityFields/CampusHighlights actions; PostCard reaction cancel |
| Deep teal | `#006D68` | PostCard account-chip text |
| Teal tint | `#E0F2F1` | PostCard avatar background |
| Soft teal tint | `#EAF7F6` | Home composer icon; PostCard business-chip background |
| Liked reaction | `#E91E63` | PostCard heart and liked count |
| Unread indicator | `#FF3B30` | Home dot and count badges |

`frontend/src/design/tokens.ts` exports these exact values as a frozen `brand` object. Both themes use the original primary teal for brand fills and large branding/icons. Dark-mode small action/selected text uses the existing original teal tint for legibility; light text uses primary teal. White foreground on primary teal is preserved. Neutral surfaces, typography, layout and accessible error colors remain independently themed. A generic purple replacement is prohibited.

**Future UX work must not change these brand hex values or substitute another hue unless the owner explicitly requests a brand change.** Import tokens rather than duplicating literals. The immutable-brand and contrast regression tests enforce this rule. Preserve the approved icon/splash artwork and stable signing separately.

## Home structure

Home contains its header/college pill, composer, For You / Following tabs and feed. Do not restore the “Campus & local +” panel or reserve spacing for it. Campus/local discovery, events, discussions, reviews, projects, services, offers and saved listings remain available through Explore → Campus & local and the existing Community routes/APIs.

## Category icon contract

The backend accepts `normal` and `partner`, not a fixed category enum. Signup serializes `Category: <catalog label>` in `partner_details`; admin catalog names can change. Existing signup choices are Food & Cafe, Stationery & Books, Hostel & PG, Hangout Spots and College. Backend staging personas also use Cafe / Restaurant, Shop / Store, Coaching Center and Other Business.

One `AccountCategoryIcon` renders 16px Ionicons outlines, centered beside identities, with screen-reader label `Account category: <name>`. Defined icons cover students, food/cafes/restaurants, shops, books/stationery, housing, hangout spots, colleges, coaching and other businesses. New explicit catalog labels retain their name with a neutral business icon. Unknown/hidden account metadata uses a neutral Account/Business icon; no category is guessed from biography keywords.

Post/comment/community serializers omit category metadata. An authenticated, viewer/session-scoped cache resolves only missing metadata through the existing `/users/{id}` endpoint, deduplicates concurrent reads, refreshes on screen focus when expired, caches for one minute, retries failed/denied reads after ten seconds and retains at most 200 entries. Only type/details are retained; responses from a prior session cannot populate a new viewer's icons. This standard profile read retains the endpoint's existing privacy and read/analytics behavior. No backend contract/schema was changed.

Categories are self-declared identity metadata. They **never imply verification**. Only the existing server `is_verified_partner` flag controls the separate checkmark, labeled `Verified account`. Free registration remains independent of verification.
