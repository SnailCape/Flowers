import { LANGUAGES } from './phrases';

/**
 * Languages whose phrase or name contains the query (case-insensitive,
 * locale-aware). Returns null for an empty query, meaning "no search".
 */
export function searchLanguages(query: string): number[] | null {
  const q = query.trim().toLocaleLowerCase();
  if (q === '') return null;
  const hits: number[] = [];
  LANGUAGES.forEach((l, i) => {
    if (l.phrase.toLocaleLowerCase().includes(q) || l.name.toLocaleLowerCase().includes(q)) {
      hits.push(i);
    }
  });
  return hits;
}
