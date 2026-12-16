import { BouquetStage } from '../render/BouquetStage';
import { useBouquetBuilder } from '../render/useBouquetBuilder';
import { useBouquetStore } from '../store/useBouquetStore';

export function EditorPage() {
  useBouquetBuilder();
  const caption = useBouquetStore((s) => s.caption);

  return (
    <main className="mx-auto max-w-[1400px] p-4 sm:p-6">
      <header className="mb-5">
        <h1 className="text-[clamp(2rem,4vw,2.75rem)] leading-tight">Flowers for you</h1>
        <p className="mt-1.5 text-soft">
          Every petal is written in &lsquo;I love you&rsquo; &mdash; five languages, one bouquet.
        </p>
      </header>

      <div className="grid gap-5 wide:grid-cols-[minmax(0,1fr)_340px]">
        <section
          aria-label="Your bouquet"
          className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-[radial-gradient(ellipse_at_center,var(--color-stage-inner),var(--color-stage-outer)_75%)]"
        >
          <BouquetStage className="h-[min(78vh,760px)] min-h-[420px] w-full cursor-grab active:cursor-grabbing" />
          <p className="pointer-events-none pb-6 text-center font-display text-2xl text-ink sm:text-3xl">
            {caption}
          </p>
        </section>

        <aside aria-label="Controls" className="rounded-2xl border border-line bg-panel p-5">
          <p className="text-soft">Controls arrive in stage 4.</p>
        </aside>
      </div>
    </main>
  );
}
