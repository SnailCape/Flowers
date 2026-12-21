import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  NormalBlending,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  type Texture,
} from 'three';
import type { GlyphBuffers } from '../lib/packGlyphs';

/**
 * A little Christmas snow globe around the bouquet: a glass sphere drawn only
 * as light (rim glow and window reflections, added on top, so it never hides
 * a letter), a wooden base with a gold band, and snow with a little glitter
 * (✦, and a few ♥) falling inside. The glass and snow are rotationally
 * symmetric and shaded in view space, so the globe looks the same while the
 * bouquet spins in it.
 */

/** Globe measurements in world units, around the bouquet's own origin. */
export interface GlobeShape {
  /** Sphere radius. */
  readonly radius: number;
  /** Sphere center height. */
  readonly center: number;
  /** Where the glass meets the base. */
  readonly cut: number;
  /** Base height below the cut. */
  readonly baseH: number;
}

/** Clearance between the farthest letter and the glass. */
const PAD = 2.5;

/**
 * The smallest sphere centered on the turning axis that holds every letter at
 * every turn: a letter at radius r and height y needs r² + (y − c)² ≤ R². That
 * worst case is convex in c, so a ternary search finds the best center.
 */
export function globeShape(
  buffers: Pick<GlyphBuffers, 'position' | 'count' | 'extent'>,
): GlobeShape {
  const { position, count } = buffers;
  const r2 = new Float32Array(count);
  const ys = new Float32Array(count);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = position[i * 3] ?? 0;
    const y = position[i * 3 + 1] ?? 0;
    const z = position[i * 3 + 2] ?? 0;
    // Pad each letter by its own half size (1 wide, 1.8 tall).
    r2[i] = (Math.hypot(x, z) + 0.6) ** 2;
    ys[i] = y;
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  if (count === 0) return { radius: 10, center: 0, cut: -8, baseH: 3 };
  const worst = (c: number) => {
    let m = 0;
    for (let i = 0; i < count; i++) {
      const dy = Math.abs((ys[i] ?? 0) - c) + 0.9;
      m = Math.max(m, (r2[i] ?? 0) + dy * dy);
    }
    return m;
  };
  let lo = minY;
  let hi = maxY;
  for (let k = 0; k < 40; k++) {
    const a = lo + (hi - lo) / 3;
    const b = hi - (hi - lo) / 3;
    if (worst(a) < worst(b)) hi = b;
    else lo = a;
  }
  const center = (lo + hi) / 2;
  const radius = Math.sqrt(worst(center)) + PAD;
  // The glass meets the base just under the bouquet, within a sensible band.
  const k = Math.min(-0.72, Math.max(-0.9, (minY - 2 - center) / radius));
  return { radius, center, cut: center + k * radius, baseH: radius * 0.3 };
}

/** Half extents that frame the globe and its base, and their vertical middle (for the camera). */
export function globeExtent(g: GlobeShape): GlyphBuffers['extent'] & { readonly center: number } {
  const top = g.center + g.radius;
  const bottom = g.cut - g.baseH;
  return { x: g.radius + 2, y: (top - bottom) / 2 + 1, z: 0, center: (top + bottom) / 2 };
}

/** Inner radius of the glass at height y (0 outside it). */
export function globeRadiusAt(g: GlobeShape, y: number): number {
  const dy = y - g.center;
  return Math.abs(dy) >= g.radius ? 0 : Math.sqrt(g.radius * g.radius - dy * dy);
}

/** Radius of the opening where the glass meets the base. */
const cutRadius = (g: GlobeShape) => globeRadiusAt(g, g.cut);

// ------------------------------------------------------------------ glass

const glassVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vY;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vY = position.y;
    gl_Position = projectionMatrix * mv;
  }
