import { describe, expect, it } from 'vitest';
import { searchSummary } from './searchSummary';

const perLang = [188, 186, 185, 187, 1];

describe('searchSummary', () => {
  it('is null without a search', () => {
    expect(searchSummary('', null, perLang)).toBeNull();
  });

  it('sums the matched languages and lists each', () => {
    expect(searchSummary('jou', [1], perLang)).toBe('186 matching phrases — Dutch: 186');
    expect(searchSummary('o', [0, 1], perLang)).toBe(
      '374 matching phrases — English: 188 · Dutch: 186',
    );
  });

  it('uses the singular for one phrase', () => {
    expect(searchSummary('Armenian', [4], perLang)).toBe('1 matching phrase — Armenian: 1');
  });

  it('says when nothing matches', () => {
    expect(searchSummary(' zzz ', [], perLang)).toBe('No phrases match “zzz”.');
  });
});
