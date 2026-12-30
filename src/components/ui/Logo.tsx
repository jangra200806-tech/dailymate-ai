type LogoProps = {
  size?: number;
  className?: string;
};

/** DailyMate's sunrise mark — a half sun rising over a horizon with an accent dot. */
export function Logo({ size = 36, className }: LogoProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${
        className ?? "rounded-[11px] bg-sidebar-2"
      }`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" width={size} height={size} fill="none">
        <path
          d="M18 7.2v2.8M9.6 11.2l2 2M26.4 11.2l-2 2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path d="M11.4 23.4a6.6 6.6 0 0 1 13.2 0Z" fill="var(--gold)" />
        <path d="M8.2 23.6h19.6" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
        <circle cx="27.2" cy="8.6" r="2.3" fill="var(--accent)" />
      </svg>
    </span>
  );
}

export function Brand() {
  return (
    <span className="flex items-center gap-2.5 text-sidebar-ink">
      <Logo size={36} />
      <span className="flex items-center gap-1.5">
        <span className="text-[19px] font-extrabold tracking-[-0.02em]">DailyMate</span>
        <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-on-accent">
          AI
        </span>
      </span>
    </span>
  );
}
