import { mulberry32 } from '../lib/prng';

export const SAMPLE_W = 440;
export const SAMPLE_H = 580;

interface Flower {
  x: number;
  y: number;
  r: number;
  petals: number;
  outer: string;
  inner: string;
  center: string;
}

/** Pinks, reds, yellow, lilac, white: [outer, inner, center]. */
const PALETTE: readonly (readonly [string, string, string])[] = [
  ['#e8457a', '#ff9dbb', '#f6c445'],
  ['#c8193c', '#ff5c6e', '#6b3a1e'],
  ['#f2b705', '#ffe066', '#7a4a12'],
  ['#9d6fd6', '#d3b6ff', '#f6c445'],
  ['#f4eef0', '#ffffff', '#e2a521'],
  ['#ff7aa8', '#ffc4d8', '#7a4a12'],
];

/**
 * Draw the sample bouquet shown until a photo is chosen: green stems and
 * leaves, a two-tone tan paper cone, about 11 flowers and a red bow, on white.
 */
export function drawSampleBouquet(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
) {
  const rand = mulberry32(11);
  const W = SAMPLE_W;
  const H = SAMPLE_H;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const coneTop = 300;
  const coneTip = { x: W / 2, y: 560 };

  // Stems: from the cone tip up to each flower.
  const flowers = flowerPositions(rand);
  ctx.lineCap = 'round';
  for (const f of flowers) {
    ctx.strokeStyle = '#3f8f3a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(coneTip.x + (f.x - W / 2) * 0.15, coneTop + 80);
    ctx.quadraticCurveTo((f.x + W / 2) / 2, (f.y + coneTop) / 2 + 30, f.x, f.y);
    ctx.stroke();
  }

  // Leaves fanning out behind the flowers.
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.32;
    const len = 120 + rand() * 50;
    leaf(ctx, W / 2 + (i - 4) * 12, coneTop + 10, a, len, i % 2 ? '#4fa64a' : '#2f7d33');
  }

  for (const f of flowers) flower(ctx, f, rand);

  // Paper cone: two tones of tan, left and right halves.
  const left = W / 2 - 150;
  const right = W / 2 + 150;
  ctx.fillStyle = '#d9b27c';
  ctx.beginPath();
  ctx.moveTo(left, coneTop);
  ctx.lineTo(W / 2 + 10, coneTop - 18);
  ctx.lineTo(coneTip.x, coneTip.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b98b52';
  ctx.beginPath();
  ctx.moveTo(right, coneTop);
  ctx.lineTo(W / 2 + 10, coneTop - 18);
  ctx.lineTo(coneTip.x, coneTip.y);
  ctx.closePath();
  ctx.fill();

  bow(ctx, W / 2, 440);
}

function flowerPositions(rand: () => number): Flower[] {
  const spots: [number, number, number][] = [
    [220, 150, 46],
    [150, 175, 40],
    [292, 172, 42],
    [95, 238, 36],
    [345, 236, 37],
    [185, 232, 40],
    [258, 240, 38],
    [130, 110, 32],
    [310, 105, 33],
    [220, 78, 34],
    [220, 290, 30],
  ];
  return spots.map(([x, y, r], i) => {
    const [outer, inner, center] = PALETTE[i % PALETTE.length] ?? ['#e8457a', '#ff9dbb', '#f6c445'];
    return {
      x: x + (rand() - 0.5) * 8,
      y: y + (rand() - 0.5) * 8,
      r,
      petals: 5 + Math.floor(rand() * 4),
      outer,
      inner,
      center,
    };
  });
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function leaf(ctx: Ctx, x: number, y: number, angle: number, len: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.22, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.22, 0, 0);
  ctx.fill();
  ctx.restore();
}

function flower(ctx: Ctx, f: Flower, rand: () => number) {
  const turn = rand() * Math.PI;
  for (let i = 0; i < f.petals; i++) {
    const a = turn + (i / f.petals) * Math.PI * 2;
    const px = f.x + Math.cos(a) * f.r * 0.55;
    const py = f.y + Math.sin(a) * f.r * 0.55;
    const g = ctx.createRadialGradient(px, py, 0, px, py, f.r * 0.6);
    g.addColorStop(0, f.inner);
    g.addColorStop(1, f.outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, f.r * 0.6, f.r * 0.42, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // Two-tone center: yellow/brown with a darker core.
  const c = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 0.32);
  c.addColorStop(0, '#5a3210');
  c.addColorStop(0.55, f.center);
  c.addColorStop(1, f.center);
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(f.x, f.y, f.r * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

function bow(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = '#d4202f';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + side * 60, y - 45, x + side * 58, y);
    ctx.quadraticCurveTo(x + side * 60, y + 40, x, y);
    ctx.fill();
    // Tails
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + side * 30, y + 70);
    ctx.lineTo(x + side * 14, y + 66);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#a3131f';
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();
}

/** A canvas with the sample bouquet drawn on it. */
export function sampleBouquetCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_W;
  canvas.height = SAMPLE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  drawSampleBouquet(ctx);
  return canvas;
}
