import { useEffect, useRef, type ReactNode } from "react";
import { CircleAlert, RefreshCw, RotateCcw } from "lucide-react";
import type { AiTaskStatus } from "@/hooks/useAiTask";
import { CopyButton } from "./CopyButton";
import { Logo } from "./Logo";
import { Markdown } from "./Markdown";
import { TypingDots } from "./TypingDots";

type Props = {
  icon: ReactNode;
  title: string;
  emptyIcon: ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  status: AiTaskStatus;
  text: string;
  error: string;
  onRetry: () => void;
  onRegenerate?: () => void;
  onClear: () => void;
  loadingLabel: string;
  copyLabel?: string;
};

/** Shared result panel for Writing, Study and Summarizer. */
export function ToolOutputPanel({
  icon,
  title,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  status,
  text,
  error,
  onRetry,
  onRegenerate,
  onClear,
  loadingLabel,
  copyLabel = "Copy",
}: Props) {
  const panelRef = useRef<HTMLElement>(null);

  // On small screens the panel sits under the form, so bring it into view when
  // generation starts. On desktop it is sticky and already visible.
  useEffect(() => {
    if (status !== "loading") return;
    if (window.matchMedia("(max-width: 1279px)").matches) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panelRef.current?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  }, [status]);

  return (
    <section
      ref={panelRef}
      aria-live="polite"
      aria-busy={status === "loading"}
      className="panel-card flex min-h-[440px] min-w-0 scroll-mt-24 flex-col rounded-[28px] border border-line bg-surface p-5 shadow-soft transition-colors duration-300 hover:border-line-strong sm:p-6 xl:sticky xl:top-24"
    >
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl border border-success/15 bg-brand-soft text-brand-ink shadow-[0_0_24px_-10px_rgba(79,168,138,0.5)]">
            {icon}
          </span>
          <h2 className="text-sm font-bold tracking-wide text-ink">{title}</h2>
        </div>
        {status === "success" ? (
          <div className="flex flex-wrap items-center gap-1">
            <CopyButton text={text} label={copyLabel} />
            {onRegenerate ? (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-muted transition-all duration-200 hover:bg-surface-2 hover:text-ink active:scale-[0.97]"
              >
                <RefreshCw size={13} aria-hidden="true" />
                Regenerate
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-muted transition-all duration-200 hover:bg-surface-2 hover:text-ink active:scale-[0.97]"
            >
              <RotateCcw size={13} aria-hidden="true" />
              Clear
            </button>
          </div>
        ) : null}
      </header>

      {status === "idle" ? (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-2xl border border-dashed border-line-strong bg-canvas/60 text-muted">
            {emptyIcon}
          </span>
          <h3 className="mt-4 text-[15px] font-bold text-ink">{emptyTitle}</h3>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-ink-soft">{emptyDescription}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-muted">
            <span className="rounded-full border border-line bg-surface-2/60 px-3 py-1">
              Private to your session
            </span>
            <span className="rounded-full border border-line bg-surface-2/60 px-3 py-1">
              Markdown-ready output
            </span>
            <span className="rounded-full border border-line bg-surface-2/60 px-3 py-1">
              Copy &amp; regenerate
            </span>
          </div>
        </div>
      ) : null}

      {status === "loading" ? (
        <div className="flex flex-1 flex-col">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-ink-soft" role="status">
            <span className="grid size-8 place-items-center rounded-full border border-line bg-surface-2 text-brand-ink">
              <Logo size={20} className="rounded-full bg-transparent" />
            </span>
            <span>{loadingLabel}</span>
            <TypingDots className="text-accent" />
          </div>
          <div className="mt-6 space-y-2.5" aria-hidden="true">
            <div className="skeleton-line h-3.5 w-11/12 rounded-full" />
            <div className="skeleton-line h-3.5 w-full rounded-full" />
            <div className="skeleton-line h-3.5 w-4/5 rounded-full" />
            <div className="skeleton-line h-3.5 w-2/3 rounded-full" />
            <div className="skeleton-line h-3.5 w-3/4 rounded-full" />
            <div className="skeleton-line h-3.5 w-1/2 rounded-full" />
          </div>
          <p className="mt-auto pt-6 text-xs text-muted">
            Generated securely through Groq — your API key never reaches the browser.
          </p>
        </div>
      ) : null}

      {status === "error" ? (
        <div
          role="alert"
          className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-danger/25 bg-danger-soft/60 px-5 py-8 text-center"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-danger/10 text-danger">
            <CircleAlert size={22} aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-bold text-ink">That didn&apos;t go through</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-soft">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-[13px] font-bold text-canvas transition-all duration-200 hover:opacity-90 hover:shadow-glow-emerald active:scale-95"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : null}

      {status === "success" ? <Markdown content={text} className="ai-response-enter" /> : null}
    </section>
  );
}
