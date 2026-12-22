import { useState } from 'react';
import { CARD_ENCODE, KeepsakeError, makeCard, makePicture, savePng } from '../render/keepsakes';
import { makeShareLink } from '../store/shareLink';
import { useBouquetStore } from '../store/useBouquetStore';
import { ui } from './ui';

const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

/** A high-resolution picture, and a printable card whose QR code opens the gift link. */
export function KeepSection() {
  const ready = useBouquetStore((s) => s.grid !== null && s.bouquet !== null && !s.introPlaying);
  const [busy, setBusy] = useState<'picture' | 'card' | null>(null);
  const [status, setStatus] = useState('');

  const run = async (kind: 'picture' | 'card') => {
    setBusy(kind);
    setStatus(kind === 'picture' ? 'Making the picture…' : 'Making the card…');
    try {
      const { caption } = useBouquetStore.getState();
      if (kind === 'picture') {
        await savePng(await makePicture(caption), 'flowers-for-you.png');
        setStatus('Picture saved');
      } else {
        const link = await makeShareLink('c', CARD_ENCODE);
        if (!link) throw new KeepsakeError('The bouquet is not ready yet.');
        await savePng(await makeCard(caption, link), 'flowers-for-you-card.png');
        setStatus('Card saved');
      }
    } catch (err) {
      setStatus(err instanceof KeepsakeError ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={ui.button}
          disabled={!ready || busy !== null}
          onClick={() => void run('picture')}
        >
          Save picture
        </button>
        <button
          type="button"
          className={ui.button}
          disabled={!ready || busy !== null}
          onClick={() => void run('card')}
        >
          Download card
        </button>
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-ink">
        {status}
      </p>
      <p className={ui.hint}>
        The picture is 2400 × 3000 pixels. The card prints at 5 × 7 inches; print it at full size so
        its QR code scans. The card&rsquo;s link keeps every letter, with simpler colors so the code
        stays easy to read.
        {isLocal() && ' Until the site is published, the QR code only works on this computer.'}
      </p>
    </div>
  );
}
