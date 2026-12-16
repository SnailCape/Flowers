import { create } from 'zustand';
import type { PhraseCounts } from '../lib/types';
import type { GlyphBuffers } from '../lib/packGlyphs';
import { LANGUAGES } from '../lib/phrases';

export type Motion = 'spin' | 'sway' | 'still';

export const DEFAULTS = {
  cols: 100,
  depth: 55,
  tolerance: 55,
  motion: 'spin' as Motion,
  caption: 'For you, my love',
};

export interface BuiltBouquet {
  readonly buffers: GlyphBuffers;
  readonly counts: PhraseCounts;
  readonly cols: number;
  readonly rows: number;
}

/** Something sampleImage can draw: the user's photo or the sample canvas. */
export type PhotoSource = (HTMLImageElement | HTMLCanvasElement | ImageBitmap) & {
  readonly width: number;
  readonly height: number;
};

export interface BouquetState {
  cols: number;
  depth: number;
  tolerance: number;
  motion: Motion;
  caption: string;
  /** null = the sample bouquet. */
  photo: PhotoSource | null;
  visible: boolean[];
  showHearts: boolean;
  search: string;
  bouquet: BuiltBouquet | null;
  building: boolean;

  set: (
    patch: Partial<
      Pick<
        BouquetState,
        'cols' | 'depth' | 'tolerance' | 'motion' | 'caption' | 'search' | 'showHearts'
      >
    >,
  ) => void;
  setPhoto: (photo: PhotoSource | null) => void;
  toggleLanguage: (lang: number) => void;
  showAll: () => void;
  setBouquet: (bouquet: BuiltBouquet | null) => void;
  setBuilding: (building: boolean) => void;
}

export const useBouquetStore = create<BouquetState>()((set) => ({
  ...DEFAULTS,
  photo: null,
  visible: LANGUAGES.map(() => true),
  showHearts: true,
  search: '',
  bouquet: null,
  building: false,

  set: (patch) => set(patch),
  setPhoto: (photo) => set({ photo }),
  toggleLanguage: (lang) =>
    set((s) => ({ visible: s.visible.map((v, i) => (i === lang ? !v : v)) })),
  showAll: () => set({ visible: LANGUAGES.map(() => true), search: '', showHearts: true }),
  setBouquet: (bouquet) => set({ bouquet }),
  setBuilding: (building) => set({ building }),
}));
