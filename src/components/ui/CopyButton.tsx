import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Copy } from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/cn";

type CopyStatus = "idle" | "copied" | "failed";

type Props = {
  text: string;
  label?: string;
  className?: string;
};

/** Copies text to the clipboard and shows temporary "Copied!" feedback. */
export function CopyButton({ text, label = "Copy", className }: Props) {
  const [status, setStatus] = useState<CopyStatus>("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyToClipboard(text);
    setStatus(ok ? "copied" : "failed");
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setStatus("idle"), 1800);
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-ink active:scale-[0.97]",
        status === "copied" && "text-success",
        status === "failed" && "text-danger",
        className,
      )}
    >
      {status === "copied" ? (
        <Check size={14} aria-hidden="true" />
      ) : status === "failed" ? (
        <CircleAlert size={14} aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
      <span>{status === "copied" ? "Copied!" : status === "failed" ? "Copy failed" : label}</span>
      <span className="sr-only" role="status" aria-live="polite">
        {status === "copied" ? "Copied to clipboard" : status === "failed" ? "Could not copy" : ""}
      </span>
    </button>
  );
}
