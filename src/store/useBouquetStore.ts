import { create } from 'zustand';
import type { CellGrid, PhraseCounts } from '../lib/types';
import type { SharedBouquet } from '../lib/shareCodec';
import type { GlyphBuffers } from '../lib/packGlyphs';
import { LANGUAGES } from '../lib/phrases';

export type Motion = 'spin' | 'sway' | 'still';

/** Detail slider range, in letter columns across the photo. */
export const DETAIL = { min: 50, max: 160 } as const;

export const DEFAULTS = {
  // Start at full detail; the slider can still lower it.
  cols: DETAIL.max,
  // Shallow enough that the phrases stay readable, deep enough to turn as a solid shape.
  depth: 11,
  // Used only until a photo is measured; then the cut is picked per photo.
  tolerance: 55,
  autoCut: true,
  // How much of the photo's light and shadow shows in the letters.
  shading: 35,
  motion: 'spin' as Motion,
  caption: 'For you, my love',
};

export interface BuiltBouquet {
  readonly buffers: GlyphBuffers;
  readonly counts: PhraseCounts;
  readonly cols: number;
  readonly rows: number;
  /** Which photo this was built from (see BouquetState.photoVersion). */
  readonly photoVersion: number;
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
  /** True: the Background cut follows the photo (set by the builder). False once the slider moves. */
  autoCut: boolean;
  /** Shading slider, 0–100. */
  shading: number;
  motion: Motion;
  caption: string;
  /** null = the sample bouquet. */
  photo: PhotoSource | null;
  /** The editor's current sampled grid (what a share link is made from). */
  grid: CellGrid | null;
  /** Set on the gift page: the bouquet decoded from the link replaces the photo. */
  shared: SharedBouquet | null;
  visible: boolean[];
  showHearts: boolean;
  /** The snow globe around the bouquet (stored as "dome" in links). */
  showDome: boolean;
  search: string;
  /** Language whose phrases glow while the rest dim (tapped in the list), or null. */
  focusLang: number | null;
  bouquet: BuiltBouquet | null;
  building: boolean;
  /** Bumped on every new photo (the sample counts as one). */
  photoVersion: number;
  /** The photo version whose bouquet should play the formation intro, if any. */
  introFor: number | null;
  /** True while the formation intro runs. */
  introPlaying: boolean;
  /** The stage is zoomed in (shows the Reset zoom button). */
  zoomed: boolean;

  set: (
    patch: Partial<
      Pick<
        BouquetState,
        | 'cols'
        | 'depth'
        | 'tolerance'
        | 'autoCut'
        | 'shading'
        | 'motion'
        | 'caption'
        | 'search'
        | 'showHearts'
        | 'showDome'
        | 'zoomed'
      >
    >,
  ) => void;
  setPhoto: (photo: PhotoSource | null) => void;
  setGrid: (grid: CellGrid | null) => void;
  /** Show a bouquet from a link (null = back to the editor's own photo); replays the intro. */
  setShared: (shared: SharedBouquet | null) => void;
  toggleLanguage: (lang: number) => void;
  /** Tap a language: focus it, or clear the focus if it already is. null clears. */
  toggleFocus: (lang: number | null) => void;
  showAll: () => void;
  setBouquet: (bouquet: BuiltBouquet | null) => void;
  setBuilding: (building: boolean) => void;
  /** Claim the pending intro for this photo version; true if it should play. */
  takeIntro: (photoVersion: number) => boolean;
  setIntroPlaying: (playing: boolean) => void;
}

export const useBouquetStore = create<BouquetState>()((set, get) => ({
  ...DEFAULTS,
  photo: null,
  grid: null,
  shared: null,
  visible: LANGUAGES.map(() => true),
  showHearts: true,
  showDome: true,
  search: '',
  focusLang: null,
  bouquet: null,
  building: false,
  photoVersion: 0,
  introFor: 0,
  // Until the first bouquet decides (reduced motion or not), keep the caption hidden.
  introPlaying: true,
  zoomed: false,

  set: (patch) => set(patch),
  // A new photo gets its own automatic cut, even if the last one was hand-tuned.
  setPhoto: (photo) =>
    set((s) => ({
      photo,
      autoCut: true,
      photoVersion: s.photoVersion + 1,
      introFor: s.photoVersion + 1,
    })),
  setGrid: (grid) => set({ grid }),
  setShared: (shared) =>
    set((s) => ({ shared, photoVersion: s.photoVersion + 1, introFor: s.photoVersion + 1 })),
  toggleLanguage: (lang) =>
    set((s) => ({ visible: s.visible.map((v, i) => (i === lang ? !v : v)) })),
  toggleFocus: (lang) =>
    set((s) => ({ focusLang: lang === null || s.focusLang === lang ? null : lang })),
  showAll: () => set({ visible: LANGUAGES.map(() => true), search: '', showHearts: true }),
  setBouquet: (bouquet) => set({ bouquet }),
  setBuilding: (building) => set({ building }),
  takeIntro: (photoVersion) => {
    if (get().introFor !== photoVersion) return false;
    set({ introFor: null });
    return true;
  },
  setIntroPlaying: (introPlaying) => set({ introPlaying }),
}));
