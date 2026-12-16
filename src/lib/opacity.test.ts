import { describe, expect, it } from 'vitest';
import { baseOpacity, type VisibilityState } from './opacity';

const all: VisibilityState = {
  visible: [true, true, true, true, true],
  showHearts: true,
  searchHits: null,
};

describe('baseOpacity', () => {
  it('draws phrases fully and ♥ at 0.5', () => {
    expect(baseOpacity(0, all)).toBe(1);
    expect(baseOpacity(-1, all)).toBe(0.5);
  });

  it('dims filtered-off languages to 0.06', () => {
    const s = { ...all, visible: [true, false, true, true, true] };
    expect(baseOpacity(1, s)).toBe(0.06);
    expect(baseOpacity(2, s)).toBe(1);
  });

  it('hides ♥ when the fill is turned off', () => {
    expect(baseOpacity(-1, { ...all, showHearts: false })).toBe(0);
  });

  it('dims everything outside an active search by 0.18', () => {
    const s = { ...all, searchHits: [2] };
    expect(baseOpacity(2, s)).toBe(1);
    expect(baseOpacity(0, s)).toBeCloseTo(0.18);
    expect(baseOpacity(-1, s)).toBeCloseTo(0.09);
  });

  it('an empty result dims every phrase', () => {
    expect(baseOpacity(3, { ...all, searchHits: [] })).toBeCloseTo(0.18);
  });
});
