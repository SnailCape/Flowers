import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  ShaderMaterial,
  TorusGeometry,
  Vector2,
  type Texture,
} from 'three';
import type { GlyphBuffers } from '../lib/packGlyphs';
import { CELL_H } from '../lib/types';

/**
 * A glass bell jar around the bouquet, drawn only as light (edge glow and
 * highlights, added on top), so it never hides a letter, and the sparkles
 * that drift inside it. Everything is rotationally symmetric and shaded in
 * view space, so it looks the same while the bouquet spins inside it.
 */

/** Bell jar measurements, in world units, around the origin of the bouquet. */
export interface DomeShape {
  /** Wall radius: clears the bouquet at every turn. */
  readonly radius: number;
  /** Bottom of the glass. */
  readonly base: number;
  /** Where the straight wall meets the rounded top. */
  readonly shoulder: number;
  /** Height of the rounded top above the shoulder. */
  readonly cap: number;
}

export function domeShape(extent: GlyphBuffers['extent']): DomeShape {
  const turn = Math.hypot(extent.x, extent.z);
  const radius = turn * 1.03 + 2;
  const base = -(extent.y + CELL_H * 2);
  const shoulder = extent.y + CELL_H;
  return { radius, base, shoulder, cap: radius * 0.42 };
}

/** Half extents that frame the whole jar, and its vertical middle (for the camera). */
export function domeExtent(d: DomeShape): GlyphBuffers['extent'] & { readonly center: number } {
  const top = d.shoulder + d.cap;
  return { x: d.radius + 2, y: (top - d.base) / 2 + 1, z: 0, center: (top + d.base) / 2 };
}

/** Wall radius at height y (0 above the top), for keeping sparkles inside. */
export function domeRadiusAt(d: DomeShape, y: number): number {
  if (y <= d.shoulder) return d.radius;
  const k = (y - d.shoulder) / d.cap;
  return k >= 1 ? 0 : d.radius * Math.sqrt(1 - k * k);
}

// ------------------------------------------------------------------ glass

export function createDomeGeometries(d: DomeShape): { jar: BufferGeometry; lip: BufferGeometry } {
  const profile: Vector2[] = [new Vector2(d.radius, d.base), new Vector2(d.radius, d.shoulder)];
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    profile.push(
      new Vector2(Math.max(0.01, d.radius * Math.cos(a)), d.shoulder + d.cap * Math.sin(a)),
    );
  }
  const jar = new LatheGeometry(profile, 96);
  // A rolled glass lip at the bottom grounds the jar on the black.
  const lip = new TorusGeometry(d.radius, 0.9, 12, 96);
  lip.rotateX(Math.PI / 2);
  lip.translate(0, d.base, 0);
  return { jar, lip };
}

const glassVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vH;
  uniform vec2 uSpan;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vH = clamp((position.y - uSpan.x) / (uSpan.y - uSpan.x), 0.0, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const glassFragment = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vH;
  uniform float uFade;
  uniform float uLip;
  uniform vec3 uTint;
  void main() {
    vec3 n = gl_FrontFacing ? vN : -vN;
    float ndv = abs(dot(n, vV));
    float rim = pow(1.0 - ndv, 3.0);
    // Two tall window-light reflections, the left one brighter, fading at the ends.
    float tall = smoothstep(0.04, 0.3, vH) * (1.0 - smoothstep(0.7, 0.92, vH));
    float s1 = exp(-pow((n.x + 0.52) / 0.07, 2.0)) * tall;
    float s2 = exp(-pow((n.x - 0.74) / 0.035, 2.0)) * tall * 0.5;
    // A small glint high on the rounded top.
    float glint = pow(max(dot(n, normalize(vec3(-0.35, 0.8, 0.5))), 0.0), 60.0);
    float a = rim * 0.3 + s1 * 0.16 + s2 * 0.12 + glint * 0.6;
    a = mix(a, rim * 0.7 + 0.08, uLip);
    a *= gl_FrontFacing ? 1.0 : 0.4;
    gl_FragColor = vec4(uTint, a * uFade);
  }
`;

export function createGlassMaterial(d: DomeShape, lip: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uFade: { value: 0 },
      uLip: { value: lip ? 1 : 0 },
      uTint: { value: [1.0, 0.97, 0.93] },
      uSpan: { value: new Vector2(d.base, d.shoulder + d.cap) },
    },
    vertexShader: glassVertex,
    fragmentShader: glassFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
}

// ------------------------------------------------------------------ sparkles

export const SPARKLES = { count: 72, heartShare: 0.12 } as const;

/** Deterministic random numbers, so every bouquet gets the same calm sparkle field. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SparkleField {
  /** Per sparkle: angle, radius share (0–1), height share (0–1), heart (0/1). */
  readonly place: Float32Array;
  /** Per sparkle: size, twinkle speed, phase, orbit speed. */
  readonly motion: Float32Array;
}

export function sparkleField(count: number = SPARKLES.count, seed = 0x5eed): SparkleField {
  const rnd = mulberry32(seed);
  const place = new Float32Array(count * 4);
  const motion = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const heart = rnd() < SPARKLES.heartShare ? 1 : 0;
    // Mostly in the outer shell, around the bouquet rather than over its face.
    place.set([rnd() * Math.PI * 2, 0.55 + 0.4 * Math.sqrt(rnd()), rnd(), heart], i * 4);
    const size = heart ? 2.2 + rnd() * 0.9 : 1.4 + rnd() * 1.9;
    const orbit = (0.04 + rnd() * 0.07) * (rnd() < 0.5 ? -1 : 1);
    motion.set([size, 0.6 + rnd() * 1.4, rnd() * Math.PI * 2, orbit], i * 4);
  }
  return { place, motion };
}

export function createSparkleGeometry(field: SparkleField): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPlace', new InstancedBufferAttribute(field.place, 4));
  g.setAttribute('aMotion', new InstancedBufferAttribute(field.motion, 4));
  g.instanceCount = field.place.length / 4;
  return g;
}

/** ✦ in the left half, ♥ in the right half, white on clear, with a soft glow. */
export function createSparkleTexture(): Texture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size * 2;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const glow = (cx: number) => {
      const r = g.createRadialGradient(cx, size / 2, 0, cx, size / 2, size / 2);
      r.addColorStop(0, 'rgba(255,255,255,0.35)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(cx - size / 2, 0, size, size);
    };
    g.fillStyle = '#fff';
    // Four-pointed star with curved sides.
    glow(size / 2);
    const s = size / 2;
    const arm = size * 0.46;
    g.beginPath();
    g.moveTo(s, s - arm);
    g.quadraticCurveTo(s, s, s + arm, s);
    g.quadraticCurveTo(s, s, s, s + arm);
    g.quadraticCurveTo(s, s, s - arm, s);
    g.quadraticCurveTo(s, s, s, s - arm);
    g.fillStyle = '#fff';
    g.fill();
    // Heart.
    const h = size * 1.5;
    glow(h);
    const w = size * 0.36;
    g.beginPath();
    g.moveTo(h, s + w * 0.95);
    g.bezierCurveTo(h - w * 1.4, s + w * 0.1, h - w * 0.9, s - w * 1.05, h, s - w * 0.4);
    g.bezierCurveTo(h + w * 0.9, s - w * 1.05, h + w * 1.4, s + w * 0.1, h, s + w * 0.95);
    g.fillStyle = '#fff';
    g.fill();
  }
  const t = new CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

const sparkleVertex = /* glsl */ `
  attribute vec4 aPlace;
  attribute vec4 aMotion;
  uniform float uTime;
  uniform float uMotion;
  uniform vec4 uDome; // radius, base, shoulder, cap
  varying vec2 vUv;
  varying float vAlpha;
  varying float vHeart;

  float radiusAt(float y) {
    if (y <= uDome.z) return uDome.x;
    float k = (y - uDome.z) / uDome.w;
    return k >= 1.0 ? 0.0 : uDome.x * sqrt(1.0 - k * k);
  }

  void main() {
    float t = uTime * uMotion;
    // Rise slowly through the jar and wrap; fade at both ends of the trip.
    float f = fract(aPlace.z + t * 0.012 * aMotion.y);
    float lo = uDome.y + 2.0;
    float hi = uDome.z + uDome.w * 0.75;
    float y = mix(lo, hi, f);
    float ang = aPlace.x + t * aMotion.w;
    float r = min(aPlace.y * uDome.x, radiusAt(y) * 0.92);
    vec3 center = vec3(cos(ang) * r, y, sin(ang) * r);

    float tw = 0.5 + 0.5 * sin(uTime * aMotion.y * 1.7 + aMotion.z);
    tw = mix(0.55, tw * tw * tw * tw, uMotion);
    vAlpha = mix(0.18, 1.0, tw) * smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.9, 1.0, f));
    vHeart = aPlace.w;
    vUv = vec2((position.x * 0.5 + 0.5 + aPlace.w) * 0.5, position.y * 0.5 + 0.5);

    vec4 mv = modelViewMatrix * vec4(center, 1.0);
    mv.xy += position.xy * aMotion.x * (0.75 + 0.45 * tw);
    gl_Position = projectionMatrix * mv;
  }
`;

const sparkleFragment = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uFade;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vHeart;
  void main() {
    float a = texture2D(uTex, vUv).a * vAlpha * uFade;
    vec3 star = vec3(1.0, 0.9, 0.68);
    vec3 heart = vec3(1.0, 0.42, 0.6);
    gl_FragColor = vec4(mix(star, heart, vHeart), a);
  }
`;

export function createSparkleMaterial(d: DomeShape, texture: Texture): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTex: { value: texture },
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uFade: { value: 0 },
      uDome: { value: [d.radius, d.base, d.shoulder, d.cap] },
    },
    vertexShader: sparkleVertex,
    fragmentShader: sparkleFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
  });
}

// ------------------------------------------------------------------ layer

/** Jar, lip and sparkles as ready meshes, with one call per frame to update them. */
export function createDomeLayer(d: DomeShape, texture: Texture) {
  const { jar, lip } = createDomeGeometries(d);
  const jarMesh = new Mesh(jar, createGlassMaterial(d, false));
  const lipMesh = new Mesh(lip, createGlassMaterial(d, true));
  const sparkles = new Mesh(
    createSparkleGeometry(sparkleField()),
    createSparkleMaterial(d, texture),
  );
  // Glass behind the letters, sparkles in front; all additive, so order is only cosmetic.
  jarMesh.renderOrder = -1;
  lipMesh.renderOrder = -1;
  sparkles.renderOrder = 2;
  const meshes: Mesh<BufferGeometry, ShaderMaterial>[] = [jarMesh, lipMesh, sparkles];
  for (const m of meshes) m.frustumCulled = false;
  return {
    meshes,
    /** amount 0–1 fades everything; motion 0 holds the sparkles still (reduced motion). */
    update(amount: number, time: number, motion: number) {
      for (const m of meshes) {
        m.visible = amount > 0.001;
        const fade = m.material.uniforms.uFade;
        if (fade) fade.value = amount;
      }
      const u = sparkles.material.uniforms;
      if (u.uTime) u.uTime.value = time;
      if (u.uMotion) u.uMotion.value = motion;
    },
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
