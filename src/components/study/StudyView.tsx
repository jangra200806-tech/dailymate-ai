import { useState, type FormEvent } from "react";
import {
  CircleHelp,
  ClipboardList,
  GraduationCap,
  Lightbulb,
  ListChecks,
  LoaderCircle,
  NotebookPen,
  Sparkles,
} from "lucide-react";
import { useAiTask } from "@/hooks/useAiTask";
import { requestStudy } from "@/lib/api";
import type { StudyLevel, StudyMode, StudyPayload } from "@/lib/ai-types";
import { cn } from "@/lib/cn";
import { labelClass, primaryButtonClass, textareaClass } from "@/lib/styles";
import { OptionPills, type PillOption } from "../ui/OptionPills";
import { SelectField } from "../ui/SelectField";
import { ToolHeader } from "../ui/ToolHeader";
import { ToolOutputPanel } from "../ui/ToolOutputPanel";

const MODE_OPTIONS: readonly PillOption<StudyMode>[] = [
  { value: "explain", label: "Explain a topic", icon: Lightbulb },
  { value: "question", label: "Answer a question", icon: CircleHelp },
  { value: "notes", label: "Create notes", icon: NotebookPen },
  { value: "practice", label: "Practice questions", icon: ListChecks },
  { value: "mcq", label: "Multiple choice (MCQ)", icon: ClipboardList },
];

const LEVEL_OPTIONS: readonly { value: StudyLevel; label: string }[] = [
  { value: "middle", label: "Middle school" },
  { value: "high", label: "High school" },
  { value: "college", label: "College / university" },
  { value: "exam", label: "Exam preparation" },
];

const COUNT_OPTIONS = [5, 6, 8, 10].map((count) => ({
  value: String(count),
  label: `${count} questions`,
}));

type ModeConfig = {
  outputTitle: string;
  buttonLabel: string;
  loadingLabel: string;
  topicLabel: string;
  topicPlaceholder: string;
  topicRows: number;
  emptyTitle: string;
  emptyDescription: string;
};

const MODE_CONFIG: Record<StudyMode, ModeConfig> = {
  explain: {
    outputTitle: "Explanation",
    buttonLabel: "Explain it",
    loadingLabel: "Building a clear explanation…",
    topicLabel: "Topic to explain",
    topicPlaceholder: "e.g. Photosynthesis, Bayes' theorem, or how HTTP requests work.",
    topicRows: 3,
    emptyTitle: "Your explanation will appear here",
    emptyDescription:
      "Tell DailyMate what you're learning and the level to aim for. You'll get the big idea, a step-by-step breakdown and a memorable example.",
  },
  question: {
    outputTitle: "Worked answer",
    buttonLabel: "Answer my question",
    loadingLabel: "Working through your question…",
    topicLabel: "Your study question",
    topicPlaceholder:
      "e.g. Why does a ball thrown upward slow down before falling back? Explain the forces involved.",
    topicRows: 4,
    emptyTitle: "Your worked answer will appear here",
    emptyDescription:
      "Paste a homework or exam question to see the reasoning step by step, followed by a clear final answer.",
  },
  notes: {
    outputTitle: "Study notes",
    buttonLabel: "Create notes",
    loadingLabel: "Organising your study notes…",
    topicLabel: "Topic for your notes",
    topicPlaceholder: "e.g. The French Revolution — causes, key events and outcomes.",
    topicRows: 3,
    emptyTitle: "Your study notes will appear here",
    emptyDescription:
      "Get concise, exam-ready notes with key terms defined, memory aids and a quick self-check.",
  },
  practice: {
    outputTitle: "Practice set",
    buttonLabel: "Generate questions",
    loadingLabel: "Writing practice questions…",
    topicLabel: "Topic for practice",
    topicPlaceholder: "e.g. Solving quadratic equations by factoring.",
    topicRows: 3,
    emptyTitle: "Your practice set will appear here",
    emptyDescription:
      "Get a mix of easy, medium and challenging questions, with an answer key and explanations at the end.",
  },
  mcq: {
    outputTitle: "MCQ quiz",
    buttonLabel: "Generate MCQs",
    loadingLabel: "Writing multiple-choice questions…",
    topicLabel: "Topic for MCQs",
    topicPlaceholder: "e.g. Photosynthesis — light and dark reactions, for a high-school biology class.",
    topicRows: 3,
    emptyTitle: "Your MCQ quiz will appear here",
    emptyDescription:
      "Get multiple-choice questions with four options each, followed by an answer key with a short explanation for every answer.",
  },
};

