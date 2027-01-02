import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { cn } from "@/lib/cn";

type RotatingTextProps = {
  phrases: readonly string[];
  /** How long each phrase stays on screen, in milliseconds. */
  intervalMs?: number;
  className?: string;
};

type Frame = {
  current: number;
  previous: number | null;
};

/**
 * Cycles through short phrases with a soft fade + slide swap.
 * All phrases are stacked in one grid cell so the layout width never jumps,
 * and rotation stops completely when prefers-reduced-motion is enabled.
 */
export function RotatingText({ phrases, intervalMs = 2800, className }: RotatingTextProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [frame, setFrame] = useState<Frame>({ current: 0, previous: null });

  useEffect(() => {
    if (prefersReducedMotion || phrases.length <= 1) return;

    let clearLeaving: number | undefined;

    const interval = window.setInterval(() => {
      setFrame((previous) => ({
        current: (previous.current + 1) % phrases.length,
        previous: previous.current,
      }));

      if (clearLeaving !== undefined) window.clearTimeout(clearLeaving);
      clearLeaving = window.setTimeout(() => {
        setFrame((previous) => (previous.previous === null ? previous : { ...previous, previous: null }));
      }, 320);
    }, intervalMs);

    return () => {
      window.clearInterval(interval);
      if (clearLeaving !== undefined) window.clearTimeout(clearLeaving);
    };
  }, [intervalMs, phrases.length, prefersReducedMotion]);

  const current = prefersReducedMotion ? 0 : frame.current;
  const previous = prefersReducedMotion ? null : frame.previous;

  return (
    <span className={className}>
      <span className="sr-only">{phrases.join(", ")}.</span>
      <span className="rotating-text" aria-hidden="true">
        {phrases.map((phrase, index) => (
          <span
            key={phrase}
            className={cn(
              "rotating-text__item",
              index === current && "rotating-text__item--current",
              index === previous && "rotating-text__item--leaving",
            )}
          >
            {phrase}
          </span>
        ))}
      </span>
    </span>
  );
}
