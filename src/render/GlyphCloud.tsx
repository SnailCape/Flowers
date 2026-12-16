import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Mesh, type InstancedBufferGeometry } from 'three';
import type { VisibilityState } from '../lib/opacity';
import type { GlyphBuffers } from '../lib/packGlyphs';
import type { GlyphAtlas } from './glyphAtlas';
import { createGlyphGeometry, setRevealTimes, updateOpacity } from './glyphGeometry';
import { createGlyphMaterial, SHOW_ALL } from './glyphMaterial';

interface GlyphCloudProps {
  buffers: GlyphBuffers;
  atlas: GlyphAtlas;
  visibility: VisibilityState;
  /** Formation intro reveal times for these buffers, or null to show everything. */
  revealFor: (buffers: GlyphBuffers) => Float32Array | null;
  /** Seconds into the intro (huge when no intro is running). Read every frame. */
  introTime: () => number;
}

/** All letters as one instanced geometry, drawn in two passes (away-facing first). */
export function GlyphCloud({ buffers, atlas, visibility, revealFor, introTime }: GlyphCloudProps) {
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

  useFrame(() => {
    // Upload reveal times when an intro starts or ends for these buffers.
    const want = revealFor(buffers);
    if (want !== applied.current) {
      setRevealTimes(geometry, want);
      applied.current = want;
    }
    layer.setTime(introTime());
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
  const time = { value: SHOW_ALL };
  const make = (pass: 0 | 1) => {
    const m = new Mesh(
      geometry,
      createGlyphMaterial(atlas.texture, atlas.gridCols, atlas.gridRows, pass, time),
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
      time.value = t;
    },
    dispose() {
      for (const m of [back, front]) {
        if (!Array.isArray(m.material)) m.material.dispose();
      }
    },
  };
}
