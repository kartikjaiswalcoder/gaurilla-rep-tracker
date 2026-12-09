import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Check, Pencil } from "lucide-react";
import { toast } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import gorillaMark from "@/assets/gaurilla-logo.png.asset.json";

export const fieldClass =
  "h-11 w-full min-w-0 rounded-md border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground/60 outline-hidden transition-colors focus:border-foreground/50";

export const iconButtonClass =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-[18px]";

/** Enter finishes typing in a field. */
export const blurOnEnter = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key === "Enter") e.currentTarget.blur();
};

export function Logo({ className }: { className?: string }) {
  return <img src={gorillaMark.url} alt="" aria-hidden="true" className={cn("size-8 shrink-0 object-contain", className)} />;
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-display uppercase tracking-[0.22em] text-foreground", className)}>
      Gaurilla
    </span>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-xl px-5 pb-28 pt-5">{children}</div>
    </div>
  );
}

export function TopBar({ left, right, className }: { left?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <header className={cn("mb-10 flex h-10 items-center justify-between gap-3", className)}>
      <div className="flex min-w-0 items-center gap-2">{left}</div>
      <div className="flex shrink-0 items-center gap-1">{right}</div>
    </header>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** A page title that is renamed only through the pencil beside it; the text itself is not clickable. */
export function EditableTitle({
  value,
  label,
  maxLength,
  onSave,
}: {
  value: string;
  label: string;
  maxLength: number;
  onSave: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setPending(null), [value]);
  const titleClass = "font-display text-4xl uppercase leading-tight tracking-wide";

  function commit() {
    const v = (inputRef.current?.value ?? "").trim();
    setEditing(false);
    if (v && v !== (pending ?? value)) {
      setPending(v);
      onSave(v);
    }
  }

  if (editing) {
    return (
      <div className="flex max-w-full items-center gap-3">
        <input
          ref={inputRef}
          autoFocus
          defaultValue={pending ?? value}
          aria-label={label}
          maxLength={maxLength}
          enterKeyHint="done"
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.value = pending ?? value;
            if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
          }}
          onBlur={commit}
          className={cn(titleClass, "min-w-0 flex-1 bg-transparent outline-hidden")}
        />
        <button
          type="button"
          aria-label="Save name"
          // Keep the field focused so the tap lands on the tick instead of only blurring the field.
          onMouseDown={(e) => e.preventDefault()}
          onClick={commit}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-foreground transition-colors hover:bg-accent"
        >
          <Check className="size-5" />
        </button>
      </div>
    );
  }
  return (
    <div className="group flex max-w-full items-center gap-3">
      <span className={cn(titleClass, "min-w-0 break-words")}>{pending ?? value}</span>
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Rename ${pending ?? value}`}
        className="inline-flex size-8 shrink-0 items-center justify-center text-muted-foreground/40 transition-colors hover:text-foreground group-hover:text-foreground"
      >
        <Pencil className="size-4" />
      </button>
    </div>
  );
}

/** The dark GAURILLA banner for workout results. */
export function bannerToast(title: string, description?: string) {
  toast(title, description ? { description } : undefined);
}

export function RouteError({ reset }: ErrorComponentProps) {
  return (
    <Shell>
      <div className="pt-24 text-center">
        <p className="font-display text-2xl uppercase tracking-wider">Something broke</p>
        <p className="mt-2 text-sm text-muted-foreground">This page didn't load.</p>
        <button
          onClick={() => reset()}
          className="mt-6 text-sm underline underline-offset-4 hover:text-foreground"
        >
          Try again
        </button>
      </div>
    </Shell>
  );
}

export function RouteNotFound() {
  return (
    <Shell>
      <div className="pt-24 text-center">
        <p className="font-display text-2xl uppercase tracking-wider">Not found</p>
        <p className="mt-2 text-sm text-muted-foreground">This doesn't exist anymore.</p>
        <Link to="/splits" className="mt-6 inline-block text-sm underline underline-offset-4">
          Back to your splits
        </Link>
      </div>
    </Shell>
  );
}
