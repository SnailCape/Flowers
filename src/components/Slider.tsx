import { useId, type ReactNode } from 'react';
import { ui } from './ui';

interface SliderProps {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  /** Shown after the number, e.g. "columns". */
  unit?: string;
  hint?: string;
  /** Extra text after the value, e.g. "auto". */
  note?: string;
  /** A small control next to the value, e.g. a reset button. */
  action?: ReactNode;
}

export function Slider({
  label,
  min,
  max,
  value,
  onChange,
  unit,
  hint,
  note,
  action,
}: SliderProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={ui.label}>
          {label}
        </label>
        <div className="flex items-baseline gap-3">
          {action}
          <output htmlFor={id} className="text-sm text-soft tabular-nums">
            {value}
            {unit ? ` ${unit}` : ''}
            {note ? ` · ${note}` : ''}
          </output>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-describedby={hint ? hintId : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        className="block h-11 w-full cursor-pointer accent-soft"
      />
      {hint && (
        <p id={hintId} className="text-xs text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}
