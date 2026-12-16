import { describe, expect, it } from 'vitest';
import { colorFor, luminance } from './colorFor';

describe('colorFor', () => {
  it('scales dark colors so the brightest channel is 150, then adds 18', () => {
    expect(colorFor(50, 25, 10).color).toEqual([168, 93, 48]);
  });

  it('only adds 18 when the color is already bright enough', () => {
    expect(colorFor(200, 100, 50).color).toEqual([218, 118, 68]);
  });

  it('caps channels at 255', () => {
    expect(colorFor(250, 240, 237).color).toEqual([255, 255, 255]);
  });

  it('lifts pure black to 18', () => {
    expect(colorFor(0, 0, 0).color).toEqual([18, 18, 18]);
  });

  it('returns the luminance of the lifted color', () => {
    const { color, lum } = colorFor(200, 100, 50);
    expect(lum).toBeCloseTo(luminance(color));
    expect(luminance([255, 255, 255])).toBeCloseTo(1);
    expect(luminance([0, 0, 0])).toBe(0);
  });
});
