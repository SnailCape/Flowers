/** The five phrases. Exact text: never change these. */
export const LANGUAGES = [
  { name: 'English', phrase: 'I love you' },
  { name: 'Dutch', phrase: 'Ik hou van jou' },
  { name: 'Turkish', phrase: 'Seni seviyorum' },
  { name: 'Spanish (Mexico)', phrase: 'Te amo' },
  { name: 'Armenian', phrase: 'Ես քեզ սիրում եմ' },
] as const;

/** Glyph language for the ♥ separator / fill. */
export const HEART_LANG = -1;
export const HEART = '♥';

/** Each phrase split into cells. Array.from keeps every code point as one cell. */
export const PHRASE_CELLS: readonly (readonly string[])[] = LANGUAGES.map((l) =>
  Array.from(l.phrase),
);

export const LAYOUT_SEED = 20261216;

/** Every character that can ever be drawn (no space), in a fixed order: the atlas index. */
export const GLYPH_ALPHABET: readonly string[] = [
  ...new Set([...PHRASE_CELLS.flat().filter((c) => c !== ' '), HEART]),
];

/** BCP 47 tag per language (indexed like LANGUAGES), so screen readers pronounce each phrase right. */
export function langTag(lang: number): string {
  return ['en', 'nl', 'tr', 'es-MX', 'hy'][lang] ?? 'en';
}
