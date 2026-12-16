import type { GlyphBuffers } from '../lib/packGlyphs';
import type { CellGrid, PhraseCounts } from '../lib/types';

export interface BuildRequest {
  readonly id: number;
  readonly grid: CellGrid;
  readonly depth: number;
  readonly tolerance: number;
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
