import type { GlyphBuffers } from './packGlyphs';

/** Timing of the formation intro, in seconds. */
export const INTRO = {
  /** The first "I love you" is alone on screen for this long. */
  hold: 1.4,
  /** Then the rest of the bouquet blooms outward over this long. */
  grow: 5.6,
  /** Each phrase fades in over this long. */
  fade: 0.45,
  /** ♥ fill arrives just after the phrases around it. */
  heartLag: 0.12,
  /** Whole intro, including the camera settling. */
  total: 8,
} as const;

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface RevealPlan {
  /** Seconds after the intro starts at which each glyph begins to fade in. */
  readonly times: Float32Array;
  /** Instance id of the first phrase, or −1 if the bouquet has no phrases. */
  readonly seedInstance: number;
  /** Center and width of the first phrase, for framing the opening shot. */
  readonly seedCenter: Vec3;
  readonly seedWidth: number;
}

const ENGLISH = 0;

/**
 * Plan the formation: start from one English "I love you" that faces the
 * viewer near the upper middle (where the flowers usually are), then reveal
 * every other phrase whole, earlier the closer it is to that first one.
 */
export function planReveal(b: GlyphBuffers, timing = INTRO): RevealPlan {
  const times = new Float32Array(b.count);
  if (b.count === 0) {
    return { times, seedInstance: -1, seedCenter: { x: 0, y: 0, z: 0 }, seedWidth: 1 };
  }

  // Per-instance centroid, average facing and horizontal extent.
  let maxId = -1;
  for (let i = 0; i < b.count; i++) maxId = Math.max(maxId, b.instanceId[i] ?? -1);
  const n = maxId + 1;
  const sx = new Float64Array(n);
  const sy = new Float64Array(n);
  const sz = new Float64Array(n);
  const snz = new Float64Array(n);
  const count = new Uint32Array(n);
  const minX = new Float64Array(n).fill(Infinity);
  const maxX = new Float64Array(n).fill(-Infinity);
  const langOf = new Int8Array(n).fill(-1);
  for (let i = 0; i < b.count; i++) {
    const id = b.instanceId[i] ?? -1;
    if (id < 0) continue;
    const x = b.position[i * 3] ?? 0;
    sx[id] = (sx[id] ?? 0) + x;
    sy[id] = (sy[id] ?? 0) + (b.position[i * 3 + 1] ?? 0);
    sz[id] = (sz[id] ?? 0) + (b.position[i * 3 + 2] ?? 0);
    snz[id] = (snz[id] ?? 0) + (b.normal[i * 2 + 1] ?? 0);
    count[id] = (count[id] ?? 0) + 1;
    minX[id] = Math.min(minX[id] ?? Infinity, x);
    maxX[id] = Math.max(maxX[id] ?? -Infinity, x);
    langOf[id] = b.lang[i] ?? -1;
  }
  const center = (id: number): Vec3 => {
    const c = count[id] || 1;
    return { x: (sx[id] ?? 0) / c, y: (sy[id] ?? 0) / c, z: (sz[id] ?? 0) / c };
  };

  // Seed: a front-facing English phrase closest to the upper middle front.
  const target: Vec3 = { x: 0, y: b.extent.y * 0.3, z: b.extent.z };
  let seed = -1;
  let best = Infinity;
  for (const wantEnglish of [true, false]) {
    for (let id = 0; id < n; id++) {
      if (!count[id] || (wantEnglish && langOf[id] !== ENGLISH)) continue;
      if ((snz[id] ?? 0) / (count[id] ?? 1) < 0.6) continue;
      const d = dist(center(id), target);
      if (d < best) {
        best = d;
        seed = id;
      }
    }
    if (seed >= 0) break;
  }

  // Without any phrase, grow from the glyph nearest the target instead.
  let seedCenter: Vec3;
  if (seed >= 0) {
    seedCenter = center(seed);
  } else {
    let nearest = 0;
    let nd = Infinity;
    for (let i = 0; i < b.count; i++) {
      const d = dist(glyphPos(b, i), target);
      if (d < nd) {
        nd = d;
        nearest = i;
      }
    }
    seedCenter = glyphPos(b, nearest);
  }

  // Order phrases by distance from the first one, then space them by rank on
  // an easing curve: the first few arrive one at a time, then more and more.
  // (Spacing by raw distance would flood the frame at once, because the
  // amount of bouquet within a distance grows with its square.)
  const phraseDist: { id: number; d: number }[] = [];
  for (let id = 0; id < n; id++) {
    if (count[id] && id !== seed) phraseDist.push({ id, d: dist(center(id), seedCenter) });
  }
  phraseDist.sort((a, b2) => a.d - b2.d);
  const timeOf = new Float32Array(n);
  const last = Math.max(1, phraseDist.length - 1);
  phraseDist.forEach(({ id }, rank) => {
    timeOf[id] = timing.hold + timing.grow * (rank / last) ** RANK_EASE;
  });
  const sortedD = phraseDist.map((p) => p.d);
  const sortedT = phraseDist.map((p) => timeOf[p.id] ?? timing.hold);

  for (let i = 0; i < b.count; i++) {
    const id = b.instanceId[i] ?? -1;
    if (id >= 0) {
      times[i] = id === seed ? 0 : (timeOf[id] ?? timing.hold);
    } else {
      // ♥ fill: the time of phrases at the same distance, a moment later.
      const t = timeAtDistance(sortedD, sortedT, dist(glyphPos(b, i), seedCenter), timing);
      times[i] = Math.min(timing.hold + timing.grow, t) + timing.heartLag;
    }
  }

  const seedWidth = seed >= 0 ? (maxX[seed] ?? 0) - (minX[seed] ?? 0) + 1 : 1;
  return { times, seedInstance: seed, seedCenter, seedWidth };
}

/** Below 1: slow start, quickening finish (rank fraction → time fraction). */
const RANK_EASE = 0.45;

/** Reveal time for a point at distance d, read off the phrases' distance → time curve. */
function timeAtDistance(
  sortedD: readonly number[],
  sortedT: readonly number[],
  d: number,
  timing: typeof INTRO,
): number {
  if (sortedD.length === 0) return timing.hold;
  let lo = 0;
  let hi = sortedD.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((sortedD[mid] ?? 0) < d) lo = mid + 1;
    else hi = mid;
  }
  return sortedT[lo] ?? timing.hold;
}

function glyphPos(b: GlyphBuffers, i: number): Vec3 {
  return {
    x: b.position[i * 3] ?? 0,
    y: b.position[i * 3 + 1] ?? 0,
    z: b.position[i * 3 + 2] ?? 0,
  };
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
