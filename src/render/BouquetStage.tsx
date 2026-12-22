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
import { registerCapturer, renderStill } from './capture';
import { globeExtent, globeShape, type GlobeShape } from './globeParts';
import { SnowGlobe } from './SnowGlobe';
import {
  createPointerField,
  pointerCancel,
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
import {
  createZoom,
  easeZoom,
  panBy,
  wheelFactor,
  ZOOM,
  zoomAt,
  type Frame,
  type ZoomView,
} from './zoom';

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

/** Camera state shared by the rig, the motion and the input handlers. */
interface StageView {
  /** Where zoom input wants the view. */
  target: ZoomView;
  /** What the camera shows now (eases toward target). */
  shown: ZoomView;
  /** The framed view at scale 1, refreshed every frame; input maps through it. */
  frame: Frame;
  /** Dome framing and fade, 0–1, easing toward the toggle. */
  globe: number;
}

/** The globe fades out between these zoom levels, so close-up words read clean. */
const GLOBE_ZOOM_FADE = [1.4, 2.6] as const;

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

/** Share of the screen height the finished bouquet fills; the rest is air and caption. */
const FRAME_FILL = 0.8;
/** Lift the bouquet by this share of the half-height, so the caption sits under it. */
const FRAME_LIFT = 0.1;

/**
 * Camera distance that fits the bouquet, and how far to lift it: only when the
 * height decides the fit; on narrow screens there is room under it already.
 */
function fitDistance(
  extent: GlyphBuffers['extent'],
  aspect: number,
): { dist: number; lift: number } {
  const radiusXZ = Math.hypot(extent.x, extent.z);
  // Letters are CELL_H tall, so pad the height by one cell.
  const distH = ((extent.y + 1.8) * 1.04) / FRAME_FILL / HALF_FOV_TAN;
  const distW = (radiusXZ * 1.02) / (HALF_FOV_TAN * aspect);
  // Distances are to the center plane; the nearest letters sit z in front of it.
  const dist = Math.max(distH, distW) + extent.z * 0.5;
  // Fade the lift out as the width takes over, so resizing never jumps.
  const lift = FRAME_LIFT * Math.min(1, Math.max(0, (distH - distW * 0.85) / (distW * 0.15)));
  return { dist, lift };
}

/**
 * The whole-bouquet view for an aspect: camera distance, the height it looks
 * at, and a far plane. globeMix (0–1) blends the framing toward the snow globe.
 */
function framing(
  buffers: GlyphBuffers,
  globeFrame: ReturnType<typeof globeExtent>,
  globeMix: number,
  aspect: number,
  lift = true,
): { end: number; endY: number; far: number } {
  const k = easeInOut(globeMix);
  const b = buffers.extent;
  const extent = {
    x: b.x + (globeFrame.x - b.x) * k,
    y: b.y + (globeFrame.y - b.y) * k,
    z: b.z + (globeFrame.z - b.z) * k,
  };
  const fit = fitDistance(extent, aspect);
  const end = fit.dist;
  // Center on the globe and its base as they fade in.
  const endY = globeFrame.center * k - (lift ? end * HALF_FOV_TAN * fit.lift : 0);
  const far = end + Math.hypot(buffers.extent.x, buffers.extent.z) * 2 + 10;
  return { end, endY, far };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/**
 * Frames the bouquet. During the intro the camera opens close on the first
 * phrase and pulls back to the full view as the rest of the bouquet blooms.
 */
function CameraRig({
  buffers,
  globe,
  introRef,
  introTime,
  viewRef,
  showDome,
}: {
  buffers: GlyphBuffers;
  globe: GlobeShape;
  introRef: RefObject<Intro | null>;
  introTime: () => number;
  viewRef: RefObject<StageView>;
  showDome: boolean;
}) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const globeFrame = useMemo(() => globeExtent(globe), [globe]);
  useFrame(({ camera }, dt) => {
    const cam = camera as PerspectiveCamera;
    const view = viewRef.current;
    const step = Math.min(dt, 0.1);
    // Ease the globe in or out, and the framing with it, so toggling it never jumps.
    const goal = showDome ? 1 : 0;
    view.globe += Math.sign(goal - view.globe) * Math.min(step * 1.6, Math.abs(goal - view.globe));
    const { end, endY, far } = framing(buffers, globeFrame, view.globe, aspect);
    view.frame = { halfH: end * HALF_FOV_TAN, aspect };
    easeZoom(view.shown, view.target, 1 - Math.exp(-step * 12));
    const z = view.shown;
    let target = { x: z.x, y: endY + z.y, z: 0 };
    let dist = end / z.scale;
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
    if (cam.far !== far || cam.near !== 0.5) {
      cam.near = 0.5;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
  });
  return null;
}

/** Lets keepsakes render stills of the bouquet, framed whole at their own shape. */
function CaptureBridge({
  buffers,
  globe,
  viewRef,
}: {
  buffers: GlyphBuffers;
  globe: GlobeShape;
  viewRef: RefObject<StageView>;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const globeFrame = useMemo(() => globeExtent(globe), [globe]);
  useEffect(
    () =>
      registerCapturer((width, height) =>
        renderStill(
          gl,
          scene,
          FOV,
          (cam, aspect) => {
            // A keepsake has its own caption band, so no lift for one on screen.
            const f = framing(buffers, globeFrame, viewRef.current.globe, aspect, false);
            cam.position.set(0, f.endY, f.end);
            cam.lookAt(0, f.endY, 0);
            cam.far = f.far;
          },
          width,
          height,
        ),
      ),
    [gl, scene, buffers, globeFrame, viewRef],
  );
  return null;
}

function Motion({
  group,
  poseRef,
  introRef,
  viewRef,
  motion,
  onIntroDone,
}: {
  group: RefObject<Group | null>;
  poseRef: RefObject<Pose>;
  introRef: RefObject<Intro | null>;
  viewRef: RefObject<StageView>;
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
    // Zoomed in, turn slower so the words under the camera can be read.
    const step = Math.min(dt, 0.1) / viewRef.current.shown.scale ** 1.5;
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

/** Distance between the first two touch points, and their midpoint. */
function pinchOf(points: Map<number, { x: number; y: number }>) {
  const [a, b] = [...points.values()];
  if (!a || !b) return { dist: 1, x: a?.x ?? 0, y: a?.y ?? 0 };
  return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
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
  const showDome = useBouquetStore((s) => s.showDome);
  const shading = useBouquetStore((s) => s.shading);
  const reduced = usePrefersReducedMotion();
  const atlas = useAtlas();
  // The smallest globe around the letters; the camera, the stills and the globe share it.
  const globe = useMemo(() => (bouquet ? globeShape(bouquet.buffers) : null), [bouquet]);
  const group = useRef<Group>(null);
  const pose = useRef<Pose>({ x: 0, y: 0, dragging: false, resumeAt: 0, frozen: false });
  const intro = useRef<Intro | null>(null);
  const clock = useRef<{ elapsedTime: number } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const field = useRef<PointerField>(createPointerField());
  const stage = useRef<HTMLDivElement>(null);
  const view = useRef<StageView>({
    target: createZoom(),
    shown: createZoom(),
    frame: { halfH: 1, aspect: 1 },
    globe: showDome ? 1 : 0,
  });
  const zoomed = useBouquetStore((s) => s.zoomed);
  /** Touch points on the stage, for pinch zoom. */
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; x: number; y: number } | null>(null);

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

  const setZoom = useCallback((next: ZoomView) => {
    view.current.target = next;
    useBouquetStore.getState().set({ zoomed: next.scale > 1.01 });
  }, []);
  const resetZoom = useCallback(() => setZoom(createZoom()), [setZoom]);

  /** Dome visibility this frame: the toggle, the end of the intro, and zoom. */
  const globeAmount = useCallback(() => {
    const v = view.current;
    const intro = clamp01((introTime() - (INTRO.total - 1.8)) / 1.6);
    const [from, to] = GLOBE_ZOOM_FADE;
    const zoom = 1 - clamp01((v.shown.scale - from) / (to - from));
    return easeInOut(v.globe) * intro * zoom;
  }, [introTime]);

  const startIntro = useCallback((buffers: GlyphBuffers) => {
    intro.current = { buffers, plan: planReveal(buffers), startMs: null, frozenAt: null };
    view.current.target = createZoom();
    view.current.shown = createZoom();
    useBouquetStore.getState().set({ zoomed: false });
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

  // Scroll (or trackpad pinch) zooms toward the cursor. Needs a non-passive listener.
  useEffect(() => {
    const el = stage.current;
    if (!el || introPlaying) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      const ny = 1 - ((e.clientY - r.top) / Math.max(1, r.height)) * 2;
      const v = view.current;
      setZoom(zoomAt(v.target, wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey), nx, ny, v.frame));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [introPlaying, setZoom]);

  // + and - zoom on the middle, 0 resets; ignored while typing in a field.
  useEffect(() => {
    if (introPlaying) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const v = view.current;
      if (e.key === '+' || e.key === '=') setZoom(zoomAt(v.target, ZOOM.step, 0, 0, v.frame));
      else if (e.key === '-' || e.key === '_')
        setZoom(zoomAt(v.target, 1 / ZOOM.step, 0, 0, v.frame));
      else if (e.key === '0') setZoom(createZoom());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [introPlaying, setZoom]);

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
    if (e.pointerType === 'touch') touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size >= 2) {
      // A second finger: stop turning and start a pinch.
      pose.current.dragging = false;
      last.current = null;
      pointerCancel(field.current);
      pinch.current = pinchOf(touches.current);
      return;
    }
    pose.current.dragging = true;
    last.current = { x: e.clientX, y: e.clientY };
    if (!introPlaying) pointerDown(field.current, sample(e), performance.now() / 1000);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const before = pinch.current;
    if (before && touches.current.size >= 2) {
      const now = pinchOf(touches.current);
      const r = e.currentTarget.getBoundingClientRect();
      const ndc = (x: number, y: number) => ({
        x: ((x - r.left) / Math.max(1, r.width)) * 2 - 1,
        y: 1 - ((y - r.top) / Math.max(1, r.height)) * 2,
      });
      const a = ndc(before.x, before.y);
      const b = ndc(now.x, now.y);
      const v = view.current;
      if (!introPlaying) {
        const zoomedIn = zoomAt(v.target, now.dist / Math.max(1, before.dist), b.x, b.y, v.frame);
        setZoom(panBy(zoomedIn, b.x - a.x, b.y - a.y, v.frame));
      }
      pinch.current = now;
      return;
    }
    if (!introPlaying) pointerMove(field.current, sample(e));
    const p = pose.current;
    if (!p.dragging || !last.current) return;
    p.y += (e.clientX - last.current.x) * DRAG_SPEED;
    p.x = Math.max(-MAX_TILT, Math.min(MAX_TILT, p.x + (e.clientY - last.current.y) * DRAG_SPEED));
    last.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    if (pinch.current) {
      // Lifting one finger of a pinch neither taps nor turns.
      if (touches.current.size < 2) pinch.current = null;
      pointerCancel(field.current);
    }
    if (!introPlaying) pointerUp(field.current, sample(e), performance.now() / 1000);
    pose.current.dragging = false;
    last.current = null;
    pose.current.resumeAt = (clock.current?.elapsedTime ?? 0) + RESUME_AFTER;
  };

  return (
    <div
      ref={stage}
      className={`relative touch-none select-none ${className ?? ''}`}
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
          {globe && <SnowGlobe globe={globe} amount={globeAmount} reducedMotion={reduced} />}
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
              shading={shading}
            />
          )}
        </group>
        {bouquet && globe && (
          <CameraRig
            buffers={bouquet.buffers}
            globe={globe}
            introRef={intro}
            introTime={introTime}
            viewRef={view}
            showDome={showDome}
          />
        )}
        {bouquet && globe && (
          <CaptureBridge buffers={bouquet.buffers} globe={globe} viewRef={view} />
        )}
        <Motion
          group={group}
          poseRef={pose}
          introRef={intro}
          viewRef={view}
          motion={motion}
          onIntroDone={endIntro}
        />
      </Canvas>
      {zoomed && !introPlaying && (
        <button
          type="button"
          onClick={resetZoom}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-4 left-1/2 min-h-tap -translate-x-1/2 rounded-lg bg-panel/80 px-4 text-sm text-ink backdrop-blur-sm transition-colors duration-150 ease-soft hover:bg-raised focus-visible:outline-2 focus-visible:outline-ink"
        >
          Reset zoom
        </button>
      )}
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
