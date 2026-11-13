import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_URL } from '../config';
import { CatalogItem } from '../types/community';
const cache = new Map<string, { at: number; items: CatalogItem[] }>();
/** Public administrative catalog, shared briefly across signup/onboarding/profile pickers. */
export function useCatalog(kind: CatalogItem['kind']) {
  const [items, setItems] = useState<CatalogItem[]>(cache.get(kind)?.items || []);
  useEffect(() => {
    const saved = cache.get(kind);
    if (saved && Date.now() - saved.at < 5 * 60 * 1000) { setItems(saved.items); return; }
    let active = true;
    axios.get(`${API_URL}/community/catalog?kind=${kind}`, { timeout: 10000 }).then(({ data }) => {
      cache.set(kind, { at: Date.now(), items: data }); if (active) setItems(data);
    }).catch(() => { /* Existing free-form/legacy choices remain usable offline. */ });
    return () => { active = false; };
  }, [kind]);
  return items;
}
