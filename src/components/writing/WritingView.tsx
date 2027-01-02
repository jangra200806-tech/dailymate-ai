import { useState, type FormEvent } from "react";
import {
  Briefcase,
  FileText,
  LoaderCircle,
  Mail,
  Megaphone,
  PenLine,
  Sparkles,
  SpellCheck,
} from "lucide-react";
import { useAiTask } from "@/hooks/useAiTask";
import { requestWriting } from "@/lib/api";
import type { Tone, WritingMode, WritingPayload } from "@/lib/ai-types";
import { labelClass, primaryButtonClass, textareaClass } from "@/lib/styles";
import { OptionPills, type PillOption } from "../ui/OptionPills";
import { SelectField } from "../ui/SelectField";
import { ToolHeader } from "../ui/ToolHeader";
import { ToolOutputPanel } from "../ui/ToolOutputPanel";

const MODE_OPTIONS: readonly PillOption<WritingMode>[] = [
  { value: "email", label: "Email", icon: Mail },
  { value: "application", label: "Application", icon: Briefcase },
  { value: "social", label: "Social caption", icon: Megaphone },
  { value: "blog", label: "Blog post", icon: FileText },
  { value: "grammar", label: "Grammar fix", icon: SpellCheck },
];

const TONE_OPTIONS: readonly { value: Tone; label: string }[] = [
  { value: "professional", label: "Professional" },
  { value: "friendly", label: "Friendly" },
  { value: "formal", label: "Formal" },
  { value: "persuasive", label: "Persuasive" },
  { value: "warm", label: "Warm" },
  { value: "concise", label: "Concise" },
];

type ModeConfig = {
  outputTitle: string;
  buttonLabel: string;
  loadingLabel: string;
  detailsLabel: string;
  detailsPlaceholder: string;
  detailsRows: number;
  contextLabel: string;
  contextPlaceholder: string;
};

const MODE_CONFIG: Record<WritingMode, ModeConfig> = {
  email: {
    outputTitle: "Your email",
    buttonLabel: "Write email",
    loadingLabel: "Writing your email…",
    detailsLabel: "What is the email about?",
    detailsPlaceholder:
      "e.g. Follow up with a client after yesterday's product demo and propose a short call next week.",
    detailsRows: 5,
    contextLabel: "Who is it for? Any details to include? (optional)",
    contextPlaceholder:
      "e.g. Priya, marketing lead at Acme. Mention that the proposal is attached.",
  },
  application: {
    outputTitle: "Your application",
    buttonLabel: "Write application",
    loadingLabel: "Writing your application…",
    detailsLabel: "What are you applying for?",
    detailsPlaceholder:
      "e.g. A summer internship in frontend development at a fintech startup.",
    detailsRows: 5,
    contextLabel: "Your experience, skills and key points (optional)",
    contextPlaceholder:
      "e.g. Final-year CS student, built 3 React projects, led the college coding club, comfortable with TypeScript.",
  },
  social: {
    outputTitle: "Your caption",
    buttonLabel: "Write caption",
    loadingLabel: "Crafting your caption…",
    detailsLabel: "What should the post be about?",
    detailsPlaceholder:
      "e.g. Sharing that our team just launched a new eco-friendly packaging line.",
    detailsRows: 5,
    contextLabel: "Platform and anything to include (optional)",
    contextPlaceholder:
      "e.g. Instagram. Mention the launch date (15 March), keep it upbeat and add a call to action.",
  },
  blog: {
    outputTitle: "Your blog post",
    buttonLabel: "Write blog post",
    loadingLabel: "Writing your blog post…",
    detailsLabel: "Blog topic or working title",
    detailsPlaceholder: "e.g. 5 simple habits that make remote work more productive.",
    detailsRows: 5,
    contextLabel: "Audience, key points and length (optional)",
    contextPlaceholder:
      "e.g. For first-time remote workers. Cover routines, workspace setup and boundaries. Around 600 words.",
  },
  grammar: {
    outputTitle: "Corrected text",
    buttonLabel: "Fix my text",
    loadingLabel: "Polishing your text…",
    detailsLabel: "Paste the text to correct",
    detailsPlaceholder:
      "Paste the paragraph, email or essay you'd like polished. Your meaning and voice are preserved.",
    detailsRows: 7,
    contextLabel: "Any style preference? (optional)",
    contextPlaceholder:
      "e.g. Keep it formal and concise. Don't change the paragraph structure.",
  },
};

