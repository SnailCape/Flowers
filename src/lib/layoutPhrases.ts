import { HEART, HEART_LANG, LAYOUT_SEED, PHRASE_CELLS } from './phrases';
import { mulberry32 } from './prng';
import type { Lang, PlacedCell, Ring } from './types';

/** Spread of the random term added to the usage count when picking a language. */
const JITTER = 6;

/**
 * Fill every ring's slots with whole phrases separated by ♥. At each step the
 * least-used language that still fits is chosen (with a little seeded
 * randomness); when nothing fits, the rest of the ring becomes ♥.
 */
export function layoutPhrases(rings: readonly Ring[], seed: number = LAYOUT_SEED): PlacedCell[] {
  const rand = mulberry32(seed);
  const used = PHRASE_CELLS.map(() => 0);
  const out: PlacedCell[] = [];
  let nextInstance = 0;

  const heart = (ring: number, slot: number): PlacedCell => ({
    ring,
    slot,
    char: HEART,
    lang: HEART_LANG,
    instanceId: -1,
  });

  rings.forEach((r, ring) => {
    const n = r.slots.length;
    let i = 0;
    while (i < n) {
      const remaining = n - i;
      // Lowest (usage + jitter) among the phrases that fit; ties keep the earlier language.
      let best: { lang: Lang; cells: readonly string[]; key: number } | null = null;
      for (const [index, cells] of PHRASE_CELLS.entries()) {
        if (cells.length > remaining) continue;
        const key = (used[index] ?? 0) + (rand() - 0.5) * JITTER;
        if (best === null || key < best.key) best = { lang: index as Lang, cells, key };
      }
      if (best === null) {
        for (; i < n; i++) out.push(heart(ring, i));
        break;
      }
      const { lang, cells } = best;
      const instanceId = nextInstance++;
      used[lang] = (used[lang] ?? 0) + 1;
      for (const char of cells) out.push({ ring, slot: i++, char, lang, instanceId });
      if (i < n) out.push(heart(ring, i++));
    }
  });
  return out;
}
