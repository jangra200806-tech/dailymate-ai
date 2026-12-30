/** Shared Tailwind class strings used across forms and buttons. */

export const inputClass =
  "w-full rounded-2xl border border-line bg-canvas/50 px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:text-muted/80 transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

export const textareaClass = `${inputClass} min-h-[120px] resize-y`;

export const labelClass =
  "mb-1.5 flex items-center justify-between gap-2 text-[13px] font-bold text-ink-soft";

export const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-bold text-on-brand shadow-pop transition hover:bg-brand-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted disabled:shadow-none";

export const secondaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-[13px] font-semibold text-ink-soft shadow-soft transition hover:border-line-strong hover:text-ink active:scale-[0.98]";

export const cardClass = "rounded-[28px] border border-line bg-surface shadow-soft";
