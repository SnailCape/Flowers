import { describe, expect, it } from 'vitest';
import { fitLines, qrForLink } from './keepsakes';
import { BASE43 } from '../lib/shareCodec';

/** Every character as wide as the font size × 0.5. */
const measure = (t: string, px: number) => t.length * px * 0.5;

describe('keepsakes', () => {
  it('wraps a caption into lines that fit, shrinking only if it must', () => {
    expect(fitLines(measure, 'For you, my love', 1000, 80)).toEqual({
      lines: ['For you, my love'],
      px: 80,
    });
    const two = fitLines(measure, 'Every petal is written in I love you', 800, 80);
    expect(two.lines.length).toBe(2);
    for (const l of two.lines) expect(measure(l, two.px)).toBeLessThanOrEqual(800);
    // Too long for two lines even at half size: wrap onto more lines rather than overflow.
    const many = fitLines(measure, 'Every petal is written in I love you', 300, 80);
    expect(many.px).toBe(40);
    for (const l of many.lines) expect(measure(l, many.px)).toBeLessThanOrEqual(300);
  });

  it('packs compact links into a smaller QR code than the same data as plain text', () => {
    const payload = Array.from({ length: 1700 }, (_, i) => BASE43[(i * 7) % 43]).join('');
    const compact = qrForLink(`https://example.org/Flowers/#/c/${payload}`);
    const plain = qrForLink(`https://example.org/Flowers/#/b/${payload.toLowerCase()}`);
    expect(compact.version).toBeLessThan(plain.version);
    expect(compact.version).toBeLessThanOrEqual(25);
  });
});
