import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type PillOption<T extends string> = {
  value: T;
  label: string;
  icon?: LucideIcon;
};

type Props<T extends string> = {
  label: string;
  value: T;
  options: readonly PillOption<T>[];
  onChange: (value: T) => void;
  columns?: 1 | 2 | 3;
  className?: string;
};

const COLUMN_CLASS: Record<1 | 2 | 3, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
};

/** Accessible segmented picker (aria-pressed buttons) used for tool modes. */
export function OptionPills<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = 3,
  className,
}: Props<T>) {
  return (
    <div role="group" aria-label={label} className={cn("grid gap-2", COLUMN_CLASS[columns], className)}>
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-[13px] font-semibold transition-all duration-200 active:scale-[0.98]",
              active
                ? "border-brand bg-brand text-on-brand shadow-pop"
                : "border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-2 hover:text-ink hover:shadow-glow-emerald",
            )}
          >
            {Icon ? (
              <Icon
                size={15}
                aria-hidden="true"
                className={active ? "shrink-0 text-on-brand" : "shrink-0 text-accent"}
              />
            ) : null}
            <span className="leading-tight">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
