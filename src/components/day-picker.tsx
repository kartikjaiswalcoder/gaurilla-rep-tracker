import { WEEKDAYS } from "@/lib/schedule";
import { cn } from "@/lib/utils";

/** Seven toggles, Mon–Sun. `value` holds the selected weekday indexes (0 = Monday). */
export function DayPicker({
  value,
  onChange,
  className,
}: {
  value: number[];
  onChange: (next: number[]) => void;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-7 gap-1.5", className)}>
      {WEEKDAYS.map((label, i) => {
        const on = value.includes(i);
        return (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(on ? value.filter((d) => d !== i) : [...value, i].sort((x, y) => x - y))
            }
            className={cn(
              "flex aspect-square items-center justify-center rounded-md border font-mono text-[11px] uppercase tracking-wider transition-colors",
              on
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
