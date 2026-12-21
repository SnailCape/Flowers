import { describe, expect, it } from 'vitest';
import { domeExtent, domeRadiusAt, domeShape, sparkleField, SPARKLES } from './domeParts';

const extent = { x: 80, y: 105, z: 6 };

describe('glass dome', () => {
  it('clears the bouquet at every turn, top and bottom', () => {
    const d = domeShape(extent);
    expect(d.radius).toBeGreaterThan(Math.hypot(extent.x, extent.z));
    expect(d.base).toBeLessThan(-extent.y);
    expect(d.shoulder).toBeGreaterThan(extent.y);
  });

  it('frames the whole jar around its middle', () => {
    const d = domeShape(extent);
    const f = domeExtent(d);
    expect(f.center + f.y).toBeGreaterThanOrEqual(d.shoulder + d.cap);
    expect(f.center - f.y).toBeLessThanOrEqual(d.base);
  });

  it('narrows over the rounded top', () => {
    const d = domeShape(extent);
    expect(domeRadiusAt(d, 0)).toBe(d.radius);
    expect(domeRadiusAt(d, d.shoulder + d.cap / 2)).toBeLessThan(d.radius);
    expect(domeRadiusAt(d, d.shoulder + d.cap + 1)).toBe(0);
  });

  it('makes the same mostly-star sparkle field every time', () => {
    const a = sparkleField();
    expect(Array.from(a.place)).toEqual(Array.from(sparkleField().place));
    let hearts = 0;
    for (let i = 3; i < a.place.length; i += 4) hearts += a.place[i] ?? 0;
    expect(hearts).toBeGreaterThan(0);
    expect(hearts).toBeLessThan(SPARKLES.count * 0.3);
  });
});
