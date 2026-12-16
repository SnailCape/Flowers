import { HEART_LANG } from './phrases';
import type { Lang } from './types';

export const HEART_OPACITY = 0.5;
export const FILTERED_OPACITY = 0.06;
export const SEARCH_MISS_FACTOR = 0.18;

export interface VisibilityState {
  /** Per language, indexed like LANGUAGES. */
  readonly visible: readonly boolean[];
  readonly showHearts: boolean;
  /** Languages matching the search, or null when no search is active. */
  readonly searchHits: readonly number[] | null;
}

/**
 * Opacity before the facing factor: ♥ 0.5 (0 when hidden), languages filtered
 * off 0.06, and anything not matching an active search × 0.18.
 */
export function baseOpacity(lang: Lang, s: VisibilityState): number {
  let o: number;
  if (lang === HEART_LANG) o = s.showHearts ? HEART_OPACITY : 0;
  else o = s.visible[lang] === false ? FILTERED_OPACITY : 1;
  if (s.searchHits !== null && (lang === HEART_LANG || !s.searchHits.includes(lang))) {
    o *= SEARCH_MISS_FACTOR;
  }
  return o;
}
