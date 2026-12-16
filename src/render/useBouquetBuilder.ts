import { useEffect, useMemo, useRef } from 'react';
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
export function useBouquetBuilder(): void {
  const photo = useBouquetStore((s) => s.photo);
  const photoVersion = useBouquetStore((s) => s.photoVersion);
  const cols = useBouquetStore((s) => s.cols);
  const depth = useBouquetStore((s) => s.depth);
  const tolerance = useBouquetStore((s) => s.tolerance);

  const sample = useMemo(() => sampleBouquetCanvas(), []);
  const source = photo ?? sample;
  // Re-sample only when the photo or detail changes; depth/tolerance reuse the grid.
  const grid = useMemo<CellGrid>(() => sampleImage(source, cols), [source, cols]);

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
    if (!w) return;
    const id = ++latestId.current;
    // Copy the grid: its buffer is cloned, not transferred, so the memo stays valid.
    const req: BuildRequest = { id, grid, depth, tolerance, photoVersion };
    useBouquetStore.getState().setBuilding(true);
    if (busy.current) {
      pending.current = req;
    } else {
      busy.current = true;
      w.postMessage(req);
    }
  }, [grid, depth, tolerance, photoVersion]);
}
