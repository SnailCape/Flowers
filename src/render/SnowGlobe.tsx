import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { createGlobeLayer, createSnowTexture, type GlobeShape } from './globeParts';

interface SnowGlobeProps {
  globe: GlobeShape;
  /** How much of the globe to show this frame, 0–1 (toggle, intro and zoom together). */
  amount: () => number;
  reducedMotion: boolean;
}

/** The snow globe around the bouquet; lives inside the bouquet's turning group. */
export function SnowGlobe({ globe, amount, reducedMotion }: SnowGlobeProps) {
  const texture = useMemo(() => createSnowTexture(), []);
  const layer = useMemo(() => createGlobeLayer(globe, texture), [globe, texture]);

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
