import { describe, expect, it } from 'vitest';
import { createZoom, easeZoom, panBy, wheelFactor, ZOOM, zoomAt, type ZoomView } from './zoom';

const frame = { halfH: 100, aspect: 1.5 };
/** World point shown at (nx, ny) for a view. */
const worldAt = (v: ZoomView, nx: number, ny: number) => ({
  x: v.x + (nx * frame.halfH * frame.aspect) / v.scale,
  y: v.y + (ny * frame.halfH) / v.scale,
});

describe('zoom', () => {
  it('keeps the point under the cursor in place', () => {
    const v = zoomAt(createZoom(), 2, 0.4, -0.3, frame);
    expect(v.scale).toBe(2);
    expect(worldAt(v, 0.4, -0.3).x).toBeCloseTo(worldAt(createZoom(), 0.4, -0.3).x);
    expect(worldAt(v, 0.4, -0.3).y).toBeCloseTo(worldAt(createZoom(), 0.4, -0.3).y);
  });

  it('stays within its limits and recenters at full view', () => {
    let v = createZoom();
    for (let i = 0; i < 40; i++) v = zoomAt(v, 1.5, 0.9, 0.9, frame);
    expect(v.scale).toBe(ZOOM.max);
    v = zoomAt(v, 0.01, 0.9, 0.9, frame);
    expect(v).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('never pans past the edge of the frame', () => {
    const v = panBy(zoomAt(createZoom(), 2, 0, 0, frame), -50, 50, frame);
    // At 2×, the view's half-height is 50, so its center may move 50 from the middle.
    expect(v.y).toBeCloseTo(-50);
    expect(v.x).toBeCloseTo(75);
  });

  it('eases toward the target', () => {
    const shown = createZoom();
    const target = { scale: 4, x: 10, y: -10 };
    for (let i = 0; i < 60; i++) easeZoom(shown, target, 0.2);
    expect(shown.scale).toBeCloseTo(4);
    expect(shown.x).toBeCloseTo(10);
  });

  it('turns wheel steps into gentle zoom factors', () => {
    expect(wheelFactor(-100, 0, false)).toBeGreaterThan(1);
    expect(wheelFactor(100, 0, false)).toBeLessThan(1);
    expect(wheelFactor(3, 1, false)).toBeCloseTo(wheelFactor(96, 0, false));
  });
});
