import { LANGUAGES } from '../lib/phrases';
import { useBouquetStore } from '../store/useBouquetStore';

export function LanguageList() {
  const counts = useBouquetStore((s) => s.bouquet?.counts);
  const visible = useBouquetStore((s) => s.visible);
  const toggle = useBouquetStore((s) => s.toggleLanguage);
  const perLang = counts?.perLang ?? LANGUAGES.map(() => 0);
  const max = Math.max(1, ...perLang);

  return (
    <div>
      <ul className="space-y-1">
        {LANGUAGES.map((l, i) => {
          const n = perLang[i] ?? 0;
          const on = visible[i] !== false;
          return (
            <li key={l.name}>
              <label
                className={`grid min-h-11 cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-lg px-2 py-1.5 hover:bg-bg/50 ${on ? '' : 'opacity-55'}`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  aria-label={`Show ${l.name}`}
                  onChange={() => toggle(i)}
                  className="size-5 cursor-pointer accent-rose"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{l.name}</span>
                  <span className="block truncate font-art text-sm text-gold" lang={langTag(i)}>
                    {l.phrase}
                  </span>
                </span>
                <span className="text-right text-sm tabular-nums">{n.toLocaleString()}</span>
                <span
                  aria-hidden
                  className="col-span-3 col-start-1 mt-1 block h-1.5 overflow-hidden rounded-full bg-bg/70"
                >
                  <span
                    className="block h-full rounded-full bg-rose transition-[width] duration-300"
                    style={{ width: `${(n / max) * 100}%` }}
                  />
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex items-baseline justify-between border-t border-line pt-3 text-sm">
        <span className="font-medium">Whole phrases</span>
        <span className="tabular-nums">{(counts?.total ?? 0).toLocaleString()}</span>
      </p>
      <p className="mt-2 text-xs text-soft">
        Counts cover the whole 3D bouquet. Only complete phrases are counted; ♥ fills the leftover
        gaps.
      </p>
    </div>
  );
}

/** BCP 47 tags so screen readers pronounce each phrase in its own language. */
function langTag(i: number): string {
  return ['en', 'nl', 'tr', 'es-MX', 'hy'][i] ?? 'en';
}