export function StudyView() {
  const [mode, setMode] = useState<StudyMode>("explain");
  const [level, setLevel] = useState<StudyLevel>("high");
  const [topic, setTopic] = useState("");
  const [context, setContext] = useState("");
  const [questionCount, setQuestionCount] = useState(6);

  const { status, text, error, execute, retry, regenerate, reset } =
    useAiTask<StudyPayload>(requestStudy);
  const config = MODE_CONFIG[mode];

  const trimmedTopic = topic.trim();
  const topicTooShort = trimmedTopic.length > 0 && trimmedTopic.length < 3;
  const canSubmit = trimmedTopic.length >= 3 && status !== "loading";
  const usesCount = mode === "practice" || mode === "mcq";

  const handleModeChange = (next: StudyMode) => {
    setMode(next);
    reset();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    const payload: StudyPayload = { mode, level, topic: trimmedTopic };
    const trimmedContext = context.trim();
    if (trimmedContext) payload.context = trimmedContext;
    if (usesCount) payload.count = questionCount;

    void execute(payload);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-7 sm:px-6 sm:pt-9 lg:px-8">
      <ToolHeader
        icon={<GraduationCap size={14} aria-hidden="true" />}
        eyebrow="Study Helper"
        title={
          <>
            Learn it once, <em className="italic text-accent">remember it longer.</em>
          </>
        }
        description="Get patient explanations, worked answers, tidy study notes, practice questions and multiple-choice quizzes — pitched at exactly the right level."
      />

      <div className="mt-7 grid items-start gap-5 xl:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="panel-card animate-fade-up space-y-5 rounded-[28px] border border-line bg-surface p-5 shadow-soft transition-colors duration-300 hover:border-line-strong sm:p-6"
        >
          <div>
            <p id="study-mode-label" className="mb-1.5 text-[13px] font-bold text-ink-soft">
              How can I help you study?
            </p>
            <OptionPills
              label="Study mode"
              value={mode}
              options={MODE_OPTIONS}
              onChange={handleModeChange}
            />
          </div>

          <div className={cn("grid gap-4", usesCount && "sm:grid-cols-2")}>
            <SelectField
              label="Study level"
              value={level}
              options={LEVEL_OPTIONS}
              onChange={(value) => setLevel(value as StudyLevel)}
            />
            {usesCount ? (
              <SelectField
                label="Number of questions"
                value={String(questionCount)}
                options={COUNT_OPTIONS}
                onChange={(value) => setQuestionCount(Number(value))}
              />
            ) : null}
          </div>

          <div>
            <label htmlFor="study-topic" className={labelClass}>
              <span>{config.topicLabel}</span>
              <span className="font-medium text-muted">{topic.length.toLocaleString()}/4,000</span>
            </label>
            <textarea
              id="study-topic"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              maxLength={4000}
              rows={config.topicRows}
              placeholder={config.topicPlaceholder}
              aria-invalid={topicTooShort || undefined}
              className={textareaClass}
            />
            {topicTooShort ? (
              <p className="mt-1.5 text-xs font-semibold text-danger" role="alert">
                Add a little more detail — at least 3 characters.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="study-context" className={labelClass}>
              <span>Source material or syllabus (optional)</span>
              <span className="font-medium text-muted">{context.length.toLocaleString()}/4,000</span>
            </label>
            <textarea
              id="study-context"
              value={context}
              onChange={(event) => setContext(event.target.value)}
              maxLength={4000}
              rows={3}
              placeholder="Paste a textbook excerpt, list the chapters to cover, or mention what you find confusing."
              className={textareaClass}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!canSubmit} className={primaryButtonClass}>
              {status === "loading" ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  Thinking…
                </>
              ) : (
                <>
                  <Sparkles size={16} aria-hidden="true" />
                  {config.buttonLabel}
                </>
              )}
            </button>
            <p className="max-w-xs text-xs leading-relaxed text-muted">
              Your question goes securely to Groq. Nothing is stored on a server.
            </p>
          </div>
        </form>

        <ToolOutputPanel
          icon={<GraduationCap size={16} aria-hidden="true" />}
          title={config.outputTitle}
          emptyIcon={<GraduationCap size={22} aria-hidden="true" />}
          emptyTitle={config.emptyTitle}
          emptyDescription={config.emptyDescription}
          status={status}
          text={text}
          error={error}
          onRetry={retry}
          onRegenerate={regenerate}
          onClear={reset}
          loadingLabel={config.loadingLabel}
          copyLabel="Copy result"
        />
      </div>
    </div>
  );
}
