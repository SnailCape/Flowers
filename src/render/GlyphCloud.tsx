import { useEffect, useMemo } from 'react';
import { Mesh } from 'three';
import type { VisibilityState } from '../lib/opacity';
import type { GlyphBuffers } from '../lib/packGlyphs';
import type { GlyphAtlas } from './glyphAtlas';
import { createGlyphGeometry, updateOpacity } from './glyphGeometry';
import { createGlyphMaterial } from './glyphMaterial';

interface GlyphCloudProps {
  buffers: GlyphBuffers;
  atlas: GlyphAtlas;
  visibility: VisibilityState;
}

/** All letters as one instanced geometry, drawn in two passes (away-facing first). */
export function GlyphCloud({ buffers, atlas, visibility }: GlyphCloudProps) {
  const geometry = useMemo(() => createGlyphGeometry(buffers), [buffers]);
  const meshes = useMemo(() => {
    const back = new Mesh(
      geometry,
      createGlyphMaterial(atlas.texture, atlas.gridCols, atlas.gridRows, 0),
    );
    const front = new Mesh(
      geometry,
      createGlyphMaterial(atlas.texture, atlas.gridCols, atlas.gridRows, 1),
    );
    back.renderOrder = 0;
    front.renderOrder = 1;
    for (const m of [back, front]) m.frustumCulled = false;
    return [back, front] as const;
  }, [geometry, atlas]);

  useEffect(() => {
    updateOpacity(geometry, buffers, visibility);
  }, [geometry, buffers, visibility]);

  useEffect(
    () => () => {
      geometry.dispose();
      for (const m of meshes) {
        if (!Array.isArray(m.material)) m.material.dispose();
      }
    },
    [geometry, meshes],
  );

  return (
    <>
      <primitive object={meshes[0]} />
      <primitive object={meshes[1]} />
    </>
  );
}
