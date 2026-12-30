import type { RefObject } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  Copy,
  Flag,
  Leaf,
  Lightbulb,
  PencilLine,
  Sparkles,
  Sun,
  WandSparkles,
} from "lucide-react";

import {
  BLOCK_TYPE_LABELS,
  formatDuration,
  timeToMinutes,
  type PlanBlock,
  type PlanResponse,
} from "@/lib/plan";

type PlanResultProps = {
  result: PlanResponse | null;
  isLoading: boolean;
  copied: boolean;
  resultRef: RefObject<HTMLDivElement | null>;
  onCopy: () => void;
  onSample: () => void;
  onEdit: () => void;
};

function EmptyState({ onSample }: { onSample: () => void }) {
  return (
    <div className="result-empty">
      <div className="empty-visual" aria-hidden="true">
        <span className="empty-orbit empty-orbit-one" />
        <span className="empty-orbit empty-orbit-two" />
        <span className="empty-sun">
          <Sun size={30} strokeWidth={1.6} />
        </span>
        <span className="empty-chip empty-chip-clock">
          <Clock3 size={15} />
        </span>
        <span className="empty-chip empty-chip-leaf">
          <Leaf size={15} />
        </span>
        <span className="empty-spark">
          <Sparkles size={13} />
        </span>
      </div>

      <h3>A clearer day starts here.</h3>
      <p>
        Share your priorities and DailyMate will shape them into a realistic
        rhythm — focus, pauses, and all.
      </p>
      <button type="button" className="text-link" onClick={onSample}>
        Try a sample day
        <ArrowRight size={15} />
      </button>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="result-loading" role="status" aria-live="polite">
      <div className="loading-orb" aria-hidden="true">
        <Sparkles size={18} />
      </div>
      <p className="loading-text">Finding the right rhythm for your day…</p>

      <div className="result-loading-body" aria-hidden="true">
        <div className="skeleton skeleton-heading" />
        <div className="skeleton skeleton-sub" />
        <div className="skeleton-rows">
          {[0, 1, 2, 3].map((item) => (
            <div className="skeleton-row" key={item}>
              <div className="skeleton skeleton-time" />
              <div className="skeleton skeleton-dot" />
              <div className="skeleton-lines">
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-line" />
                <div className="skeleton skeleton-line skeleton-line-short" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TimelineBlock({ block, index }: { block: PlanBlock; index: number }) {
  return (
    <li className={`timeline-item type-${block.type} timeline-item-${index}`}>
      <div className="timeline-time">
        <span className="timeline-start">{block.start}</span>
        <span className="timeline-end">{block.end}</span>
      </div>
      <div className="timeline-rail" aria-hidden="true">
        <span className="timeline-dot" />
      </div>
      <div className="timeline-body">
        <span className="timeline-kind">{BLOCK_TYPE_LABELS[block.type]}</span>
        <h4>{block.title}</h4>
        <p>{block.detail}</p>
      </div>
    </li>
  );
}

export function PlanResult({
  result,
  isLoading,
  copied,
  resultRef,
  onCopy,
  onSample,
  onEdit,
}: PlanResultProps) {
  const plan = result?.plan ?? null;
  let totalMinutes = 0;

  if (plan && plan.blocks.length > 0) {
    const firstBlock = plan.blocks[0];
    const lastBlock = plan.blocks[plan.blocks.length - 1];
    totalMinutes = timeToMinutes(lastBlock.end) - timeToMinutes(firstBlock.start);
  }

  return (
    <aside className="result-card" ref={resultRef} aria-label="Your daily plan">
      <div className="panel-top">
        <p className="panel-label">
          <span>02</span>
          Your plan
        </p>

        {plan && !isLoading ? (
          <button
            type="button"
            className={`copy-button${copied ? " is-copied" : ""}`}
            onClick={onCopy}
            aria-label={copied ? "Plan copied to clipboard" : "Copy plan to clipboard"}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copied" : "Copy plan"}
          </button>
        ) : null}
      </div>

      {isLoading ? <LoadingState /> : null}

      {!isLoading && !plan ? <EmptyState onSample={onSample} /> : null}

      {!isLoading && result && plan ? (
        <div className="result-content">
          <div className="result-meta">
            {result.source === "ai" ? (
              <span className="plan-source plan-source-ai">
                <Sparkles size={12} />
                AI-personalized
              </span>
            ) : (
              <span className="plan-source plan-source-demo">
                <WandSparkles size={12} />
                Smart template
              </span>
            )}
            <span className="result-count">
              <Clock3 size={13} />
              {plan.blocks.length} blocks · {formatDuration(totalMinutes)}
            </span>
          </div>

          <h3 className="result-headline">{plan.headline}</h3>
          <p className="result-summary">{plan.summary}</p>

          <ol className="timeline">
            {plan.blocks.map((block, index) => (
              <TimelineBlock
                block={block}
                index={index}
                key={`${block.start}-${index}`}
              />
            ))}
          </ol>

          <div className="result-insights">
            <article className="tip-card">
              <h4>
                <Lightbulb size={15} />
                One thing to remember
              </h4>
              <p>{plan.focusTip}</p>
            </article>
            <article className="win-card">
              <h4>
                <Flag size={15} />
                Today&apos;s win
              </h4>
              <p>{plan.dayWin}</p>
            </article>
          </div>

          <div className="result-footer">
            <span>Paced for your energy today.</span>
            <button type="button" className="text-link text-link-quiet" onClick={onEdit}>
              Edit inputs
              <PencilLine size={13} />
            </button>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
