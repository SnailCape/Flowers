import { NormalBlending, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import { INTRO } from '../lib/reveal';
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
 */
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

  attribute vec3 aOffset;
  attribute vec2 aNormal;
  attribute vec3 aColor;
  attribute float aGlyph;
  attribute float aOpacity;
  attribute float aReveal;
  attribute float aLang;

  varying vec2 vUv;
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
    vColor = mix(aColor, uGold, gold);
    vColor = mix(vColor, min(vec3(1.0), vColor * 1.25 + 0.08), glow);
    vGlow = front ? glow : 0.0;

    vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
    mv.xy += position.xy * uSize * mix(0.6, 1.0, shown) * (1.0 + 0.18 * glow);
    gl_Position = projectionMatrix * mv;

    float col = mod(aGlyph, uGrid.x);
    float row = floor(aGlyph / uGrid.x);
    vUv = vec2((col + uv.x) / uGrid.x, 1.0 - (row + 1.0 - uv.y) / uGrid.y);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vGlow;

  void main() {
    // Negative LOD bias: keep strokes crisp when letters are only a few pixels wide.
    float core = texture2D(uAtlas, vUv, -0.75).a;
    // A blurrier mip level of the same letter makes a cheap soft halo.
    float halo = texture2D(uAtlas, vUv, 2.5).a;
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
}

export function createSharedUniforms(): SharedUniforms {
  return { uTime: { value: SHOW_ALL }, uFocusLang: { value: NO_FOCUS }, uFocus: { value: 0 } };
}

export function createGlyphMaterial(
  atlas: Texture,
  gridCols: number,
  gridRows: number,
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
