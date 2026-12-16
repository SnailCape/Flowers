import { useRef } from 'react';
import { useBouquetStore } from '../store/useBouquetStore';
import { ui } from './ui';

interface UploadButtonProps {
  onFile: (file: File) => void;
  error: string | null;
}

export function UploadButton({ onFile, error }: UploadButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const hasPhoto = useBouquetStore((s) => s.photo !== null);
  const setPhoto = useBouquetStore((s) => s.setPhoto);

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = '';
        }}
      />
      <button type="button" className={ui.primary} onClick={() => input.current?.click()}>
        Choose a flower photo
      </button>
      <p className={ui.hint}>Or drop one on the bouquet. Your photo never leaves this device.</p>
      {hasPhoto && (
        <button
          type="button"
          className="min-h-11 text-sm text-soft underline decoration-ink/20 underline-offset-4 transition-colors duration-150 ease-soft hover:text-ink"
          onClick={() => setPhoto(null)}
        >
          Back to the sample bouquet
        </button>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-rose/50 bg-rose/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