export function WritingView() {
  const [mode, setMode] = useState<WritingMode>("email");
  const [tone, setTone] = useState<Tone>("professional");
  const [details, setDetails] = useState("");
  const [context, setContext] = useState("");

  const { status, text, error, execute, retry, regenerate, reset } =
    useAiTask<WritingPayload>(requestWriting);
  const config = MODE_CONFIG[mode];

  const trimmedDetails = details.trim();
  const detailsTooShort = trimmedDetails.length > 0 && trimmedDetails.length < 5;
  const canSubmit = trimmedDetails.length >= 5 && status !== "loading";

  const handleModeChange = (next: WritingMode) => {
    setMode(next);
    reset();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    const payload: WritingPayload = { mode, details: trimmedDetails };
    if (mode !== "grammar") payload.tone = tone;
    const trimmedContext = context.trim();
    if (trimmedContext) payload.context = trimmedContext;

    void execute(payload);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-7 sm:px-6 sm:pt-9 lg:px-8">
      <ToolHeader
        icon={<PenLine size={14} aria-hidden="true" />}
        eyebrow="Writing Assistant"
        title={
          <>
            Words that <em className="italic text-accent">work for you.</em>
          </>
        }
        description="From a quick email to a full blog post — share a few details and get polished, ready-to-use writing in the tone you want."
      />

      <div className="mt-7 grid items-start gap-5 xl:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="panel-card animate-fade-up space-y-5 rounded-[28px] border border-line bg-surface p-5 shadow-soft transition-colors duration-300 hover:border-line-strong sm:p-6"
        >
          <div>
            <p id="writing-mode-label" className="mb-1.5 text-[13px] font-bold text-ink-soft">
              What would you like to write?
            </p>
            <OptionPills
              label="Writing type"
              value={mode}
              options={MODE_OPTIONS}
              onChange={handleModeChange}
            />
          </div>

          {mode !== "grammar" ? (
            <SelectField
              label="Tone"
              value={tone}
              options={TONE_OPTIONS}
              onChange={(value) => setTone(value as Tone)}
            />
          ) : null}

          <div>
            <label htmlFor="writing-details" className={labelClass}>
              <span>{config.detailsLabel}</span>
              <span className="font-medium text-muted">{details.length.toLocaleString()}/6,000</span>
            </label>
            <textarea
              id="writing-details"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={6000}
              rows={config.detailsRows}
              placeholder={config.detailsPlaceholder}
              aria-invalid={detailsTooShort || undefined}
              className={textareaClass}
            />
            {detailsTooShort ? (
              <p className="mt-1.5 text-xs font-semibold text-danger" role="alert">
                Add a little more detail — at least 5 characters.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="writing-context" className={labelClass}>
              <span>{config.contextLabel}</span>
              <span className="font-medium text-muted">{context.length.toLocaleString()}/2,000</span>
            </label>
            <textarea
              id="writing-context"
              value={context}
              onChange={(event) => setContext(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder={config.contextPlaceholder}
              className={textareaClass}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!canSubmit} className={primaryButtonClass}>
              {status === "loading" ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  Writing…
                </>
              ) : (
                <>
                  <Sparkles size={16} aria-hidden="true" />
                  {config.buttonLabel}
                </>
              )}
            </button>
            <p className="max-w-xs text-xs leading-relaxed text-muted">
              Your brief goes securely to Groq. Nothing is stored on a server.
            </p>
          </div>
        </form>

        <ToolOutputPanel
          icon={<PenLine size={16} aria-hidden="true" />}
          title={config.outputTitle}
          emptyIcon={<FileText size={22} aria-hidden="true" />}
          emptyTitle="Your words will appear here"
          emptyDescription="Pick a format, add a few details, and DailyMate will draft something ready to copy and send."
          status={status}
          text={text}
          error={error}
          onRetry={retry}
          onRegenerate={regenerate}
          onClear={reset}
          loadingLabel={config.loadingLabel}
          copyLabel="Copy text"
        />
      </div>
    </div>
  );
}
