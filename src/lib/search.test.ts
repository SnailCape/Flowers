import { describe, expect, it } from 'vitest';
import { searchLanguages } from './search';

describe('searchLanguages', () => {
  it('matches any part of a phrase', () => {
    expect(searchLanguages('seviyorum')).toEqual([2]);
    expect(searchLanguages('jou')).toEqual([1]);
    expect(searchLanguages('amo')).toEqual([3]);
    expect(searchLanguages('քեզ')).toEqual([4]);
  });

  it('matches language names', () => {
    expect(searchLanguages('Armenian')).toEqual([4]);
    expect(searchLanguages('mexico')).toEqual([3]);
    expect(searchLanguages('Dutch')).toEqual([1]);
  });

  it('is case-insensitive', () => {
    expect(searchLanguages('SENI')).toEqual([2]);
    expect(searchLanguages('i LOVE')).toEqual([0]);
  });

  it('can match several languages', () => {
    // "you" (English), "jou" doesn't contain it; "o" is in many
    expect(searchLanguages('o')).toEqual([0, 1, 2, 3]);
  });

  it('returns null for an empty query and [] for no match', () => {
    expect(searchLanguages('')).toBeNull();
    expect(searchLanguages('   ')).toBeNull();
    expect(searchLanguages('zzz')).toEqual([]);
  });
});
