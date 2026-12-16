import { useId, useMemo } from 'react';
import { searchLanguages } from '../lib/search';
import { searchSummary } from '../lib/searchSummary';
import { useBouquetStore } from '../store/useBouquetStore';
import { ui } from './ui';

export function SearchBox() {
  const search = useBouquetStore((s) => s.search);
  const showHearts = useBouquetStore((s) => s.showHearts);
  const perLang = useBouquetStore((s) => s.bouquet?.counts.perLang);
  const set = useBouquetStore((s) => s.set);
  const showAll = useBouquetStore((s) => s.showAll);
  const id = useId();

  const summary = useMemo(
    () => searchSummary(search, searchLanguages(search), perLang ?? []),
    [search, perLang],
  );

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor={id} className={ui.label}>
          Find a phrase or language
        </label>
        <input
          id={id}
          type="search"
          value={search}
          placeholder="seviyorum, jou, Armenian…"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => set({ search: e.target.value })}
          className={ui.field}
        />
        <p aria-live="polite" className="min-h-5 text-sm text-soft">
          {summary}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={ui.button} onClick={showAll}>
          Show all
        </button>
        <button
          type="button"
          className={ui.button}
          aria-pressed={!showHearts}
          onClick={() => set({ showHearts: !showHearts })}
        >
          {showHearts ? 'Hide ♥ fill' : 'Show ♥ fill'}
        </button>
      </div>
    </div>
  );
}
