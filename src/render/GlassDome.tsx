import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { GlyphBuffers } from '../lib/packGlyphs';
import { createDomeLayer, createSparkleTexture, domeShape } from './domeParts';

interface GlassDomeProps {
  buffers: GlyphBuffers;
  /** How much of the dome to show this frame, 0–1 (toggle, intro and zoom together). */
  amount: () => number;
  reducedMotion: boolean;
}

/** The bell jar and its sparkles; lives inside the bouquet's turning group. */
export function GlassDome({ buffers, amount, reducedMotion }: GlassDomeProps) {
  const texture = useMemo(() => createSparkleTexture(), []);
  const layer = useMemo(
    () => createDomeLayer(domeShape(buffers.extent), texture),
    [buffers, texture],
  );

  useFrame(({ clock }) => layer.update(amount(), clock.elapsedTime, reducedMotion ? 0 : 1));

  useEffect(() => () => layer.dispose(), [layer]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <>
      {layer.meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}
