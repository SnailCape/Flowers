import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Mesh, type InstancedBufferGeometry } from 'three';
import type { VisibilityState } from '../lib/opacity';
import type { GlyphBuffers } from '../lib/packGlyphs';
import type { GlyphAtlas } from './glyphAtlas';
import { createGlyphGeometry, setRevealTimes, updateOpacity } from './glyphGeometry';
import { createGlyphMaterial, createSharedUniforms, NO_FOCUS } from './glyphMaterial';

interface GlyphCloudProps {
  buffers: GlyphBuffers;
  atlas: GlyphAtlas;
  visibility: VisibilityState;
  /** Formation intro reveal times for these buffers, or null to show everything. */
  revealFor: (buffers: GlyphBuffers) => Float32Array | null;
  /** Seconds into the intro (huge when no intro is running). Read every frame. */
  introTime: () => number;
  /** Language whose phrases glow while the rest dim, or null. */
  focusLang: number | null;
}

/** Seconds for the focus glow to fade fully in or out. */
const FOCUS_FADE = 0.35;

/** All letters as one instanced geometry, drawn in two passes (away-facing first). */
export function GlyphCloud({
  buffers,
  atlas,
  visibility,
  revealFor,
  introTime,
  focusLang,
}: GlyphCloudProps) {
  const geometry = useMemo(() => createGlyphGeometry(buffers), [buffers]);
  /** Reveal times currently uploaded; undefined = not yet uploaded for this geometry. */
  const applied = useRef<Float32Array | null | undefined>(undefined);
  const layer = useMemo(() => createLayer(geometry, atlas), [geometry, atlas]);

  useEffect(() => {
    updateOpacity(geometry, buffers, visibility);
  }, [geometry, buffers, visibility]);

  useEffect(() => {
    applied.current = undefined;
  }, [geometry]);

  useFrame((_, dt) => {
    // Upload reveal times when an intro starts or ends for these buffers.
    const want = revealFor(buffers);
    if (want !== applied.current) {
      setRevealTimes(geometry, want);
      applied.current = want;
    }
    layer.setTime(introTime());
    layer.stepFocus(focusLang ?? NO_FOCUS, Math.min(dt, 0.1) / FOCUS_FADE);
  });

  useEffect(
    () => () => {
      geometry.dispose();
      layer.dispose();
    },
    [geometry, layer],
  );

  return (
    <>
      <primitive object={layer.back} />
      <primitive object={layer.front} />
    </>
  );
}

/** Both passes over one geometry, sharing one intro clock. */
function createLayer(geometry: InstancedBufferGeometry, atlas: GlyphAtlas) {
  const shared = createSharedUniforms();
  const make = (pass: 0 | 1) => {
    const m = new Mesh(
      geometry,
      createGlyphMaterial(atlas.texture, atlas.gridCols, atlas.gridRows, pass, shared),
    );
    m.renderOrder = pass;
    m.frustumCulled = false;
    return m;
  };
  const back = make(0);
  const front = make(1);
  return {
    back,
    front,
    setTime(t: number) {
      shared.uTime.value = t;
    },
    /**
     * Ease the focus toward `target`. Switching languages fades the old one
     * out before the new one fades in, so the glow never jumps.
     */
    stepFocus(target: number, step: number) {
      const { uFocusLang, uFocus } = shared;
      if (uFocusLang.value !== target && uFocus.value > 0) {
        uFocus.value = Math.max(0, uFocus.value - step);
        return;
      }
      uFocusLang.value = target;
      const goal = target === NO_FOCUS ? 0 : 1;
      uFocus.value +=
        Math.sign(goal - uFocus.value) * Math.min(step, Math.abs(goal - uFocus.value));
    },
    dispose() {
      for (const m of [back, front]) {
        if (!Array.isArray(m.material)) m.material.dispose();
      }
    },
  };
}
