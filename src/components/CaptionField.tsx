import { useId } from 'react';
import { useBouquetStore } from '../store/useBouquetStore';
import { ui } from './ui';

export const CAPTION_MAX = 60;

export function CaptionField() {
  const caption = useBouquetStore((s) => s.caption);
  const set = useBouquetStore((s) => s.set);
  const id = useId();
  const countId = `${id}-count`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className={ui.label}>
          Caption
        </label>
        <span id={countId} className="text-xs text-soft tabular-nums">
          {Array.from(caption).length}/{CAPTION_MAX}
        </span>
      </div>
      <input
        id={id}
        type="text"
        value={caption}
        maxLength={CAPTION_MAX}
        aria-describedby={countId}
        onChange={(e) =>
          set({ caption: Array.from(e.target.value).slice(0, CAPTION_MAX).join('') })
        }
        className={ui.field}
      />
    </div>
  );
}
