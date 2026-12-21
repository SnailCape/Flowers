import { useCallback, useEffect, useState, type PointerEvent } from 'react';

/** Controls fade after this long without the pointer over them or any use of them. */
export const IDLE_HIDE_MS = 10_000;

/** True on devices with a real hover (mouse, trackpad), where hovering brings faded controls back. */
export const canHover = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Idle timer for a control while `active`: idle turns true after IDLE_HIDE_MS
 * with no mouse over it and no use of it. Spread `bind` on the control;
 * call wake() when it is opened some other way.
 */
export function useAutoHide(active: boolean) {
  const [inside, setInside] = useState(false);
  const [idle, setIdle] = useState(false);
  const [pokes, setPokes] = useState(0);

  useEffect(() => {
    if (!active || inside) return;
    const t = window.setTimeout(() => setIdle(true), IDLE_HIDE_MS);
    return () => window.clearTimeout(t);
  }, [active, inside, pokes]);

  const wake = useCallback(() => {
    setIdle(false);
    setPokes((n) => n + 1);
  }, []);

  const bind = {
    onPointerEnter: (e: PointerEvent) => {
      // A finger "enters" only while it is down; only a mouse can rest over the control.
      if (e.pointerType !== 'touch') setInside(true);
      wake();
    },
    onPointerLeave: () => {
      setInside(false);
      wake();
    },
    onPointerDown: wake,
    onKeyDown: wake,
    onFocus: wake,
    onInput: wake,
    onWheel: wake,
  };

  return { idle, wake, bind };
}
