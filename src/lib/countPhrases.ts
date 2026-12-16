import { LANGUAGES } from './phrases';
import type { Glyph, PhraseCounts } from './types';

/** Whole phrases per language (distinct instance ids) and the total. ♥ is not counted. */
export function countPhrases(glyphs: readonly Pick<Glyph, 'lang' | 'instanceId'>[]): PhraseCounts {
  const seen = new Set<number>();
  const perLang = LANGUAGES.map(() => 0);
  for (const g of glyphs) {
    if (g.lang < 0 || seen.has(g.instanceId)) continue;
    seen.add(g.instanceId);
    perLang[g.lang] = (perLang[g.lang] ?? 0) + 1;
  }
  return { perLang, total: seen.size };
}
