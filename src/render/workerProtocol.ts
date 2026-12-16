import type { GlyphBuffers } from '../lib/packGlyphs';
import type { CellGrid, Mask, PhraseCounts } from '../lib/types';

export interface BuildRequest {
  readonly id: number;
  readonly grid: CellGrid;
  readonly depth: number;
  readonly tolerance: number;
  /** A shared bouquet brings its own mask; tolerance is then ignored. */
  readonly mask: Mask | null;
  readonly photoVersion: number;
}

export type BuildResponse =
  | {
      readonly id: number;
      readonly ok: true;
      readonly buffers: GlyphBuffers;
      readonly counts: PhraseCounts;
      readonly cols: number;
      readonly rows: number;
      readonly photoVersion: number;
    }
  | { readonly id: number; readonly ok: false; readonly error: string };
