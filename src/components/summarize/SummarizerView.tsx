import { useState, type FormEvent } from "react";
import {
  AlignLeft,
  FileText,
  Layers,
  List as ListIcon,
  LoaderCircle,
  NotebookPen,
  Sparkles,
} from "lucide-react";
import { useAiTask } from "@/hooks/useAiTask";
import { requestSummary } from "@/lib/api";
import type { SummaryFocus, SummaryPayload } from "@/lib/ai-types";
import { cn } from "@/lib/cn";
import { labelClass, primaryButtonClass, textareaClass } from "@/lib/styles";
import { OptionPills, type PillOption } from "../ui/OptionPills";
import { ToolHeader } from "../ui/ToolHeader";
import { ToolOutputPanel } from "../ui/ToolOutputPanel";

const MIN_LENGTH = 30;
const MAX_LENGTH = 15_000;

const FOCUS_OPTIONS: readonly PillOption<SummaryFocus>[] = [
  { value: "both", label: "Summary + key points + takeaways", icon: Layers },
  { value: "summary", label: "Short summary only", icon: AlignLeft },
  { value: "points", label: "Key points + takeaways", icon: ListIcon },
  { value: "notes", label: "Short notes", icon: NotebookPen },
];

export function SummarizerView() {
  const [text, setText] = useState("");
  const [focus, setFocus] = useState<SummaryFocus>("both");

  const {
    status,
    text: summary,
    error,
    execute,
    retry,
    regenerate,
    reset,
  } = useAiTask<SummaryPayload>(requestSummary);

  const trimmed = text.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < MIN_LENGTH;
  const canSubmit = trimmed.length >= MIN_LENGTH && status !== "loading";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    void execute({ text: trimmed, focus });
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-7 sm:px-6 sm:pt-9 lg:px-8">
      <ToolHeader
        icon={<FileText size={14} aria-hidden="true" />}
        eyebrow="Text Summarizer"
        title={
          <>
            Long text, <em className="italic text-accent">short on noise.</em>
          </>
        }
        description="Paste an article, report or chapter and get a faithful summary, key points, important takeaways or short revision notes — without the fluff."
      />

      <div className="mt-7 grid items-start gap-5 xl:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="panel-card animate-fade-up space-y-5 rounded-[28px] border border-line bg-surface p-5 shadow-soft transition-colors duration-300 hover:border-line-strong sm:p-6"
        >
          <div>
            <label htmlFor="summary-text" className={labelClass}>
              <span>Text to summarize</span>
              <span
                className={cn(
                  "font-medium",
                  text.length > MAX_LENGTH - 1000 ? "text-danger" : "text-muted",
                )}
              >
                {text.length.toLocaleString()}/{MAX_LENGTH.toLocaleString()}
              </span>
            </label>
            <textarea
              id="summary-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={MAX_LENGTH}
              rows={11}
              placeholder="Paste an article, report, meeting notes, a chapter — anything long you'd rather not read twice."
              aria-invalid={tooShort || undefined}
              aria-describedby="summary-help"
              className={cn(textareaClass, "min-h-[240px]")}
            />
            {tooShort ? (
              <p id="summary-help" className="mt-1.5 text-xs font-semibold text-danger" role="alert">
                Paste at least {MIN_LENGTH} characters so there&apos;s enough to summarize.
              </p>
            ) : (
              <p id="summary-help" className="mt-1.5 text-xs text-muted">
                At least {MIN_LENGTH} characters. Up to 15,000 — roughly 2,500 words.
              </p>
            )}
          </div>

          <div>
            <p id="summary-focus-label" className="mb-1.5 text-[13px] font-bold text-ink-soft">
              What should DailyMate pull out?
            </p>
            <OptionPills
              label="Summary style"
              value={focus}
              options={FOCUS_OPTIONS}
              onChange={setFocus}
              columns={2}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!canSubmit} className={primaryButtonClass}>
              {status === "loading" ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  Summarizing…
                </>
              ) : (
                <>
                  <Sparkles size={16} aria-hidden="true" />
                  Summarize text
                </>
              )}
            </button>
            <p className="max-w-xs text-xs leading-relaxed text-muted">
              Your text is sent securely to Groq to create this summary. Nothing is stored on a
              server.
            </p>
          </div>
        </form>

        <ToolOutputPanel
          icon={<FileText size={16} aria-hidden="true" />}
          title="Your summary"
          emptyIcon={<FileText size={22} aria-hidden="true" />}
          emptyTitle="Your summary will appear here"
          emptyDescription="Paste something long — an article, report or set of notes — and get the essence, key points and takeaways in seconds."
          status={status}
          text={summary}
          error={error}
          onRetry={retry}
          onRegenerate={regenerate}
          onClear={reset}
          loadingLabel="Reading and distilling…"
          copyLabel="Copy summary"
        />
      </div>
    </div>
  );
}
