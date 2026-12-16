import { LANGUAGES } from './phrases';

/**
 * "N matching phrases — Language: n · Language: n" for the languages a search
 * matched, using the whole-phrase counts. Null when no search is active.
 */
export function searchSummary(
  query: string,
  hits: readonly number[] | null,
  perLang: readonly number[],
): string | null {
  if (hits === null) return null;
  if (hits.length === 0) return `No phrases match “${query.trim()}”.`;
  const total = hits.reduce((n, i) => n + (perLang[i] ?? 0), 0);
  const parts = hits.map((i) => `${LANGUAGES[i]?.name ?? '?'}: ${perLang[i] ?? 0}`);
  return `${total} matching ${total === 1 ? 'phrase' : 'phrases'} — ${parts.join(' · ')}`;
}
