import { detectBackground } from '../lib/detectBackground';
import { LANGUAGES } from '../lib/phrases';
import {
  decodeBouquet,
  encodeBouquet,
  SETTING,
  type EncodeOptions,
  type LinkFormat,
} from '../lib/shareCodec';
import { DEFAULTS, useBouquetStore, type Motion } from './useBouquetStore';

const MOTIONS: readonly Motion[] = ['spin', 'sway', 'still'];

/**
 * The gift link for the bouquet in the editor right now, or null while nothing
 * is built. Format 'c' is the compact form for QR codes (see BASE43).
 */
export async function makeShareLink(
  format: LinkFormat = 'b',
  options: EncodeOptions = {},
): Promise<string | null> {
  const s = useBouquetStore.getState();
  if (!s.grid) return null;
  const mask = detectBackground(s.grid, s.tolerance);
  const visibleBits = s.visible.reduce((bits, v, i) => (v ? bits | (1 << i) : bits), 0);
  const settings = new Map<number, number>([
    [SETTING.depth, s.depth],
    [SETTING.motion, Math.max(0, MOTIONS.indexOf(s.motion))],
    [SETTING.hearts, s.showHearts ? 1 : 0],
    [SETTING.visible, visibleBits],
    [SETTING.dome, s.showDome ? 1 : 0],
    [SETTING.shade, s.shading],
  ]);
  const data = await encodeBouquet(s.grid, mask, settings, s.caption, options, format);
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/${format}/${data}`;
}

/** Decode a link's data and show it; throws ShareError with a readable message. */
export async function openShared(data: string, format: LinkFormat = 'b'): Promise<void> {
  const shared = await decodeBouquet(data, format);
  const get = (key: number) => shared.settings.get(key);
  const visibleBits = get(SETTING.visible) ?? (1 << LANGUAGES.length) - 1;
  const store = useBouquetStore.getState();
  store.set({
    depth: get(SETTING.depth) ?? DEFAULTS.depth,
    motion: MOTIONS[get(SETTING.motion) ?? 0] ?? DEFAULTS.motion,
    showHearts: (get(SETTING.hearts) ?? 1) === 1,
    showDome: (get(SETTING.dome) ?? 1) === 1,
    shading: get(SETTING.shade) ?? 0,
    caption: shared.caption,
    search: '',
  });
  useBouquetStore.setState({ visible: LANGUAGES.map((_, i) => (visibleBits & (1 << i)) !== 0) });
  store.setShared(shared);
}
