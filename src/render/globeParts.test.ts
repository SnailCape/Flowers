import { describe, expect, it } from 'vitest';
import { FLAKES, globeExtent, globeRadiusAt, globeShape, snowField } from './globeParts';

/** A cone-ish bouquet: wide at the top, narrow at the bottom, a little depth. */
function bouquet() {
  const pts: number[] = [];
  for (let y = -100; y <= 100; y += 4) {
    const w = 20 + ((y + 100) / 200) * 60;
    for (let x = -w; x <= w; x += 4) pts.push(x, y, Math.sin(x) * 5);
  }
  const position = Float32Array.from(pts);
  return { position, count: position.length / 3, extent: { x: 80, y: 100, z: 5 } };
}

describe('snow globe', () => {
  it('holds every letter at every turn', () => {
    const b = bouquet();
    const g = globeShape(b);
    for (let i = 0; i < b.count; i++) {
      const r = Math.hypot(b.position[i * 3] ?? 0, b.position[i * 3 + 2] ?? 0);
      const dy = (b.position[i * 3 + 1] ?? 0) - g.center;
      expect(Math.hypot(r, dy)).toBeLessThan(g.radius);
    }
  });

  it('is snug: smaller than a sphere around the bounding box', () => {
    const b = bouquet();
    expect(globeShape(b).radius).toBeLessThan(Math.hypot(80, 100, 5));
  });

  it('sits on a base under the glass and frames all of it', () => {
    const g = globeShape(bouquet());
    expect(g.cut).toBeLessThan(g.center - g.radius * 0.7);
    const f = globeExtent(g);
    expect(f.center + f.y).toBeGreaterThanOrEqual(g.center + g.radius);
    expect(f.center - f.y).toBeLessThanOrEqual(g.cut - g.baseH);
    expect(globeRadiusAt(g, g.center)).toBeCloseTo(g.radius);
    expect(globeRadiusAt(g, g.center + g.radius + 1)).toBe(0);
  });

  it('snows mostly snow, with a little glitter, the same every time', () => {
    const a = snowField();
    expect(Array.from(a.place)).toEqual(Array.from(snowField().place));
    const kinds = [0, 0, 0];
    for (let i = 3; i < a.place.length; i += 4) kinds[a.place[i] ?? 0]! += 1;
    expect(kinds).toEqual([FLAKES.snow, FLAKES.stars, FLAKES.hearts]);
  });
});
