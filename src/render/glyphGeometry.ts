import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  DynamicDrawUsage,
} from 'three';
import { baseOpacity, type VisibilityState } from '../lib/opacity';
import { langAt, type GlyphBuffers } from '../lib/packGlyphs';

/** One unit quad, instanced once per letter. */
export function createGlyphGeometry(b: GlyphBuffers): InstancedBufferGeometry {
  const quad = new PlaneGeometry(1, 1);
  const geo = new InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  geo.setAttribute('aOffset', new InstancedBufferAttribute(b.position, 3));
  geo.setAttribute('aNormal', new InstancedBufferAttribute(b.normal, 2));
  geo.setAttribute('aColor', new InstancedBufferAttribute(b.color, 3, true));
  geo.setAttribute('aGlyph', new InstancedBufferAttribute(new Float32Array(b.glyph), 1));
  const opacity = new InstancedBufferAttribute(new Float32Array(b.count), 1);
  opacity.setUsage(DynamicDrawUsage);
  geo.setAttribute('aOpacity', opacity);
  geo.setAttribute('aReveal', new InstancedBufferAttribute(new Float32Array(b.count), 1));
  geo.setAttribute('aLang', new InstancedBufferAttribute(Float32Array.from(b.lang), 1));
  geo.setAttribute('aLight', new InstancedBufferAttribute(b.light, 1, true));
  geo.instanceCount = b.count;
  quad.dispose();
  return geo;
}

/** Rewrite only the opacity attribute (filters, ♥, search). */
export function updateOpacity(
  geo: InstancedBufferGeometry,
  b: GlyphBuffers,
  s: VisibilityState,
): void {
  const attr = geo.getAttribute('aOpacity');
  if (!(attr instanceof InstancedBufferAttribute)) return;
  const arr = attr.array as Float32Array;
  // Only six distinct values: precompute per language.
  const byLang = new Map<number, number>();
  for (const lang of [-1, 0, 1, 2, 3, 4] as const) byLang.set(lang, baseOpacity(lang, s));
  for (let i = 0; i < b.count; i++) arr[i] = byLang.get(langAt(b, i)) ?? 0;
  attr.needsUpdate = true;
}

/** Per-letter reveal times for the formation intro; null resets to "all shown at once". */
export function setRevealTimes(geo: InstancedBufferGeometry, times: Float32Array | null): void {
  const attr = geo.getAttribute('aReveal');
  if (!(attr instanceof InstancedBufferAttribute)) return;
  const arr = attr.array as Float32Array;
  if (times && times.length === arr.length) arr.set(times);
  else arr.fill(0);
  attr.needsUpdate = true;
}
