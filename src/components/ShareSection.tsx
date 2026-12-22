import { useId, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { linkInputs, makeShareLink } from '../store/shareLink';
import { useBouquetStore } from '../store/useBouquetStore';
import { ui } from './ui';

const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

/** Makes the gift link: the whole bouquet packed into the address, no account or server. */
export function ShareSection() {
  const ready = useBouquetStore((s) => s.grid !== null);
  const inputs = useBouquetStore(useShallow(linkInputs));
  // The last link, with what it was made from: once the bouquet changes it is hidden.
  const [made, setMade] = useState<{ url: string; from: readonly unknown[] } | null>(null);
  const [status, setStatus] = useState('');
  const [copyFailed, setCopyFailed] = useState(false);
  const fieldId = useId();
  const stale = made !== null && made.from.some((v, i) => v !== inputs[i]);
  const link = made && !stale ? made.url : null;

  const copy = async () => {
    const from = linkInputs(useBouquetStore.getState());
    const url = await makeShareLink();
    if (!url) return;
    setMade({ url, from });
    try {
      await navigator.clipboard.writeText(url);
      setCopyFailed(false);
      setStatus('Link copied');
    } catch {
      setCopyFailed(true);
      setStatus('Copy the link below');
    }
  };

  return (
    <div className="space-y-3">
      <button type="button" className={`${ui.button} w-full`} disabled={!ready} onClick={copy}>
        Copy gift link
      </button>
      <p aria-live="polite" className="min-h-5 text-sm text-ink">
        {stale ? 'You changed the bouquet. Copy the link again to send this version' : status}
      </p>
      {link && copyFailed && (
        <div className="space-y-2">
          <label htmlFor={fieldId} className={ui.label}>
            Gift link
          </label>
          <input
            id={fieldId}
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className={ui.field}
          />
        </div>
      )}
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center text-sm text-soft underline decoration-ink/20 underline-offset-4 transition-colors duration-150 ease-soft hover:text-ink"
        >
          Preview what she&rsquo;ll see
        </a>
      )}
      <p className={ui.hint}>
        The link holds the whole bouquet and caption, but not your photo. Anyone with the link can
        open it.
        {isLocal() && ' Until the site is published, it only works on this computer.'}
      </p>
    </div>
  );
}
