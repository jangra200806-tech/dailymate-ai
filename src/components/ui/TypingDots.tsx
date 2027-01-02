import { cn } from "@/lib/cn";

/** Three softly bouncing dots used as a typing / thinking indicator. */
export function TypingDots({ className }: { className?: string }) {
  return (
    <span className={cn("typing-dots inline-flex items-center gap-1", className)} aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="size-1.5 animate-dot rounded-full bg-current"
          style={{ animationDelay: `${index * 0.16}s` }}
        />
      ))}
    </span>
  );
}