`;

const glassFragment = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vY;
  uniform float uFade;
  uniform float uCut;
  void main() {
    if (vY < uCut) discard;
    vec3 n = gl_FrontFacing ? vN : -vN;
    float ndv = abs(dot(n, vV));
    float rim = pow(1.0 - ndv, 2.6);
    // A window reflected high on the left, a soft sheen around it, a small one low on the right.
    float window = pow(max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0), 90.0);
    float sheen = pow(max(dot(n, normalize(vec3(-0.4, 0.5, 0.75))), 0.0), 9.0);
    float low = pow(max(dot(n, normalize(vec3(0.62, -0.28, 0.73))), 0.0), 45.0);
    float a = rim * 0.3 + window * 0.85 + sheen * 0.07 + low * 0.3;
    a *= gl_FrontFacing ? 1.0 : 0.35;
    gl_FragColor = vec4(vec3(1.0, 0.98, 0.95), a * uFade);
  }
`;

function createGlass(g: GlobeShape): Mesh<BufferGeometry, ShaderMaterial> {
  const geo = new SphereGeometry(g.radius, 96, 64);
  geo.translate(0, g.center, 0);
  const mat = new ShaderMaterial({
    uniforms: { uFade: { value: 0 }, uCut: { value: g.cut } },
    vertexShader: glassVertex,
    fragmentShader: glassFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  return new Mesh(geo, mat);
}

// ------------------------------------------------------------------ base

const baseVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vP = position;
    gl_Position = projectionMatrix * mv;
  }
`;

const baseFragment = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  uniform float uFade;
  uniform vec2 uBand; // gold band: top and bottom height
  uniform float uFloor; // radius of the snowy floor inside the glass
  void main() {
    vec3 n = normalize(vN);
    vec3 l = normalize(vec3(-0.4, 0.65, 0.65));
    float diff = max(dot(n, l), 0.0);
    float spec = pow(max(dot(reflect(-l, n), vV), 0.0), 28.0);
    float gold = step(uBand.y, vP.y) * step(vP.y, uBand.x);
    // Dark lacquered wood with a faint grain around the turn.
    float grain = 0.5 + 0.5 * sin(atan(vP.z, vP.x) * 46.0 + vP.y * 0.9 + sin(vP.y * 0.35) * 2.0);
    vec3 wood = vec3(0.24, 0.11, 0.06) * (0.82 + 0.18 * grain);
    vec3 metal = vec3(0.86, 0.64, 0.3);
    vec3 base = mix(wood, metal, gold);
    // Settled snow on the floor inside the glass.
    float settled = step(uBand.x - 0.05, vP.y) * step(length(vP.xz), uFloor);
    base = mix(base, vec3(0.86, 0.9, 0.95), settled);
    vec3 c = base * (0.3 + 0.7 * diff) + spec * mix(0.25, 0.9, gold) * (1.0 - settled);
    gl_FragColor = vec4(c, uFade);
  }
`;

function createBase(g: GlobeShape): Mesh<BufferGeometry, ShaderMaterial> {
  const rc = cutRadius(g);
  const top = g.cut;
  const h = g.baseH;
  const band = { top: top + 0.4, bottom: top - h * 0.16 };
  const profile = [
    new Vector2(0.01, top + 0.4),
    new Vector2(rc * 1.03, top + 0.4),
    new Vector2(rc * 1.06, top - h * 0.08),
    new Vector2(rc * 1.07, band.bottom),
    new Vector2(rc * 1.1, top - h * 0.22),
    new Vector2(rc * 1.22, top - h * 0.88),
    new Vector2(rc * 1.26, top - h * 0.94),
    new Vector2(rc * 1.24, top - h),
    new Vector2(0.01, top - h),
  ];
  const geo = new LatheGeometry(profile, 96);
  const mat = new ShaderMaterial({
    uniforms: {
      uFade: { value: 0 },
      uBand: { value: new Vector2(band.top, band.bottom) },
      uFloor: { value: rc * 0.97 },
    },
    vertexShader: baseVertex,
    fragmentShader: baseFragment,
    transparent: true,
    // Depth only among the base's own faces; letters and glass ignore depth.
    depthWrite: true,
    depthTest: true,
    blending: NormalBlending,
    side: FrontSide,
  });
  return new Mesh(geo, mat);
}

// ------------------------------------------------------------------ snow and glitter

export const FLAKES = { snow: 150, stars: 32, hearts: 10 } as const;
/** Particle kinds, also their column in the texture. */
const KIND = { snow: 0, star: 1, heart: 2 } as const;

/** Deterministic random numbers, so every globe gets the same calm snowfall. */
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

export interface SnowField {
  /** Per flake: angle, radius share (0–1), start height share (0–1), kind. */
  readonly place: Float32Array;
  /** Per flake: size, fall speed (cycles/s), phase, orbit speed. */
  readonly motion: Float32Array;
}

export function snowField(seed = 0x5eed): SnowField {
  const rnd = mulberry32(seed);
  const kinds = [
    ...Array<number>(FLAKES.snow).fill(KIND.snow),
    ...Array<number>(FLAKES.stars).fill(KIND.star),
    ...Array<number>(FLAKES.hearts).fill(KIND.heart),
  ];
  const place = new Float32Array(kinds.length * 4);
  const motion = new Float32Array(kinds.length * 4);
  kinds.forEach((kind, i) => {
    place.set([rnd() * Math.PI * 2, 0.25 + 0.7 * Math.sqrt(rnd()), rnd(), kind], i * 4);
    const size =
      kind === KIND.snow
        ? 0.6 + rnd() * 0.9
        : kind === KIND.star
          ? 1.4 + rnd() * 1.6
          : 2 + rnd() * 0.8;
    // Snow drifts down in about 40–70 s; glitter sinks slower and twinkles.
    const fall = kind === KIND.snow ? 0.014 + rnd() * 0.011 : 0.007 + rnd() * 0.005;
    const orbit = (0.03 + rnd() * 0.06) * (rnd() < 0.5 ? -1 : 1);
    motion.set([size, fall, rnd() * Math.PI * 2, orbit], i * 4);
  });
  return { place, motion };
}

/** Soft snow dot, ✦ and ♥, white on clear, side by side. */
export function createSnowTexture(): Texture {
  const size = 64;
  const s = size / 2;
  const c = document.createElement('canvas');
  c.width = size * 3;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const glow = (cx: number, strength: number) => {
      const r = g.createRadialGradient(cx, s, 0, cx, s, s);
      r.addColorStop(0, `rgba(255,255,255,${strength})`);
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(cx - s, 0, size, size);
    };
    // Snow: a soft round flake.
    const flake = g.createRadialGradient(s, s, 0, s, s, s * 0.6);
    flake.addColorStop(0, 'rgba(255,255,255,1)');
    flake.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    flake.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = flake;
    g.fillRect(0, 0, size, size);
    // Star: four points with curved sides.
    const sx = size + s;
    glow(sx, 0.35);
    const arm = size * 0.46;
    g.beginPath();
    g.moveTo(sx, s - arm);
    g.quadraticCurveTo(sx, s, sx + arm, s);
    g.quadraticCurveTo(sx, s, sx, s + arm);
    g.quadraticCurveTo(sx, s, sx - arm, s);
    g.quadraticCurveTo(sx, s, sx, s - arm);
    g.fillStyle = '#fff';
    g.fill();
    // Heart.
    const hx = size * 2 + s;
    glow(hx, 0.3);
    const w = size * 0.36;
    g.beginPath();
    g.moveTo(hx, s + w * 0.95);
    g.bezierCurveTo(hx - w * 1.4, s + w * 0.1, hx - w * 0.9, s - w * 1.05, hx, s - w * 0.4);
    g.bezierCurveTo(hx + w * 0.9, s - w * 1.05, hx + w * 1.4, s + w * 0.1, hx, s + w * 0.95);
    g.fillStyle = '#fff';
    g.fill();
  }
  const t = new CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

const snowVertex = /* glsl */ `
  attribute vec4 aPlace;
  attribute vec4 aMotion;
  uniform float uTime;
  uniform float uMotion;
  uniform vec3 uGlobe; // radius, center, cut
  varying vec2 vUv;
  varying float vAlpha;
  varying float vKind;

  void main() {
    float t = uTime * uMotion;
    float kind = aPlace.w;
    // Fall through the globe and start again at the top; fade at both ends.
    float f = fract(aPlace.z - t * aMotion.y);
    float lo = uGlobe.z + 1.0;
    float hi = uGlobe.y + uGlobe.x * 0.9;
    float y = mix(lo, hi, f);
    float dy = y - uGlobe.y;
    float inside = sqrt(max(0.0, uGlobe.x * uGlobe.x - dy * dy)) * 0.9;
    float ang = aPlace.x + t * aMotion.w + sin(t * 0.5 + aMotion.z) * 0.25;
    float r = min(aPlace.y * uGlobe.x, inside);
    vec3 center = vec3(cos(ang) * r, y, sin(ang) * r);

    float tw = 0.5 + 0.5 * sin(uTime * (1.0 + aMotion.z * 0.3) * 1.6 + aMotion.z);
    tw = mix(0.55, tw * tw * tw * tw, uMotion);
    float glitter = mix(0.2, 1.0, tw);
    float alpha = kind < 0.5 ? 0.7 : glitter;
    vAlpha = alpha * smoothstep(0.0, 0.06, f) * (1.0 - smoothstep(0.93, 1.0, f));
    vKind = kind;
    vUv = vec2((position.x * 0.5 + 0.5 + kind) / 3.0, position.y * 0.5 + 0.5);

    vec4 mv = modelViewMatrix * vec4(center, 1.0);
    float pulse = kind < 0.5 ? 1.0 : 0.75 + 0.45 * tw;
    mv.xy += position.xy * aMotion.x * pulse;
    gl_Position = projectionMatrix * mv;
  }
`;

const snowFragment = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uFade;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vKind;
  void main() {
    float a = texture2D(uTex, vUv).a * vAlpha * uFade;
    vec3 snow = vec3(0.93, 0.96, 1.0);
    vec3 star = vec3(1.0, 0.9, 0.68);
    vec3 heart = vec3(1.0, 0.42, 0.6);
    vec3 c = vKind < 0.5 ? snow : (vKind < 1.5 ? star : heart);
    gl_FragColor = vec4(c, a);
  }
`;

function createSnow(g: GlobeShape, texture: Texture): Mesh<BufferGeometry, ShaderMaterial> {
  const field = snowField();
  const geo = new InstancedBufferGeometry();
  geo.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aPlace', new InstancedBufferAttribute(field.place, 4));
  geo.setAttribute('aMotion', new InstancedBufferAttribute(field.motion, 4));
  geo.instanceCount = field.place.length / 4;
  const mat = new ShaderMaterial({
    uniforms: {
      uTex: { value: texture },
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uFade: { value: 0 },
      uGlobe: { value: [g.radius, g.center, g.cut] },
    },
    vertexShader: snowVertex,
    fragmentShader: snowFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
  });
  return new Mesh(geo, mat);
}

// ------------------------------------------------------------------ layer

/** Base, glass and snow as ready meshes, with one call per frame to update them. */
export function createGlobeLayer(g: GlobeShape, texture: Texture) {
  const base = createBase(g);
  const glass = createGlass(g);
  const snow = createSnow(g, texture);
  // The base first, so letters always draw over it; then glass; snow in front.
  base.renderOrder = -2;
  glass.renderOrder = -1;
  snow.renderOrder = 2;
  const meshes = [base, glass, snow];
  for (const m of meshes) m.frustumCulled = false;
  return {
    meshes,
    /** amount 0–1 fades everything; motion 0 holds the snow still (reduced motion). */
    update(amount: number, time: number, motion: number) {
      for (const m of meshes) {
        m.visible = amount > 0.001;
        const fade = m.material.uniforms.uFade;
        if (fade) fade.value = amount;
      }
      const u = snow.material.uniforms;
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
