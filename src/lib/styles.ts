/** Shared Tailwind class strings used across forms and buttons. */

export const inputClass =
  "w-full rounded-2xl border border-line bg-canvas/60 px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:text-muted/80 shadow-[inset_0_1px_0_rgb(255_255_255_/_0.025)] transition duration-200 focus:border-brand/70 focus:bg-canvas/80 focus:outline-none focus:ring-4 focus:ring-brand/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

export const textareaClass = `${inputClass} min-h-[120px] resize-y`;

export const labelClass =
  "mb-1.5 flex items-center justify-between gap-2 text-[13px] font-bold text-ink-soft";

export const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3 text-sm font-bold text-on-brand shadow-pop transition-all duration-200 hover:bg-brand-hover hover:shadow-glow-orange active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted disabled:shadow-none";

export const secondaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-[13px] font-semibold text-ink-soft shadow-soft transition-all duration-200 hover:border-line-strong hover:bg-surface-2 hover:text-ink hover:shadow-glow-emerald active:scale-[0.98]";

export const cardClass = "panel-card rounded-[28px] border border-line bg-surface shadow-soft";
