/// <reference lib="webworker" />
import { buildBouquet } from '../lib/buildBouquet';
import { packGlyphs, transferables } from '../lib/packGlyphs';
import type { BuildRequest, BuildResponse } from './workerProtocol';

// Runs the whole pipeline off the main thread so sliders stay smooth.
self.onmessage = (e: MessageEvent<BuildRequest>) => {
  const { id, grid, depth, tolerance, photoVersion } = e.data;
  try {
    const bouquet = buildBouquet(grid, { depth, tolerance });
    const buffers = packGlyphs(bouquet.glyphs);
    const msg: BuildResponse = {
      id,
      ok: true,
      buffers,
      counts: bouquet.counts,
      cols: bouquet.cols,
      rows: bouquet.rows,
      photoVersion,
    };
    self.postMessage(msg, { transfer: transferables(buffers) });
  } catch (err) {
    const msg: BuildResponse = { id, ok: false, error: String(err) };
    self.postMessage(msg);
  }
};
