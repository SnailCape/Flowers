import { useCallback, useState, type DragEvent } from 'react';
import { ControlsPanel } from '../components/ControlsPanel';
import { loadPhoto, PhotoError } from '../components/loadPhoto';
import { BouquetStage } from '../render/BouquetStage';
import { useBouquetBuilder } from '../render/useBouquetBuilder';
import { useBouquetStore } from '../store/useBouquetStore';

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

export function EditorPage() {
  useBouquetBuilder();
  const caption = useBouquetStore((s) => s.caption);
  const building = useBouquetStore((s) => s.building);
  const introPlaying = useBouquetStore((s) => s.introPlaying);
  const empty = useBouquetStore((s) => s.bouquet !== null && s.bouquet.buffers.count === 0);
  const setPhoto = useBouquetStore((s) => s.setPhoto);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <main className="mx-auto flex max-w-[2400px] flex-col p-4 wide:h-dvh wide:overflow-hidden sm:p-6 2xl:px-10 2xl:pb-8">
      <header className="mb-5 shrink-0 2xl:mb-6">
        <h1 className="text-[clamp(2rem,3.2vw,3.5rem)] leading-tight">Flowers for you</h1>
        <p className="mt-2 text-soft">
          Every petal is written in &lsquo;I love you&rsquo; &mdash; five languages, one bouquet.
        </p>
      </header>

      <div className="grid gap-5 wide:min-h-0 wide:flex-1 wide:grid-cols-[minmax(0,1fr)_clamp(340px,22vw,420px)] 2xl:gap-6">
        <section
          aria-label="Your bouquet"
          className="relative flex flex-col overflow-hidden rounded-2xl border border-ink/8 bg-[radial-gradient(ellipse_at_50%_42%,var(--color-stage-inner),var(--color-stage-outer)_72%)] wide:min-h-0"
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
          <BouquetStage className="h-[min(62vh,560px)] min-h-[360px] w-full cursor-grab active:cursor-grabbing wide:h-auto wide:min-h-0 wide:flex-1" />
          <p
            className={`pointer-events-none px-4 pb-6 text-center font-display text-2xl font-semibold break-words text-ink transition-opacity duration-700 ease-soft sm:text-3xl 2xl:text-4xl ${introPlaying ? 'opacity-0' : 'opacity-100'}`}
          >
            {caption}
          </p>

          <p
            aria-live="polite"
            className={`pointer-events-none absolute top-3 right-3 rounded-full bg-bg/80 px-3 py-1 text-xs text-soft transition-opacity ${building && !introPlaying ? 'opacity-100' : 'opacity-0'}`}
          >
            {building ? 'Writing your bouquet…' : ''}
          </p>

          {empty && (
            <p className="absolute inset-x-6 top-1/3 rounded-xl bg-bg/85 p-4 text-center text-sm">
              Nothing left to draw. Lower <strong>Background cut</strong> to bring the flowers back.
            </p>
          )}

          {dragging && (
            <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-xl border-2 border-dashed border-ink/40 bg-bg/70">
              <p className="font-display text-2xl font-semibold text-ink">Drop your photo here</p>
            </div>
          )}
        </section>

        <aside
          aria-label="Controls"
          className="panel-scroll rounded-2xl border border-ink/8 bg-panel p-5 wide:min-h-0 wide:overflow-y-auto wide:overscroll-contain"
        >
          <ControlsPanel onFile={(f) => void onFile(f)} uploadError={error} />
        </aside>
      </div>
    </main>
  );
}
