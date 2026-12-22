import { NormalBlending, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import { INTRO } from '../lib/reveal';
import { NO_RIPPLE, RIPPLE_SLOTS } from './pointerField';
import { CELL_H } from '../lib/types';

/**
 * Billboarded, tinted letters. Each instance has a center, an XZ normal, a
 * color, an atlas cell and a base opacity. Facing = the normal rotated into
 * view space (its z): letters facing the viewer get × (0.35 + 0.65·facing),
 * letters facing away × 0.07.
 *
 * Draw order without sorting: the same geometry is drawn twice. Pass 0 keeps
 * only the letters facing away, pass 1 only those facing the viewer, and pass
 * 0 renders first. Dropped letters are moved outside the clip volume in the
 * vertex shader, so they cost no fragment work.
 *
 * Formation intro: each letter has a reveal time (aReveal, seconds). It fades
 * in and grows from 60% size once uTime passes it. The first phrase (reveal 0)
 * starts candle-gold and turns to its photo color as the bouquet grows. Outside
 * the intro uTime is huge, so everything is simply shown.
 *
 * Language focus: uFocusLang picks one language (aLang) and uFocus (0 … 1)
 * fades the effect in. Its letters come to full strength, grow 18%, brighten
 * and get a soft halo; every other letter (♥ included) dims to 15%.
 *
 * Touch: front-facing letters near the cursor or a held finger (uPointer,
 * faded by uHover) lift toward the viewer, grow and brighten, falling off
 * over uReach screen pixels. Each tap sends a ring outward (uRipples: x, y,
 * start time); letters on the ring do the same as it passes. uMotion = 0
 * (reduced motion) keeps the brightening and a gentle grow, without lift or rings.
 *
 * Shading: aLight is the photo's own brightness under each letter. uShade
 * (0 … 1, the Shading slider) darkens letters in the photo's shadows by up to
 * SHADE.dim, and blends them toward the black (900) weight of the atlas, so a
 * dim phrase still carries enough ink to read on the black stage.
 */
/** Shading at full strength: how much the darkest letters dim, and where the weight blend runs. */
export const SHADE = { dim: 0.55, boldFrom: 0.12, boldTo: 0.6 } as const;
/** Ring waves from taps: seconds alive, speed and ring half-width in screen px. */
export const RIPPLE = { life: 1.8, speed: 480, width: 46 } as const;
/** Cursor touch: lift toward the viewer (world units) and extra size at full strength. */
export const TOUCH = { lift: 8, grow: 0.9 } as const;

const vertexShader = /* glsl */ `
  uniform vec2 uGrid;
  uniform vec2 uSize;
  uniform float uPass;
  uniform float uTime;
  uniform float uFade;
  uniform float uHold;
  uniform vec3 uGold;
  uniform float uFocusLang;
  uniform float uFocus;
  uniform vec2 uPointer;
  uniform float uHover;
  uniform float uReach;
  uniform vec2 uResolution;
  uniform vec3 uRipples[${RIPPLE_SLOTS}];
  uniform float uNow;
  uniform float uMotion;
  uniform float uShade;
  uniform float uBold;

  const float RIPPLE_LIFE = ${RIPPLE.life.toFixed(2)};
  const float RIPPLE_SPEED = ${RIPPLE.speed.toFixed(1)};
  const float RIPPLE_WIDTH = ${RIPPLE.width.toFixed(1)};
  const float LIFT = ${TOUCH.lift.toFixed(2)};
  const float GROW = ${TOUCH.grow.toFixed(2)};

  /** Atlas coordinates of this corner of the quad, in atlas cell i. */
  vec2 cellUv(float i) {
    float col = mod(i, uGrid.x);
    float row = floor(i / uGrid.x);
    return vec2((col + uv.x) / uGrid.x, 1.0 - (row + 1.0 - uv.y) / uGrid.y);
  }

  /** How strongly the cursor and any passing ripple touch a letter at screen point sp. */
  float touchAt(vec2 sp) {
    vec2 px = 0.5 * uResolution;
    float h = 1.0 - smoothstep(0.0, uReach, length((sp - uPointer) * px));
    float k = h * h * uHover;
    for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
      float t = uNow - uRipples[i].z;
      if (t <= 0.0 || t >= RIPPLE_LIFE) continue;
      float d = length((sp - uRipples[i].xy) * px) - t * RIPPLE_SPEED;
      float ring = exp(-d * d / (RIPPLE_WIDTH * RIPPLE_WIDTH)) * (1.0 - t / RIPPLE_LIFE);
      k = max(k, ring * uMotion);
    }
    return k;
  }

  attribute vec3 aOffset;
  attribute vec2 aNormal;
  attribute vec3 aColor;
  attribute float aGlyph;
  attribute float aOpacity;
  attribute float aReveal;
  attribute float aLang;
  attribute float aLight;

  varying vec2 vUv;
  varying vec2 vUvBold;
  varying float vBold;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlow;

  void main() {
    vec3 n = normalize(normalMatrix * vec3(aNormal.x, 0.0, aNormal.y));
    float facing = n.z;
    bool front = facing > 0.0;
    float shown = smoothstep(aReveal, aReveal + uFade, uTime);
    float focused = 1.0 - step(0.5, abs(aLang - uFocusLang));
    float glow = focused * uFocus;
    // A focused language shows even if it was filtered off or missed a search.
    float base = mix(aOpacity, 1.0, glow);
    if (base <= 0.0 || shown <= 0.0 || front != (uPass > 0.5)) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float dim = mix(1.0, 0.15, uFocus * (1.0 - focused));
    vAlpha = base * (front ? 0.35 + 0.65 * facing : 0.07) * shown * dim;
    float gold = (1.0 - step(0.0001, aReveal)) * (1.0 - smoothstep(uHold, uHold + 1.6, uTime));
    float shade = uShade * (1.0 - aLight);
    vBold = smoothstep(${SHADE.boldFrom.toFixed(2)}, ${SHADE.boldTo.toFixed(2)}, shade);
    vColor = mix(aColor * (1.0 - ${SHADE.dim.toFixed(2)} * shade), uGold, gold);
    vColor = mix(vColor, min(vec3(1.0), vColor * 1.25 + 0.08), glow);
    vGlow = front ? glow : 0.0;

    vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
    float touch = 0.0;
    if (front) {
      vec4 clip = projectionMatrix * mv;
      touch = touchAt(clip.xy / clip.w);
    }
    // Warm toward candle-white, come to full strength and pick up the soft halo.
    vColor = mix(vColor, mix(vColor, vec3(1.0, 0.95, 0.84), 0.6), touch);
    vAlpha = mix(vAlpha, max(vAlpha, shown * dim), touch);
    vGlow = max(vGlow, 0.8 * touch);
    mv.z += LIFT * touch * uMotion;
    mv.xy += position.xy * uSize * mix(0.6, 1.0, shown) * (1.0 + 0.18 * glow)
      * (1.0 + GROW * touch * mix(0.35, 1.0, uMotion));
    gl_Position = projectionMatrix * mv;

    vUv = cellUv(aGlyph);
    vUvBold = cellUv(aGlyph + uBold);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  varying vec2 vUv;
  varying vec2 vUvBold;
  varying float vBold;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlow;

  float ink(vec2 uv, float bias) {
    return texture2D(uAtlas, uv, bias).a;
  }

  void main() {
    // Negative LOD bias: keep strokes crisp when letters are only a few pixels wide.
    float core = mix(ink(vUv, -0.75), ink(vUvBold, -0.75), vBold);
    // A blurrier mip level of the same letter makes a cheap soft halo.
    float halo = ink(vUv, 2.5);
    float a = max(core, halo * 0.6 * vGlow) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

export type GlyphPass = 0 | 1;

/** uTime outside the intro: every letter is past its reveal time. */
export const SHOW_ALL = 1e6;

/** No language in focus (no letter has this aLang). */
export const NO_FOCUS = -9;

export interface SharedUniforms {
  /** Seconds into the formation intro. */
  readonly uTime: { value: number };
  /** Language index in focus, or NO_FOCUS. */
  readonly uFocusLang: { value: number };
  /** How far the focus effect has faded in, 0 … 1. */
  readonly uFocus: { value: number };
  readonly uPointer: { value: Vector2 };
  /** Cursor influence, 0 … 1 (fades in and out). */
  readonly uHover: { value: number };
  /** Cursor reach in screen px. */
  readonly uReach: { value: number };
  /** Drawing buffer size in px, for screen distances. */
  readonly uResolution: { value: Vector2 };
  /** RIPPLE_SLOTS × (x, y, start s), flat. */
  readonly uRipples: { value: Float32Array };
  /** Now, on the same clock as ripple start times (s). */
  readonly uNow: { value: number };
  /** 1 = full touch motion, 0 = reduced motion (glow only). */
  readonly uMotion: { value: number };
  /** Shading slider, 0 … 1. */
  readonly uShade: { value: number };
}

export function createSharedUniforms(): SharedUniforms {
  const ripples = new Float32Array(RIPPLE_SLOTS * 3);
  for (let i = 0; i < RIPPLE_SLOTS; i++) ripples[i * 3 + 2] = NO_RIPPLE;
  return {
    uTime: { value: SHOW_ALL },
    uFocusLang: { value: NO_FOCUS },
    uFocus: { value: 0 },
    uPointer: { value: new Vector2() },
    uHover: { value: 0 },
    uReach: { value: 110 },
    uResolution: { value: new Vector2(1, 1) },
    uRipples: { value: ripples },
    uNow: { value: 0 },
    uMotion: { value: 1 },
    uShade: { value: 0 },
  };
}

export function createGlyphMaterial(
  atlas: Texture,
  gridCols: number,
  gridRows: number,
  /** Atlas cells per weight: the heavier weight of cell i is i + perWeight. */
  perWeight: number,
  pass: GlyphPass,
  /** Uniforms both passes share, so one update reaches both. */
  shared: SharedUniforms = createSharedUniforms(),
): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uGrid: { value: new Vector2(gridCols, gridRows) },
      uSize: { value: new Vector2(1, CELL_H) },
      uPass: { value: pass },
      uTime: shared.uTime,
      uFocusLang: shared.uFocusLang,
      uFocus: shared.uFocus,
      uPointer: shared.uPointer,
      uHover: shared.uHover,
      uReach: shared.uReach,
      uResolution: shared.uResolution,
      uRipples: shared.uRipples,
      uNow: shared.uNow,
      uMotion: shared.uMotion,
      uShade: shared.uShade,
      uBold: { value: perWeight },
      uFade: { value: INTRO.fade },
      uHold: { value: INTRO.hold },
      // Gold #ffc861 as raw sRGB: this shader writes colors without conversion, like aColor.
      uGold: { value: new Vector3(1, 200 / 255, 97 / 255) },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: NormalBlending,
  });
}
