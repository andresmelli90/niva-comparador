import { cn } from './cn'

export const btnPrimary = (extra?: string) =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-3.5 py-2.5 text-sm font-bold text-white transition-colors',
    'hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-line disabled:text-muted',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
    extra,
  )

export const btnGhost = (extra?: string) =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm font-bold text-ink transition-colors',
    'hover:border-brand disabled:opacity-55',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
    extra,
  )

export const btnGhostOnDark = (extra?: string) =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-3.5 py-2.5 text-sm font-bold text-cream transition-colors',
    'hover:border-cream disabled:opacity-55',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream',
    extra,
  )

export const panel = (extra?: string) =>
  cn('rounded-2xl border border-line bg-card shadow-panel', extra)

export const fieldLabel = (extra?: string) =>
  cn('mb-1 block text-xs font-semibold text-muted', extra)

export const fieldInput = (extra?: string) =>
  cn(
    'h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink',
    'placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15',
    'disabled:opacity-60',
    extra,
  )
