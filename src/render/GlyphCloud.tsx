import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Mesh, type InstancedBufferGeometry } from 'three';
import type { VisibilityState } from '../lib/opacity';
import type { GlyphBuffers } from '../lib/packGlyphs';
import type { GlyphAtlas } from './glyphAtlas';
import { createGlyphGeometry, setRevealTimes, updateOpacity } from './glyphGeometry';
import { createGlyphMaterial, createSharedUniforms, NO_FOCUS } from './glyphMaterial';
import type { PointerField } from './pointerField';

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
  /** Cursor, held finger and tap ripples, written by the stage's pointer handlers. */
  pointerRef: RefObject<PointerField>;
  /** Reduced motion: touch brightens letters and grows them gently; no lift or ripples. */
  reducedMotion: boolean;
  /** Shading slider, 0–100. */
  shading: number;
}

/** Seconds for the cursor glow to fade in or out. */
const HOVER_FADE = 0.25;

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
  pointerRef,
  reducedMotion,
  shading,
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

  useFrame(({ size }, dt) => {
    // Upload reveal times when an intro starts or ends for these buffers.
    const want = revealFor(buffers);
    if (want !== applied.current) {
      setRevealTimes(geometry, want);
      applied.current = want;
    }
    layer.setTime(introTime());
    layer.setShade(shading / 100);
    layer.stepFocus(focusLang ?? NO_FOCUS, Math.min(dt, 0.1) / FOCUS_FADE);
    layer.stepPointer(pointerRef.current, {
      step: Math.min(dt, 0.1) / HOVER_FADE,
      width: size.width,
      height: size.height,
      now: performance.now() / 1000,
      motion: reducedMotion ? 0 : 1,
    });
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
      createGlyphMaterial(
        atlas.texture,
        atlas.gridCols,
        atlas.gridRows,
        atlas.perWeight,
        pass,
        shared,
      ),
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
    setShade(k: number) {
      shared.uShade.value = k;
    },
    /** Copy the pointer field into the uniforms and ease the cursor glow in or out. */
    stepPointer(
      field: PointerField,
      f: { step: number; width: number; height: number; now: number; motion: number },
    ) {
      const u = shared;
      u.uPointer.value.set(field.x, field.y);
      const goal = field.hover ? 1 : 0;
      u.uHover.value +=
        Math.sign(goal - u.uHover.value) * Math.min(f.step, Math.abs(goal - u.uHover.value));
      u.uResolution.value.set(f.width, f.height);
      // About a phrase's width on a phone, a little more on big screens.
      u.uReach.value = Math.min(190, Math.max(90, Math.min(f.width, f.height) * 0.16));
      u.uRipples.value.set(field.ripples);
      u.uNow.value = f.now;
      u.uMotion.value = f.motion;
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
