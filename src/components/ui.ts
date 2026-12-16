/** Shared Tailwind class strings, so every control looks and sizes the same. */
export const ui = {
  section: 'border-t border-ink/8 pt-5 first:border-t-0 first:pt-0',
  heading: 'mb-3 text-base font-semibold text-ink',
  label: 'text-sm font-medium text-ink',
  hint: 'text-sm text-soft',
  field:
    'min-h-11 w-full rounded-lg border border-ink/10 bg-bg/60 px-3 text-base text-ink transition-colors duration-150 ease-soft placeholder:text-soft/70 hover:border-ink/20',
  button:
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-ink/10 bg-ink/4 px-4 text-sm font-medium text-ink transition-[background-color,border-color,transform] duration-150 ease-soft hover:border-ink/20 hover:bg-ink/8 active:scale-[0.98] disabled:opacity-50',
  primary:
    'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-rose px-4 text-base font-semibold text-bg transition-[background-color,transform] duration-150 ease-soft hover:bg-rose/90 active:scale-[0.98]',
} as const;
