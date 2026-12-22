import { buildRings, depthFromSlider } from './buildRings';
import { colorFor, luminance } from './colorFor';
import { countPhrases } from './countPhrases';
import { detectBackground } from './detectBackground';
import { layoutPhrases } from './layoutPhrases';
import { LAYOUT_SEED } from './phrases';
import { CELL_H, type CellGrid, type Glyph, type Mask, type PhraseCounts } from './types';

export interface BouquetSettings {
  /** 3D depth slider, 0–100. */
  readonly depth: number;
  /** Background cut slider, 0–160. */
  readonly tolerance: number;
  readonly seed?: number;
}

export interface Bouquet {
  readonly cols: number;
  readonly rows: number;
  readonly glyphs: readonly Glyph[];
  readonly counts: PhraseCounts;
}

/** Rings → phrases → colored, centered glyphs. Colors come from the grid cell under each slot. */
export function glyphsFromMask(
  grid: CellGrid,
  mask: Mask,
  depthSlider: number,
  seed: number = LAYOUT_SEED,
): Bouquet {
  const { cols, rows, data } = grid;
  const rings = buildRings(mask, depthFromSlider(depthSlider));
  const placed = layoutPhrases(rings, seed);
  const glyphs: Glyph[] = placed.map((p) => {
    const ring = rings[p.ring];
    const slot = ring?.slots[p.slot];
    if (!ring || !slot) throw new Error(`Placed cell outside its ring: ${p.ring}:${p.slot}`);
    const col = Math.min(ring.end - 1, Math.max(ring.start, Math.floor(slot.x)));
    const i = (ring.row * cols + col) * 4;
    const raw = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0] as const;
    const { color, lum } = colorFor(...raw);
    return {
      x: slot.x - cols / 2,
      y: -(ring.row - rows / 2 + 0.5) * CELL_H,
      z: slot.z,
      nx: slot.nx,
      nz: slot.nz,
      char: p.char,
      color,
      lum,
      light: luminance(raw),
      lang: p.lang,
      instanceId: p.instanceId,
    };
  });
  return { cols, rows, glyphs, counts: countPhrases(glyphs) };
}

/** The whole pipeline from a sampled grid. */
export function buildBouquet(grid: CellGrid, settings: BouquetSettings): Bouquet {
  const mask = detectBackground(grid, settings.tolerance);
  return glyphsFromMask(grid, mask, settings.depth, settings.seed);
}
