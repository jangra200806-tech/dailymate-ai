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
          className="w-full appearance-none rounded-2xl border border-line bg-canvas/60 px-4 py-3 pr-10 text-[15px] font-medium text-ink shadow-[inset_0_1px_0_rgb(255_255_255_/_0.025)] transition duration-200 focus:border-brand/70 focus:bg-canvas/80 focus:outline-none focus:ring-4 focus:ring-brand/15 focus-visible:outline-none"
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
