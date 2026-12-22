/** Height of one character cell, in cell widths. */
export const CELL_H = 1.8;

/** RGBA per cell, row-major: data[(row * cols + col) * 4 + channel]. */
export interface CellGrid {
  readonly cols: number;
  readonly rows: number;
  readonly data: Uint8ClampedArray;
}

/** 1 = flower cell, 0 = background. Row-major, cols × rows. */
export interface Mask {
  readonly cols: number;
  readonly rows: number;
  readonly data: Uint8Array;
}

/** One letter position on a ring. x is in column units (0 … cols), z in the same units. */
export interface Slot {
  readonly x: number;
  readonly z: number;
  /** Unit normal in the XZ plane. */
  readonly nx: number;
  readonly nz: number;
}

/** A closed elliptical loop built from one horizontal run of flower cells. */
export interface Ring {
  readonly row: number;
  /** Run of flower cells [start, end) in this row. */
  readonly start: number;
  readonly end: number;
  readonly slots: readonly Slot[];
}

/** Language index into LANGUAGES, or HEART_LANG (−1) for ♥. */
export type Lang = -1 | 0 | 1 | 2 | 3 | 4;

/** A character assigned to a ring slot by layoutPhrases. */
export interface PlacedCell {
  readonly ring: number;
  readonly slot: number;
  readonly char: string;
  readonly lang: Lang;
  /** Unique per placed phrase; −1 for ♥. */
  readonly instanceId: number;
}

export type RGB = readonly [r: number, g: number, b: number];

export interface Glyph {
  /** Centered: column − cols/2. */
  readonly x: number;
  /** Up is positive: row 0 (top of the photo) has the largest y. */
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly char: string;
  readonly color: RGB;
  /** Relative luminance 0 … 1 of color. */
  readonly lum: number;
  /** Luminance 0 … 1 of the photo under the letter, before lifting (for Shading). */
  readonly light: number;
  readonly lang: Lang;
  readonly instanceId: number;
}

export interface PhraseCounts {
  /** Whole phrases per language, indexed like LANGUAGES. */
  readonly perLang: readonly number[];
  readonly total: number;
}
