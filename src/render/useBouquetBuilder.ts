import { useEffect, useMemo, useRef } from 'react';
import { autoCut } from '../lib/detectBackground';
import { sampleImage } from '../lib/sampleImage';
import type { CellGrid } from '../lib/types';
import { useBouquetStore } from '../store/useBouquetStore';
import { sampleBouquetCanvas } from './sampleBouquet';
import type { BuildRequest, BuildResponse } from './workerProtocol';

/**
 * Keeps store.bouquet in sync with the photo and sliders. Sampling (a tiny
 * canvas draw) runs here; rings, layout and packing run in a worker. Only the
 * newest request matters: while one build runs, later changes collapse into a
 * single pending request.
 */
/** mode 'gift' builds only a shared bouquet (never the sample or a photo). */
export function useBouquetBuilder(mode: 'editor' | 'gift' = 'editor'): void {
  const photo = useBouquetStore((s) => s.photo);
  const photoVersion = useBouquetStore((s) => s.photoVersion);
  const cols = useBouquetStore((s) => s.cols);
  const depth = useBouquetStore((s) => s.depth);
  const handTolerance = useBouquetStore((s) => s.tolerance);
  const auto = useBouquetStore((s) => s.autoCut);
  const shared = useBouquetStore((s) => s.shared);

  const sample = useMemo(() => sampleBouquetCanvas(), []);
  const source = photo ?? sample;
  // Re-sample only when the photo or detail changes; depth/tolerance reuse the grid.
  // A shared bouquet (gift link) brings its grid and mask, so nothing is sampled.
  const sampled = useMemo<CellGrid | null>(
    () => (shared || mode === 'gift' ? null : sampleImage(source, cols)),
    [shared, mode, source, cols],
  );
  const grid = shared?.grid ?? sampled;
  const mask = shared?.mask ?? null;
  const setGrid = useBouquetStore((s) => s.setGrid);
  useEffect(() => setGrid(sampled), [sampled, setGrid]);

  // The automatic Background cut is measured with the grid, so the very first
  // build already uses it; the store copy only feeds the slider and share link.
  const measured = useMemo(() => (sampled ? autoCut(sampled) : null), [sampled]);
  const tolerance = auto && measured !== null ? measured : handTolerance;
  const set = useBouquetStore((s) => s.set);
  useEffect(() => {
    if (auto && measured !== null) set({ tolerance: measured });
  }, [auto, measured, set]);

  const worker = useRef<Worker | null>(null);
  const busy = useRef(false);
  const pending = useRef<BuildRequest | null>(null);
  const latestId = useRef(0);

  useEffect(() => {
    const w = new Worker(new URL('./bouquet.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const store = useBouquetStore.getState();
    w.onmessage = (e: MessageEvent<BuildResponse>) => {
      busy.current = false;
      const res = e.data;
      if (res.id === latestId.current) {
        if (res.ok) {
          store.setBouquet({
            buffers: res.buffers,
            counts: res.counts,
            cols: res.cols,
            rows: res.rows,
            photoVersion: res.photoVersion,
          });
        } else {
          console.error('Bouquet build failed:', res.error);
        }
      }
      const next = pending.current;
      if (next) {
        pending.current = null;
        busy.current = true;
        w.postMessage(next);
      } else {
        store.setBuilding(false);
      }
    };
    return () => {
      w.terminate();
      worker.current = null;
      busy.current = false;
      pending.current = null;
    };
  }, []);

  useEffect(() => {
    const w = worker.current;
    if (!w || !grid) return;
    const id = ++latestId.current;
    // Copy the grid: its buffer is cloned, not transferred, so the memo stays valid.
    const req: BuildRequest = { id, grid, depth, tolerance, mask, photoVersion };
    useBouquetStore.getState().setBuilding(true);
    if (busy.current) {
      pending.current = req;
    } else {
      busy.current = true;
      w.postMessage(req);
    }
  }, [grid, mask, depth, tolerance, photoVersion]);
}
