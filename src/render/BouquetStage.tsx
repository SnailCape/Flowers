import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Group, PerspectiveCamera } from 'three';
import { searchLanguages } from '../lib/search';
import type { VisibilityState } from '../lib/opacity';
import type { GlyphBuffers } from '../lib/packGlyphs';
import { GLYPH_ALPHABET } from '../lib/phrases';
import { useBouquetStore, type Motion } from '../store/useBouquetStore';
import { buildGlyphAtlas, loadArtFonts, type GlyphAtlas } from './glyphAtlas';
import { GlyphCloud } from './GlyphCloud';

const FOV = 32;
const SPIN_SPEED = 0.5; // rad/s
const RESUME_AFTER = 2.5; // s after the user lets go
const MAX_TILT = 1.2;
const DRAG_SPEED = 0.008; // rad per pixel

/** Rotation the user (or a test) controls; motion modes read and write it. */
interface Pose {
  x: number;
  y: number;
  dragging: boolean;
  /** Clock time when auto-motion may resume. */
  resumeAt: number;
  /** Set by tests through window.__flowers: holds a fixed pose. */
  frozen: boolean;
}

function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function useAtlas(): GlyphAtlas | null {
  const [atlas, setAtlas] = useState<GlyphAtlas | null>(null);
  useEffect(() => {
    let alive = true;
    let built: GlyphAtlas | null = null;
    void loadArtFonts(GLYPH_ALPHABET).then(() => {
      if (!alive) return;
      built = buildGlyphAtlas(GLYPH_ALPHABET);
      setAtlas(built);
    });
    return () => {
      alive = false;
      built?.texture.dispose();
    };
  }, []);
  return atlas;
}

/** Frame the bouquet: fit its height (and width, on narrow screens) with a margin. */
function FitCamera({ buffers }: { buffers: GlyphBuffers }) {
  const get = useThree((s) => s.get);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  useEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const { x, y, z } = buffers.extent;
    const half = Math.tan(((FOV / 2) * Math.PI) / 180);
    // Bounding radius in XZ: the shape turns, so its widest side can face the camera.
    const radiusXZ = Math.hypot(x, z);
    // Letters are CELL_H tall, so pad the height by one cell.
    const distH = ((y + 1.8) * 1.04) / half;
    const distW = (radiusXZ * 1.02) / (half * aspect);
    // Distances are to the bouquet's center plane; the nearest letters sit z in front of it.
    camera.position.set(0, 0, Math.max(distH, distW) + z * 0.5);
    camera.near = 1;
    camera.far = camera.position.z + radiusXZ * 2 + 10;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [buffers, get, aspect]);
  return null;
}

function Motion({
  group,
  poseRef,
  motion,
}: {
  group: RefObject<Group | null>;
  poseRef: RefObject<Pose>;
  motion: Motion;
}) {
  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const p = poseRef.current;
    const t = state.clock.elapsedTime;
    const auto = !p.frozen && !p.dragging && t >= p.resumeAt;
    const step = Math.min(dt, 0.1);
    if (auto && motion === 'spin') {
      p.y += SPIN_SPEED * step;
      p.x += (0 - p.x) * Math.min(1, step * 1.5);
    } else if (auto && motion === 'sway') {
      const ty = Math.sin(t * 0.6) * 0.6;
      const tx = Math.sin(t * 0.45) * 0.08;
      const k = Math.min(1, step * 2);
      p.y += (ty - p.y) * k;
      p.x += (tx - p.x) * k;
    }
    // Keep y bounded so a long spin never loses float precision.
    if (p.y > Math.PI * 2) p.y -= Math.PI * 2;
    g.rotation.set(p.x, p.y, 0);
  });
  return null;
}

interface BouquetStageProps {
  className?: string;
  /** Gift mode: always spin unless reduced motion is on. */
  motionOverride?: Motion;
}

export function BouquetStage({ className, motionOverride }: BouquetStageProps) {
  const bouquet = useBouquetStore((s) => s.bouquet);
  const storeMotion = useBouquetStore((s) => s.motion);
  const visible = useBouquetStore((s) => s.visible);
  const showHearts = useBouquetStore((s) => s.showHearts);
  const search = useBouquetStore((s) => s.search);
  const reduced = usePrefersReducedMotion();
  const atlas = useAtlas();
  const group = useRef<Group>(null);
  const pose = useRef<Pose>({ x: 0, y: 0, dragging: false, resumeAt: 0, frozen: false });
  const clock = useRef<{ elapsedTime: number } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  const motion: Motion = reduced ? 'still' : (motionOverride ?? storeMotion);
  const visibility = useMemo<VisibilityState>(
    () => ({ visible, showHearts, searchHits: searchLanguages(search) }),
    [visible, showHearts, search],
  );

  // Test hook (dev only): hold the bouquet at a fixed rotation for screenshots.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const api = {
      setRotation(y: number, x = 0) {
        Object.assign(pose.current, { frozen: true, y, x });
      },
      release() {
        pose.current.frozen = false;
      },
      get ready() {
        return useBouquetStore.getState().bouquet !== null && atlas !== null;
      },
    };
    Object.assign(window, { __flowers: api });
  }, [pose, atlas]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pose.current.dragging = true;
    last.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = pose.current;
    if (!p.dragging || !last.current) return;
    p.y += (e.clientX - last.current.x) * DRAG_SPEED;
    p.x = Math.max(-MAX_TILT, Math.min(MAX_TILT, p.x + (e.clientY - last.current.y) * DRAG_SPEED));
    last.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = () => {
    pose.current.dragging = false;
    last.current = null;
    pose.current.resumeAt = (clock.current?.elapsedTime ?? 0) + RESUME_AFTER;
  };

  return (
    <div
      className={`touch-none select-none ${className ?? ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <Canvas
        dpr={[1, 2]}
        camera={{ fov: FOV, position: [0, 0, 300] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={(state) => {
          clock.current = state.clock;
        }}
        aria-hidden
      >
        <group ref={group}>
          {bouquet && atlas && (
            <GlyphCloud buffers={bouquet.buffers} atlas={atlas} visibility={visibility} />
          )}
        </group>
        {bouquet && <FitCamera buffers={bouquet.buffers} />}
        <Motion group={group} poseRef={pose} motion={motion} />
      </Canvas>
    </div>
  );
}
