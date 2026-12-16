import { NormalBlending, ShaderMaterial, Vector2, type Texture } from 'three';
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
 */
const vertexShader = /* glsl */ `
  uniform vec2 uGrid;
  uniform vec2 uSize;
  uniform float uPass;

  attribute vec3 aOffset;
  attribute vec2 aNormal;
  attribute vec3 aColor;
  attribute float aGlyph;
  attribute float aOpacity;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 n = normalize(normalMatrix * vec3(aNormal.x, 0.0, aNormal.y));
    float facing = n.z;
    bool front = facing > 0.0;
    if (aOpacity <= 0.0 || front != (uPass > 0.5)) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vAlpha = aOpacity * (front ? 0.35 + 0.65 * facing : 0.07);
    vColor = aColor;

    vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
    mv.xy += position.xy * uSize;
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

export function createGlyphMaterial(
  atlas: Texture,
  gridCols: number,
  gridRows: number,
  pass: GlyphPass,
): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uGrid: { value: new Vector2(gridCols, gridRows) },
      uSize: { value: new Vector2(1, CELL_H) },
      uPass: { value: pass },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: NormalBlending,
  });
}
