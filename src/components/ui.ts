/** Shared Tailwind class strings, so every control looks and sizes the same. */
export const ui = {
  section: 'border-t border-line pt-5 first:border-t-0 first:pt-0',
  heading: 'mb-3 font-display text-lg text-ink',
  label: 'text-sm font-medium text-ink',
  hint: 'text-sm text-soft',
  field:
    'min-h-11 w-full rounded-lg border border-line bg-bg/70 px-3 text-base text-ink placeholder:text-soft/70 hover:border-soft/60',
  button:
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-bg/60 px-4 text-sm font-medium text-ink hover:border-rose/70 hover:bg-rose/10 active:bg-rose/20 disabled:opacity-50',
  primary:
    'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-rose px-4 text-base font-semibold text-bg hover:bg-rose/90 active:bg-rose/80',
} as const;
