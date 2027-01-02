import type { ReactNode } from "react";

type Props = {
  icon: ReactNode;
  eyebrow: string;
  title: ReactNode;
  description: string;
};

/** Shared header for the Writing, Study and Summarizer pages. */
export function ToolHeader({ icon, eyebrow, title, description }: Props) {
  return (
    <header className="page-heading max-w-2xl animate-fade-up">
      <p className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink shadow-soft backdrop-blur">
        {icon}
        {eyebrow}
      </p>
      <h1
        className="mt-3.5 animate-fade-up font-display text-[2.5rem] leading-[1.05] tracking-[-0.01em] text-ink sm:text-5xl"
        style={{ animationDelay: "70ms" }}
      >
        {title}
      </h1>
      <p
        className="mt-3 animate-fade-up text-[15px] leading-relaxed text-ink-soft sm:text-base"
        style={{ animationDelay: "140ms" }}
      >
        {description}
      </p>
    </header>
  );
}
