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
 */
const vertexShader = /* glsl */ `
  uniform vec2 uGrid;
  uniform vec2 uSize;
  uniform float uPass;
  uniform float uTime;
  uniform float uFade;
  uniform float uHold;
  uniform vec3 uGold;

  attribute vec3 aOffset;
  attribute vec2 aNormal;
  attribute vec3 aColor;
  attribute float aGlyph;
  attribute float aOpacity;
  attribute float aReveal;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 n = normalize(normalMatrix * vec3(aNormal.x, 0.0, aNormal.y));
    float facing = n.z;
    bool front = facing > 0.0;
    float shown = smoothstep(aReveal, aReveal + uFade, uTime);
    if (aOpacity <= 0.0 || shown <= 0.0 || front != (uPass > 0.5)) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vAlpha = aOpacity * (front ? 0.35 + 0.65 * facing : 0.07) * shown;
    float gold = (1.0 - step(0.0001, aReveal)) * (1.0 - smoothstep(uHold, uHold + 1.6, uTime));
    vColor = mix(aColor, uGold, gold);

    vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
    mv.xy += position.xy * uSize * mix(0.6, 1.0, shown);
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

  void main() {
    // Negative LOD bias: keep strokes crisp when letters are only a few pixels wide.
    float a = texture2D(uAtlas, vUv, -0.75).a * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

export type GlyphPass = 0 | 1;

/** uTime outside the intro: every letter is past its reveal time. */
export const SHOW_ALL = 1e6;

export function createGlyphMaterial(
  atlas: Texture,
  gridCols: number,
  gridRows: number,
  pass: GlyphPass,
  /** Shared intro clock; both passes read the same object. */
  time: { value: number } = { value: SHOW_ALL },
): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uGrid: { value: new Vector2(gridCols, gridRows) },
      uSize: { value: new Vector2(1, CELL_H) },
      uPass: { value: pass },
      uTime: time,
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
