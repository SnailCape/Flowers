import { LANGUAGES, langTag } from '../lib/phrases';
import { useBouquetStore } from '../store/useBouquetStore';

export function LanguageList() {
  const counts = useBouquetStore((s) => s.bouquet?.counts);
  const visible = useBouquetStore((s) => s.visible);
  const toggle = useBouquetStore((s) => s.toggleLanguage);
  const focusLang = useBouquetStore((s) => s.focusLang);
  const toggleFocus = useBouquetStore((s) => s.toggleFocus);
  const perLang = counts?.perLang ?? LANGUAGES.map(() => 0);
  const max = Math.max(1, ...perLang);

  return (
    <div>
      <ul className="space-y-1">
        {LANGUAGES.map((l, i) => {
          const n = perLang[i] ?? 0;
          const on = visible[i] !== false;
          const focused = focusLang === i;
          return (
            <li
              key={l.name}
              className={`grid grid-cols-[auto_1fr] items-center rounded-lg transition-[background-color,opacity] duration-150 ease-soft ${
                focused ? 'bg-ink/8' : 'hover:bg-ink/4'
              } ${on || focused ? '' : 'opacity-55'}`}
            >
              <label className="grid size-11 cursor-pointer place-items-center">
                <input
                  type="checkbox"
                  checked={on}
                  aria-label={`Show ${l.name}`}
                  onChange={() => toggle(i)}
                  className="size-5 cursor-pointer accent-rose"
                />
              </label>
              <button
                type="button"
                aria-pressed={focused}
                aria-label={`Highlight ${l.name}`}
                onClick={() => toggleFocus(i)}
                className="grid min-h-11 cursor-pointer grid-cols-[1fr_auto] items-center gap-x-3 rounded-lg py-2 pr-2 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{l.name}</span>
                  <span
                    className="block truncate font-art text-sm font-medium text-gold"
                    lang={langTag(i)}
                  >
                    {l.phrase}
                  </span>
                </span>
                <span className="text-right text-sm tabular-nums">{n.toLocaleString()}</span>
                <span
                  aria-hidden
                  className="col-span-2 col-start-1 mt-2 block h-1 overflow-hidden rounded-full bg-ink/6"
                >
                  <span
                    className="block h-full origin-left rounded-full bg-soft/60 transition-transform duration-300 ease-soft"
                    style={{ transform: `scaleX(${n / max})` }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex items-baseline justify-between border-t border-ink/8 pt-3 text-sm">
        <span className="font-medium">Whole phrases</span>
        <span className="tabular-nums">{(counts?.total ?? 0).toLocaleString()}</span>
      </p>
      <p className="mt-2 text-xs text-soft">
        Tap a language to make its phrases glow; tap it again or press Esc to let go. The checkbox
        shows or hides it. Counts cover the whole 3D bouquet. Only complete phrases are counted; ♥
        fills the leftover gaps.
      </p>
    </div>
  );
}
