import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { GlyphBuffers } from '../lib/packGlyphs';
import { createGlobeLayer, createSnowTexture, globeShape } from './globeParts';

interface SnowGlobeProps {
  buffers: GlyphBuffers;
  /** How much of the globe to show this frame, 0–1 (toggle, intro and zoom together). */
  amount: () => number;
  reducedMotion: boolean;
}

/** The snow globe around the bouquet; lives inside the bouquet's turning group. */
export function SnowGlobe({ buffers, amount, reducedMotion }: SnowGlobeProps) {
  const texture = useMemo(() => createSnowTexture(), []);
  const layer = useMemo(() => createGlobeLayer(globeShape(buffers), texture), [buffers, texture]);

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
