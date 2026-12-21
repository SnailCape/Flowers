import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { ControlsPanel } from '../components/ControlsPanel';
import { loadPhoto, PhotoError } from '../components/loadPhoto';
import { BouquetStage } from '../render/BouquetStage';
import { useBouquetBuilder } from '../render/useBouquetBuilder';
import { useBouquetStore } from '../store/useBouquetStore';
import { canHover, useAutoHide } from './useAutoHide';

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

/** Desktop opens with the panel showing; phones open on the bare bouquet. */
const startsWide = () =>
  typeof window === 'undefined' || window.matchMedia('(width >= 860px)').matches;

/**
 * The chrome waits for the bouquet: invisible and unclickable during the
 * intro. `faded` controls step back (zoomed in, or left alone) but come right
 * back under the mouse or keyboard focus.
 */
const appear = (shown: boolean, faded = false) =>
  `transition-[opacity,transform] duration-500 ease-soft ${
    !shown
      ? 'pointer-events-none opacity-0'
      : faded
        ? 'opacity-0 hover:opacity-100 focus-within:opacity-100 focus-visible:opacity-100'
        : 'opacity-100'
  }`;

export function EditorPage() {
  useBouquetBuilder();
  const caption = useBouquetStore((s) => s.caption);
  const building = useBouquetStore((s) => s.building);
  const introPlaying = useBouquetStore((s) => s.introPlaying);
  const empty = useBouquetStore((s) => s.bouquet !== null && s.bouquet.buffers.count === 0);
  const setPhoto = useBouquetStore((s) => s.setPhoto);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(startsWide);
  const ready = !introPlaying;
  // Zoomed in to read the words: the title and caption step aside.
  const zoomed = useBouquetStore((s) => s.zoomed);
  const [hover] = useState(canHover);

  // Edit controls step aside when zoomed in, and after 10 s without the mouse over them.
  // With a mouse they only fade (hovering brings them back); on touch screens the
  // sheet tucks away and Edit bouquet brings it back.
  const panelAuto = useAutoHide(ready && panelOpen);
  const panelAway = zoomed || panelAuto.idle;
  const panelShown = ready && panelOpen && (hover || !panelAway);
  const editShown = ready && !panelShown && (hover || !zoomed);
  const editAuto = useAutoHide(editShown);
  const openPanel = () => {
    setPanelOpen(true);
    panelAuto.wake();
  };

  // Coming back from a gift link in the same tab: return to the editor's own photo.
  useEffect(() => {
    if (useBouquetStore.getState().shared) useBouquetStore.getState().setShared(null);
  }, []);

  const onFile = useCallback(
    async (file: File) => {
      setError(null);
      try {
        setPhoto(await loadPhoto(file));
      } catch (err) {
        setError(
          err instanceof PhotoError ? err.message : 'Something went wrong reading that photo.',
        );
      }
    },
    [setPhoto],
  );

  return (
    <main
      className="fixed inset-0 overflow-hidden bg-bg"
      onDragEnter={(e) => hasFiles(e) && setDragging(true)}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files[0];
        if (file) void onFile(file);
      }}
    >
      <section aria-label="Your bouquet" className="absolute inset-0">
        <BouquetStage className="h-full w-full cursor-grab active:cursor-grabbing" />
      </section>

      <header
        inert={!ready}
        className={`pointer-events-none absolute top-0 left-0 max-w-[calc(100%-10rem)] p-4 sm:p-6 ${appear(ready && !zoomed)}`}
      >
        <h1 className="text-xl leading-tight sm:text-2xl">Flowers for you</h1>
        <p className="mt-1 text-sm text-soft">
          Every petal is written in &lsquo;I love you&rsquo; &mdash; five languages, one bouquet.
        </p>
      </header>

      <p
        className={`pointer-events-none absolute inset-x-0 bottom-0 px-6 pb-8 text-center font-display text-2xl font-semibold break-words text-ink transition-opacity duration-700 ease-soft sm:text-3xl 2xl:text-4xl ${
          ready && !zoomed ? 'opacity-100' : 'opacity-0'
        } ${panelOpen ? 'wide:px-[calc(var(--panel-w)+3rem)]' : ''}`}
      >
        {caption}
      </p>

      <p
        aria-live="polite"
        className={`pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-panel px-3 py-1 text-xs text-soft transition-opacity duration-150 ease-soft sm:top-6 ${
          building && ready ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {building ? 'Writing your bouquet…' : ''}
      </p>

      {empty && (
        <p className="absolute top-1/3 left-1/2 w-[min(28rem,calc(100%-3rem))] -translate-x-1/2 rounded-xl border border-ink/8 bg-panel p-4 text-center text-sm">
          Nothing left to draw. Lower <strong>Background cut</strong> to bring the flowers back.
        </p>
      )}

      {/* Shown while the panel is closed. */}
      <button
        type="button"
        inert={!editShown}
        onClick={openPanel}
        {...editAuto.bind}
        aria-controls="controls"
        aria-expanded={panelShown}
        className={`absolute top-4 right-4 min-h-11 rounded-lg border border-ink/10 bg-panel px-4 text-sm font-medium text-ink hover:border-ink/20 hover:bg-raised sm:top-6 sm:right-6 ${appear(
          editShown,
          hover && (zoomed || editAuto.idle),
        )}`}
      >
        Edit bouquet
      </button>

      <aside
        id="controls"
        aria-label="Controls"
        inert={!panelShown}
        {...panelAuto.bind}
        className={`panel-scroll absolute inset-x-0 bottom-0 max-h-[64dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-ink/10 bg-panel p-5 wide:inset-x-auto wide:top-4 wide:right-4 wide:bottom-4 wide:max-h-none wide:w-(--panel-w) wide:rounded-2xl wide:border 2xl:top-6 2xl:right-6 2xl:bottom-6 ${appear(
          panelShown,
          hover && panelAway,
        )} ${panelShown ? 'translate-0' : 'translate-y-4 wide:translate-x-4 wide:translate-y-0'}`}
      >
        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-soft">Edit bouquet</p>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label="Hide controls"
            aria-controls="controls"
            aria-expanded={panelOpen}
            className="-mr-2 min-h-11 rounded-lg px-3 text-sm text-soft transition-colors duration-150 ease-soft hover:bg-ink/6 hover:text-ink"
          >
            Hide
          </button>
        </div>
        <ControlsPanel onFile={(f) => void onFile(f)} uploadError={error} />
      </aside>

      {dragging && (
        <div className="pointer-events-none absolute inset-4 grid place-items-center rounded-2xl border-2 border-dashed border-ink/30 bg-bg/70">
          <p className="font-display text-2xl font-semibold text-ink">Drop your photo here</p>
        </div>
      )}
    </main>
  );
}
