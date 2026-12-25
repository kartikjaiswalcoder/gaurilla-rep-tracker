import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const ROW = 32;

function useFinePointer(): boolean {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(pointer: fine)");
    setFine(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setFine(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return fine;
}

export function TimePickerPill({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const fine = useFinePointer();
  const [open, setOpen] = useState(false);
  const [col, setCol] = useState<0 | 1>(0);
  const [keyActive, setKeyActive] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const;
  const [h = "17", m = "00"] = value.split(":");
  const valueRef = useRef(value);
  valueRef.current = value;
  const scrollTimers = useRef<[number | undefined, number | undefined]>([undefined, undefined]);
  const ignoreScrollUntil = useRef<[number, number]>([0, 0]);

  useEffect(() => () => {
    scrollTimers.current.forEach((t) => {
      if (t !== undefined) window.clearTimeout(t);
    });
  }, []);

  function center(i: 0 | 1, idx: number, smooth: boolean) {
    const el = listRefs[i].current;
    if (!el) return;
    ignoreScrollUntil.current[i] = Date.now() + (smooth ? 350 : 60);
    el.scrollTo({ top: idx * ROW, behavior: smooth ? "smooth" : "auto" });
  }

  useEffect(() => {
    if (!open || !fine) return;
    setKeyActive(false);
    setCol(0);
    center(0, Number(h), false);
    center(1, Number(m), false);
    panelRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fine]);

  function pick(i: 0 | 1, v: string) {
    onChange(i === 0 ? `${v}:${m}` : `${h}:${v}`);
    center(i, Number(v), true);
  }

  function onScroll(i: 0 | 1, top: number) {
    if (Date.now() < ignoreScrollUntil.current[i]) return;
    const prev = scrollTimers.current[i];
    if (prev !== undefined) window.clearTimeout(prev);
    scrollTimers.current[i] = window.setTimeout(() => {
      const list = i === 0 ? HOURS : MINUTES;
      const idx = Math.max(0, Math.min(list.length - 1, Math.round(top / ROW)));
      const next = list[idx];
      if (!next) return;
      const [curH = "17", curM = "00"] = valueRef.current.split(":");
      if (next !== (i === 0 ? curH : curM)) {
        onChange(i === 0 ? `${next}:${curM}` : `${curH}:${next}`);
      }
    }, 60);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape" || e.key === "Enter") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      setKeyActive(true);
      if (keyActive) setCol(e.key === "ArrowLeft" ? 0 : 1);
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    if (!keyActive) {
      setKeyActive(true);
      return;
    }
    const list = col === 0 ? HOURS : MINUTES;
    const cur = Number(col === 0 ? h : m);
    const nextIdx = (cur + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
    const nextVal = list[nextIdx];
    if (nextVal) pick(col, nextVal);
  }

  const pillClass =
    "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-secondary px-4 py-1.5 font-mono text-sm text-foreground transition-colors hover:border-foreground/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

  if (!fine) {
    return (
      <label className={cn(pillClass, "relative cursor-pointer")}>
        <span className="tabular-nums">{value}</span>
        <Clock className="size-3.5 text-muted-foreground" />
        <input
          type="time"
          aria-label="Reminder time"
          value={value}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value.slice(0, 5));
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Reminder time"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(pillClass, "cursor-pointer")}
      >
        <span className="tabular-nums">{value}</span>
        <Clock className="size-3.5 text-muted-foreground" />
      </button>

      {open && (
        <div
          ref={panelRef}
          tabIndex={-1}
          onKeyDown={onKey}
          className="absolute left-0 top-full z-50 mt-2 flex gap-1 rounded-xl border border-border bg-popover p-2 shadow-lg outline-hidden"
        >
          {([0, 1] as const).map((i) => {
            const list = i === 0 ? HOURS : MINUTES;
            const sel = i === 0 ? h : m;
            const focused = keyActive && col === i;
            return (
              <div key={i} className={cn("relative rounded-lg transition-colors", focused && "bg-accent/50")}>
                <div className="pointer-events-none absolute inset-x-1 top-1/2 h-8 -translate-y-1/2 rounded-md bg-muted" />
                <div
                  ref={listRefs[i]}
                  onScroll={(e) => onScroll(i, e.currentTarget.scrollTop)}
                  className="relative h-40 w-12 overflow-y-auto snap-y snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  style={{ paddingBlock: `${(160 - ROW) / 2}px` }}
                >
                  {list.map((v) => (
                    <button
                      key={v}
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        setCol(i);
                        pick(i, v);
                      }}
                      className={cn(
                        "block h-8 w-full snap-center text-center font-mono text-sm tabular-nums transition-colors",
                        v === sel ? "font-semibold text-foreground" : "text-muted-foreground/60 hover:text-foreground/80",
                      )}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
