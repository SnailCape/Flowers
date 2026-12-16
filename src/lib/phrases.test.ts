import { describe, expect, it } from 'vitest';
import { LANGUAGES, PHRASE_CELLS } from './phrases';

describe('phrases', () => {
  it('has the five exact phrases', () => {
    expect(LANGUAGES.map((l) => l.phrase)).toEqual([
      'I love you',
      'Ik hou van jou',
      'Seni seviyorum',
      'Te amo',
      'Ես քեզ սիրում եմ',
    ]);
  });

  it('splits into one cell per character', () => {
    expect(PHRASE_CELLS.map((c) => c.length)).toEqual([10, 14, 14, 6, 16]);
  });
});
