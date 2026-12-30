import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { labelClass } from "@/lib/styles";

type Props = {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
};

/** Styled native <select> — keeps mobile pickers and keyboard behaviour native. */
export function SelectField({ label, value, options, onChange, className }: Props) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full appearance-none rounded-2xl border border-line bg-canvas/50 px-4 py-3 pr-10 text-[15px] font-medium text-ink transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10 focus-visible:outline-none"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted"
        />
      </div>
    </div>
  );
}
