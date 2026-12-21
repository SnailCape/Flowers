import { LANGUAGES, langTag } from '../lib/phrases';
import { useBouquetStore } from '../store/useBouquetStore';

/** The five phrases as small buttons; tapping one makes only its phrases glow. */
export function LanguageChips() {
  const focusLang = useBouquetStore((s) => s.focusLang);
  const toggleFocus = useBouquetStore((s) => s.toggleFocus);
  return (
    <ul aria-label="Languages" className="flex flex-wrap justify-center gap-2">
      {LANGUAGES.map((l, i) => {
        const on = focusLang === i;
        return (
          <li key={l.name}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={`Highlight ${l.name}: ${l.phrase}`}
              onClick={() => toggleFocus(i)}
              className={`min-h-11 rounded-full border px-4 font-art text-sm font-medium text-gold transition-[background-color,border-color,opacity] duration-150 ease-soft ${
                on
                  ? 'border-gold/40 bg-ink/10'
                  : 'border-ink/10 opacity-70 hover:border-ink/20 hover:opacity-100'
              }`}
            >
              <span lang={langTag(i)}>{l.phrase}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
