import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeBouquet, SETTING } from '../lib/shareCodec';
import { blobMask, makeGrid } from '../lib/testUtils';
import { makeShareLink, openShared } from './shareLink';
import { useBouquetStore } from './useBouquetStore';

const fresh = useBouquetStore.getState();
const cols = 40;
const rows = 30;
const flower = blobMask(cols, rows);
// A rose blob on a white wall, so the background cut keeps the blob.
const grid = makeGrid(cols, rows, (c, r) =>
  flower.data[r * cols + c] ? [200, 40, 90, 255] : [255, 255, 255, 255],
);

const dataOf = (link: string) => {
  const m = /#\/([bc])\/(.+)$/.exec(link);
  if (!m?.[2]) throw new Error(`Not a gift link: ${link}`);
  return { format: m[1] === 'c' ? ('c' as const) : ('b' as const), data: m[2] };
};

describe('gift link settings', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      location: { origin: 'https://example.test', pathname: '/Flowers/' },
    });
    useBouquetStore.setState(fresh, true);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(['b', 'c'] as const)('come back as the same sliders and toggles (#/%s/)', async (f) => {
    const store = useBouquetStore.getState();
    store.setGrid(grid);
    store.set({
      depth: 64,
      motion: 'sway',
      showHearts: false,
      showDome: false,
      shading: 80,
      caption: 'Seni seviyorum ♥',
    });
    useBouquetStore.setState({ visible: [true, false, true, true, false] });
    const link = await makeShareLink(f);
    expect(link?.startsWith(`https://example.test/Flowers/#/${f}/`)).toBe(true);

    useBouquetStore.setState(fresh, true);
    const { format, data } = dataOf(link ?? '');
    await openShared(data, format);
    const s = useBouquetStore.getState();
    expect({
      depth: s.depth,
      motion: s.motion,
      showHearts: s.showHearts,
      showDome: s.showDome,
      shading: s.shading,
      caption: s.caption,
      visible: s.visible,
    }).toEqual({
      depth: 64,
      motion: 'sway',
      showHearts: false,
      showDome: false,
      shading: 80,
      caption: 'Seni seviyorum ♥',
      visible: [true, false, true, true, false],
    });
    expect(s.shared?.mask.data).toEqual(flower.data);
  });

  it('open links made before Shading and the snow globe as they looked then', async () => {
    const old = new Map([
      [SETTING.depth, 30],
      [SETTING.motion, 0],
    ]);
    await openShared(await encodeBouquet(grid, flower, old, 'Te amo'), 'b');
    const s = useBouquetStore.getState();
    expect(s.shading).toBe(0);
    expect(s.showDome).toBe(true);
    expect(s.showHearts).toBe(true);
    expect(s.visible).toEqual([true, true, true, true, true]);
  });

  it('keep hand-edited values inside the slider range', async () => {
    const edited = new Map([
      [SETTING.depth, 255],
      [SETTING.shade, 200],
      [SETTING.motion, 9],
    ]);
    await openShared(await encodeBouquet(grid, flower, edited, ''), 'b');
    const s = useBouquetStore.getState();
    expect(s.depth).toBe(100);
    expect(s.shading).toBe(100);
    expect(s.motion).toBe('spin');
  });
});
