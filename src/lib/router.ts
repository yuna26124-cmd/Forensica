import { useSyncExternalStore } from 'react';

/** Pages live after the # in the address, such as #tournaments or #tournaments-<id>. */
export function parseHash(hash: string): { page: string; id: string } {
  const h = hash.replace(/^#/, '');
  const i = h.indexOf('-');
  return i < 0 ? { page: h || 'dashboard', id: '' } : { page: h.slice(0, i), id: h.slice(i + 1) };
}
export const go = (page: string, id = '') => { location.hash = id ? `${page}-${id}` : page; };
export const href = (page: string, id = '') => `#${id ? `${page}-${id}` : page}`;
const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export function useRoute() { return parseHash(useSyncExternalStore(subscribe, () => location.hash)); }
