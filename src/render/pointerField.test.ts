import { describe, expect, it } from 'vitest';
import {
  createPointerField,
  NO_RIPPLE,
  pointerCancel,
  pointerDown,
  pointerLeave,
  pointerMove,
  pointerUp,
  RIPPLE_SLOTS,
  TAP_MAX,
  TAP_SLOP,
  type PointerSample,
} from './pointerField';

const at = (cx: number, cy: number, touch = false): PointerSample => ({
  x: cx / 100,
  y: -cy / 100,
  cx,
  cy,
  touch,
});
const rippleStarts = (f: ReturnType<typeof createPointerField>) =>
  Array.from({ length: RIPPLE_SLOTS }, (_, i) => f.ripples[i * 3 + 2]);

describe('pointer field', () => {
  it('mouse hover follows the cursor and stops when it leaves', () => {
    const f = createPointerField();
    pointerMove(f, at(10, 20));
    expect(f).toMatchObject({ hover: true, x: 0.1, y: -0.2 });
    pointerLeave(f);
    expect(f.hover).toBe(false);
  });

  it('a short press without movement is a tap: a ripple starts on release, where it was', () => {
    const f = createPointerField();
    pointerDown(f, at(50, 50), 1);
    pointerMove(f, at(50 + TAP_SLOP - 1, 50));
    expect(pointerUp(f, at(50 + TAP_SLOP - 1, 50), 1.2)).toBe(true);
    expect(f.ripples[2]).toBeCloseTo(1.2);
    expect(f.ripples[0]).toBeCloseTo(0.57);
  });

  it('a drag or a long hold is not a tap', () => {
    const f = createPointerField();
    pointerDown(f, at(0, 0), 1);
    pointerMove(f, at(TAP_SLOP + 2, 0));
    expect(pointerUp(f, at(TAP_SLOP + 2, 0), 1.1)).toBe(false);
    pointerDown(f, at(0, 0), 2);
    expect(pointerUp(f, at(0, 0), 2 + TAP_MAX + 0.01)).toBe(false);
    expect(rippleStarts(f).every((t) => t === NO_RIPPLE)).toBe(true);
  });

  it('a finger glows while held still and lets go once it drags or lifts', () => {
    const f = createPointerField();
    pointerDown(f, at(30, 30, true), 1);
    expect(f.hover).toBe(true);
    pointerMove(f, at(30 + TAP_SLOP + 5, 30, true));
    expect(f.hover).toBe(false);
    pointerUp(f, at(30 + TAP_SLOP + 5, 30, true), 1.2);
    pointerDown(f, at(30, 30, true), 3);
    pointerUp(f, at(30, 30, true), 3.1);
    expect(f.hover).toBe(false);
  });

  it('keeps the newest ripples when more than the slots arrive', () => {
    const f = createPointerField();
    for (let i = 0; i < RIPPLE_SLOTS + 2; i++) {
      pointerDown(f, at(0, 0), i);
      pointerUp(f, at(0, 0), i + 0.1);
    }
    // Ripples start on release (i + 0.1); the two oldest were replaced.
    const starts = rippleStarts(f).map((t) => Math.round((t ?? 0) * 10) / 10);
    expect(starts.sort((a, b) => a - b)).toEqual([2.1, 3.1, 4.1, 5.1]);
  });
});

describe('pinch', () => {
  it('a second finger turns the press into a non-tap and drops the glow', () => {
    const f = createPointerField();
    const at = { x: 0, y: 0, cx: 100, cy: 100, touch: true };
    pointerDown(f, at, 1);
    pointerCancel(f);
    expect(f.hover).toBe(false);
    expect(pointerUp(f, at, 1.1)).toBe(false);
  });
});
