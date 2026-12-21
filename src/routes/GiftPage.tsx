import { useEffect, useState } from 'react';
import { LanguageChips } from '../components/LanguageChips';
import { ShareError } from '../lib/shareCodec';
import { BouquetStage } from '../render/BouquetStage';
import { useBouquetBuilder } from '../render/useBouquetBuilder';
import { openShared } from '../store/shareLink';
import { useBouquetStore } from '../store/useBouquetStore';

interface GiftPageProps {
  /** The encoded bouquet from the link (#/b/<data>). */
  data: string;
}

/** What the person receiving the link sees: the intro, the bouquet and the caption. */
export function GiftPage({ data }: GiftPageProps) {
  useBouquetBuilder('gift');
  const caption = useBouquetStore((s) => s.caption);
  const introPlaying = useBouquetStore((s) => s.introPlaying);
  // Only show a bouquet built from this link (not a leftover from the editor).
  const hasShared = useBouquetStore(
    (s) => s.shared !== null && s.bouquet?.photoVersion === s.photoVersion,
  );
  const [error, setError] = useState<string | null>(null);
  const ready = hasShared && !introPlaying;
  // Zoomed in to read the words: the caption steps aside (the language chips stay).
  const zoomed = useBouquetStore((s) => s.zoomed);

  useEffect(() => {
    let cancelled = false;
    openShared(data).then(
      () => {
        if (!cancelled) setError(null);
      },
      (err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ShareError ? err.message : 'This bouquet could not be opened.');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [data]);

  if (error) {
    return (
      <main className="fixed inset-0 grid place-items-center bg-bg p-6">
        <div className="max-w-sm text-center">
          <p className="font-display text-2xl font-semibold">
            This bouquet didn&rsquo;t arrive whole
          </p>
          <p className="mt-3 text-soft">{error}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="fixed inset-0 overflow-hidden bg-bg">
      <section aria-label="Your bouquet" className="absolute inset-0">
        {hasShared && <BouquetStage className="h-full w-full cursor-grab active:cursor-grabbing" />}
      </section>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-4 px-4 pb-6 sm:pb-8">
        <p
          className={`text-center font-display text-2xl font-semibold break-words text-ink transition-opacity duration-700 ease-soft sm:text-3xl 2xl:text-4xl ${
            ready && !zoomed ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {caption}
        </p>
        <div
          inert={!ready}
          className={`pointer-events-auto transition-opacity delay-300 duration-500 ease-soft ${
            ready ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <LanguageChips />
        </div>
      </div>
    </main>
  );
}
