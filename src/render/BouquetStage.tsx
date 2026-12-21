import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Group, PerspectiveCamera } from 'three';
import type { VisibilityState } from '../lib/opacity';
import type { GlyphBuffers } from '../lib/packGlyphs';
import { GLYPH_ALPHABET } from '../lib/phrases';
import { INTRO, planReveal, type RevealPlan } from '../lib/reveal';
import { searchLanguages } from '../lib/search';
import { useBouquetStore, type Motion } from '../store/useBouquetStore';
import { buildGlyphAtlas, loadArtFonts, type GlyphAtlas } from './glyphAtlas';
import {
  createPointerField,
  pointerDown,
  pointerLeave,
  pointerMove,
  pointerUp,
  type PointerField,
  type PointerSample,
} from './pointerField';
import { GlyphCloud } from './GlyphCloud';
import { SHOW_ALL } from './glyphMaterial';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const FOV = 32;
const HALF_FOV_TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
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

/** A running formation intro for one set of buffers. */
interface Intro {
  readonly buffers: GlyphBuffers;
  readonly plan: RevealPlan;
  /** performance.now() of the first frame; null until it is drawn. */
  startMs: number | null;
  /** Dev hook: hold the intro at this time (seconds). */
  frozenAt: number | null;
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

/** Camera distance that fits the whole bouquet: its height, and its turning width. */
/** Share of the screen height the finished bouquet fills; the rest is air and caption. */
const FRAME_FILL = 0.8;
/** Lift the bouquet by this share of the half-height, so the caption sits under it. */
const FRAME_LIFT = 0.1;

function fitDistance(extent: GlyphBuffers['extent'], aspect: number): number {
  const radiusXZ = Math.hypot(extent.x, extent.z);
  // Letters are CELL_H tall, so pad the height by one cell.
  const distH = ((extent.y + 1.8) * 1.04) / FRAME_FILL / HALF_FOV_TAN;
  const distW = (radiusXZ * 1.02) / (HALF_FOV_TAN * aspect);
  // Distances are to the center plane; the nearest letters sit z in front of it.
  return Math.max(distH, distW) + extent.z * 0.5;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/**
 * Frames the bouquet. During the intro the camera opens close on the first
 * phrase and pulls back to the full view as the rest of the bouquet blooms.
 */
function CameraRig({
  buffers,
  introRef,
  introTime,
}: {
  buffers: GlyphBuffers;
  introRef: RefObject<Intro | null>;
  introTime: () => number;
}) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  useFrame(({ camera }) => {
    const cam = camera as PerspectiveCamera;
    const end = fitDistance(buffers.extent, aspect);
    const endY = -end * HALF_FOV_TAN * FRAME_LIFT;
    let target = { x: 0, y: endY, z: 0 };
    let dist = end;
    const intro = introRef.current;
    if (intro && intro.buffers === buffers) {
      const s = intro.plan.seedCenter;
      const startDist = Math.max(
        (intro.plan.seedWidth * 0.5 * 1.6) / (HALF_FOV_TAN * aspect),
        (1.8 * 4) / HALF_FOV_TAN,
      );
      const from = INTRO.hold * 0.7;
      const k = easeInOut(clamp01((introTime() - from) / (INTRO.total - 0.6 - from)));
      target = { x: s.x * (1 - k), y: s.y + (endY - s.y) * k, z: s.z * (1 - k) };
      dist = s.z + startDist + (end - s.z - startDist) * k;
    }
    cam.position.set(target.x, target.y, dist);
    cam.lookAt(target.x, target.y, target.z);
    const far = end + Math.hypot(buffers.extent.x, buffers.extent.z) * 2 + 10;
    if (cam.far !== far || cam.near !== 0.5) {
      cam.near = 0.5;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
  });
  return null;
}

function Motion({
  group,
  poseRef,
  introRef,
  motion,
  onIntroDone,
}: {
  group: RefObject<Group | null>;
  poseRef: RefObject<Pose>;
  introRef: RefObject<Intro | null>;
  motion: Motion;
  onIntroDone: () => void;
}) {
  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const p = poseRef.current;
    const t = state.clock.elapsedTime;

    const intro = introRef.current;
    if (intro) {
      if (intro.startMs === null) intro.startMs = performance.now();
      const elapsed = (performance.now() - intro.startMs) / 1000;
      if (intro.frozenAt === null && elapsed >= INTRO.total) onIntroDone();
      // The bouquet faces the viewer while it forms.
      g.rotation.set(p.x, p.y, 0);
      return;
    }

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

/** Pointer event → normalized device coordinates within the stage. */
function sample(e: React.PointerEvent<HTMLElement>): PointerSample {
  const r = e.currentTarget.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1,
    y: 1 - ((e.clientY - r.top) / Math.max(1, r.height)) * 2,
    cx: e.clientX,
    cy: e.clientY,
    touch: e.pointerType === 'touch',
  };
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
  const introPlaying = useBouquetStore((s) => s.introPlaying);
  const focusLang = useBouquetStore((s) => s.focusLang);
  const reduced = usePrefersReducedMotion();
  const atlas = useAtlas();
  const group = useRef<Group>(null);
  const pose = useRef<Pose>({ x: 0, y: 0, dragging: false, resumeAt: 0, frozen: false });
  const intro = useRef<Intro | null>(null);
  const clock = useRef<{ elapsedTime: number } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const field = useRef<PointerField>(createPointerField());

  const motion: Motion = reduced ? 'still' : (motionOverride ?? storeMotion);
  const visibility = useMemo<VisibilityState>(
    () => ({ visible, showHearts, searchHits: searchLanguages(search) }),
    [visible, showHearts, search],
  );

  const introTime = useCallback(() => {
    const i = intro.current;
    if (!i) return SHOW_ALL;
    if (i.frozenAt !== null) return i.frozenAt;
    return i.startMs === null ? 0 : (performance.now() - i.startMs) / 1000;
  }, []);
  const revealFor = useCallback(
    (buffers: GlyphBuffers) =>
      intro.current?.buffers === buffers ? intro.current.plan.times : null,
    [],
  );

  const startIntro = useCallback((buffers: GlyphBuffers) => {
    intro.current = { buffers, plan: planReveal(buffers), startMs: null, frozenAt: null };
    Object.assign(pose.current, { x: 0, y: 0, frozen: false });
    useBouquetStore.getState().setIntroPlaying(true);
  }, []);
  const endIntro = useCallback(() => {
    if (!intro.current) return;
    intro.current = null;
    // Start turning right away; the bouquet has just been revealed facing the viewer.
    pose.current.resumeAt = clock.current?.elapsedTime ?? 0;
    useBouquetStore.getState().setIntroPlaying(false);
  }, []);

  // Play the formation for a new photo's first bouquet. Slider rebuilds just swap in.
  useEffect(() => {
    if (!bouquet || !atlas) return;
    const wanted = useBouquetStore.getState().takeIntro(bouquet.photoVersion);
    if (wanted && !reduced && bouquet.buffers.count > 0) startIntro(bouquet.buffers);
    else if (intro.current && intro.current.buffers !== bouquet.buffers) endIntro();
    else if (!intro.current) useBouquetStore.getState().setIntroPlaying(false);
  }, [bouquet, atlas, reduced, startIntro, endIntro]);

  // Any key, click or tap skips the intro.
  useEffect(() => {
    if (!introPlaying) return;
    const skip = () => endIntro();
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [introPlaying, endIntro]);

  // Esc lets go of a focused language.
  useEffect(() => {
    if (focusLang === null) return;
    const clear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useBouquetStore.getState().toggleFocus(null);
    };
    window.addEventListener('keydown', clear);
    return () => window.removeEventListener('keydown', clear);
  }, [focusLang]);

  // Test hooks (dev only): fixed poses and intro times for screenshots.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const api = {
      setRotation(y: number, x = 0) {
        endIntro();
        Object.assign(pose.current, { frozen: true, y, x });
      },
      release() {
        pose.current.frozen = false;
      },
      replayIntro() {
        const b = useBouquetStore.getState().bouquet;
        if (b) startIntro(b.buffers);
      },
      introAt(seconds: number) {
        if (intro.current) intro.current.frozenAt = seconds;
      },
      skipIntro: endIntro,
      get ready() {
        return useBouquetStore.getState().bouquet !== null && atlas !== null;
      },
    };
    Object.assign(window, { __flowers: api });
  }, [pose, atlas, startIntro, endIntro]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      // Keep receiving moves when a drag leaves the stage. Browsers can refuse
      // (e.g. the pointer is already gone); the press itself still counts.
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Dragging still works while the pointer stays over the stage.
    }
    pose.current.dragging = true;
    last.current = { x: e.clientX, y: e.clientY };
    if (!introPlaying) pointerDown(field.current, sample(e), performance.now() / 1000);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!introPlaying) pointerMove(field.current, sample(e));
    const p = pose.current;
    if (!p.dragging || !last.current) return;
    p.y += (e.clientX - last.current.x) * DRAG_SPEED;
    p.x = Math.max(-MAX_TILT, Math.min(MAX_TILT, p.x + (e.clientY - last.current.y) * DRAG_SPEED));
    last.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!introPlaying) pointerUp(field.current, sample(e), performance.now() / 1000);
    pose.current.dragging = false;
    last.current = null;
    pose.current.resumeAt = (clock.current?.elapsedTime ?? 0) + RESUME_AFTER;
  };

  return (
    <div
      className={`relative touch-pan-y select-none ${className ?? ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => pointerLeave(field.current)}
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
            <GlyphCloud
              buffers={bouquet.buffers}
              atlas={atlas}
              visibility={visibility}
              revealFor={revealFor}
              introTime={introTime}
              focusLang={focusLang}
              pointerRef={field}
              reducedMotion={reduced}
            />
          )}
        </group>
        {bouquet && <CameraRig buffers={bouquet.buffers} introRef={intro} introTime={introTime} />}
        <Motion
          group={group}
          poseRef={pose}
          introRef={intro}
          motion={motion}
          onIntroDone={endIntro}
        />
      </Canvas>
      {introPlaying && (
        <button
          type="button"
          onClick={endIntro}
          className="absolute right-4 bottom-4 min-h-11 rounded-lg px-4 text-sm text-soft transition-colors duration-150 ease-soft hover:bg-ink/8 hover:text-ink"
        >
          Skip
        </button>
      )}
    </div>
  );
}
