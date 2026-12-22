import { useId } from 'react';
import { usePrefersReducedMotion } from '../render/usePrefersReducedMotion';
import { DETAIL, useBouquetStore, type Motion } from '../store/useBouquetStore';
import { Slider } from './Slider';
import { ui } from './ui';

const MOTIONS: { value: Motion; label: string }[] = [
  { value: 'spin', label: 'Full 360° spin' },
  { value: 'sway', label: 'Gentle sway' },
  { value: 'still', label: 'Still' },
];

export function ShapeControls() {
  const cols = useBouquetStore((s) => s.cols);
  const depth = useBouquetStore((s) => s.depth);
  const tolerance = useBouquetStore((s) => s.tolerance);
  const autoCut = useBouquetStore((s) => s.autoCut);
  const shading = useBouquetStore((s) => s.shading);
  const motion = useBouquetStore((s) => s.motion);
  const showDome = useBouquetStore((s) => s.showDome);
  const set = useBouquetStore((s) => s.set);
  const reduced = usePrefersReducedMotion();
  const motionId = useId();

  return (
    <div className="space-y-3">
      <Slider
        label="Detail"
        min={DETAIL.min}
        max={DETAIL.max}
        value={cols}
        unit="columns"
        onChange={(v) => set({ cols: v })}
      />
      <Slider
        label="3D depth"
        min={0}
        max={100}
        value={depth}
        onChange={(v) => set({ depth: v })}
      />
      <Slider
        label="Background cut"
        min={0}
        max={160}
        value={tolerance}
        {...(autoCut ? { note: 'auto' } : {})}
        action={
          autoCut ? null : (
            <button
              type="button"
              onClick={() => set({ autoCut: true })}
              aria-label="Set the background cut automatically"
              className="-my-3 min-h-tap rounded-lg px-2 text-sm text-ink underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink focus-visible:outline-2 focus-visible:outline-ink"
            >
              Auto
            </button>
          )
        }
        hint={
          autoCut
            ? 'Picked for this photo. Raise it if the background shows; lower it if petals go missing.'
            : 'Raise it if the background shows; lower it if petals go missing. Auto picks it for this photo again.'
        }
        onChange={(v) => set({ tolerance: v, autoCut: false })}
      />
      <Slider
        label="Shading"
        min={0}
        max={100}
        value={shading}
        hint="How much of the photo's light and shadow shows. Letters in the shadows get bolder, so they stay readable."
        onChange={(v) => set({ shading: v })}
      />
      <div className="space-y-1.5 pt-1">
        <label htmlFor={motionId} className={ui.label}>
          Motion
        </label>
        <select
          id={motionId}
          value={motion}
          onChange={(e) => set({ motion: e.target.value as Motion })}
          className={ui.field}
        >
          {MOTIONS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <p className={ui.hint}>
          {reduced
            ? 'Your device asks for reduced motion, so the bouquet stays still. Drag to turn it; scroll or pinch to zoom.'
            : 'Drag to turn it; scroll or pinch to zoom in on the words.'}
        </p>
      </div>
      <label className="-mx-3 flex min-h-tap cursor-pointer items-center gap-3 rounded-lg px-3 transition-colors hover:bg-ink/5">
        <input
          type="checkbox"
          checked={showDome}
          onChange={() => set({ showDome: !showDome })}
          className="size-5 cursor-pointer accent-rose"
        />
        <span className={ui.label}>Snow globe</span>
      </label>
    </div>
  );
}
