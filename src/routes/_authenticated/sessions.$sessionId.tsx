import { useEffect, useRef, useState } from "react";
import { claimAction } from "@/lib/action-lock";
import { createFileRoute, useBlocker, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, Check, CircleCheckBig, Flame, Timer, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { deleteSessions, logsQuery, must, sessionQuery } from "@/lib/data";
import { setLanding } from "@/lib/landing";
import { DELETE_WORKOUT_DESCRIPTION, deleteDialogTitle, deletedMessage } from "@/lib/delete-workouts";
import { MAX_REP_DIGITS, MAX_WEIGHT_LENGTH, cleanDecimal, cleanInt, formatLast, isExpired, tidyNumber, toPositive, type LastSet } from "@/lib/workout";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Eyebrow, RouteError, bannerToast, RouteNotFound, Shell, TopBar, blurOnEnter, fieldClass, iconButtonClass } from "@/components/chrome";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/sessions/$sessionId")({
  head: () => ({ meta: [
    { title: "Workout — GAURILLA" },
    { name: "description", content: "Log sets, weights, and reps for your Gaurilla workout." },
    { property: "og:title", content: "Workout — GAURILLA" },
    { property: "og:description", content: "Log sets, weights, and reps for your Gaurilla workout." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  // Always load fresh numbers: a half-done workout must come back exactly as it was left.
  loader: ({ context, params }) => context.queryClient.fetchQuery(sessionQuery(params.sessionId)),
  component: SessionPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Entry = { weight: string; reps: string };
const EMPTY: Entry = { weight: "", reps: "" };
const keyOf = (exerciseId: string, setNumber: number) => `${exerciseId}:${setNumber}`;
const rowGrid = "grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2";

function SetRow({
  setNumber,
  entry,
  last,
  readOnly,
  onChange,
  onSave,
}: {
  setNumber: number;
  entry: Entry;
  last: LastSet | undefined;
  readOnly: boolean;
  onChange: (next: Entry) => void;
  onSave: () => void;
}) {
  const numClass = cn(fieldClass, "px-1 text-center font-mono text-base");
  // Leaving a box: 02 becomes 2, and a zero empties it.
  const leave = () => {
    const tidy = { weight: tidyNumber(entry.weight), reps: tidyNumber(entry.reps) };
    if (tidy.weight !== entry.weight || tidy.reps !== entry.reps) onChange(tidy);
    onSave();
  };
  // Viewer mode: plain numbers, nothing to tap into.
  if (readOnly) {
    const staticClass = "flex h-11 items-center justify-center font-mono text-base text-foreground";
    return (
      <div className={rowGrid}>
        <span className="font-mono text-xs text-muted-foreground">{setNumber}</span>
        <span className="truncate text-center font-mono text-xs text-muted-foreground">
          {formatLast(last)}
        </span>
        <span className={staticClass}>{entry.weight || "–"}</span>
        <span className={staticClass}>{entry.reps || "–"}</span>
      </div>
    );
  }
  return (
    <div className={rowGrid}>
      <span className="font-mono text-xs text-muted-foreground">{setNumber}</span>
      <span className="truncate text-center font-mono text-xs text-muted-foreground">
        {formatLast(last)}
      </span>
      <input
        value={entry.weight}
        onChange={(e) => onChange({ ...entry, weight: cleanDecimal(e.target.value) })}
        onBlur={leave}
        onKeyDown={blurOnEnter}
        inputMode="decimal"
        enterKeyHint="done"
        maxLength={MAX_WEIGHT_LENGTH}
        aria-label={`Set ${setNumber} weight in kg`}
        className={numClass}
      />
      <input
        value={entry.reps}
        onChange={(e) => onChange({ ...entry, reps: cleanInt(e.target.value, MAX_REP_DIGITS) })}
        onBlur={leave}
        onKeyDown={blurOnEnter}
        inputMode="numeric"
        enterKeyHint="done"
        maxLength={MAX_REP_DIGITS}
        aria-label={`Set ${setNumber} reps`}
        className={numClass}
      />
    </div>
  );
}

/** Time since Start: anchors to 00:00 on fresh start, preserves true elapsed time on reload or review. */
function WorkoutTimer({ startedAt, finishedAt }: { startedAt: string; finishedAt: string | null }) {
  const [initialStart] = useState(() => {
    const started = Date.parse(startedAt);
    const elapsed = Date.now() - started;
    // Eliminates the 3-4s server creation/load delay if opened right after Start
    return !finishedAt && elapsed < 20000 ? Date.now() : started;
  });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (finishedAt) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [finishedAt]);

  const base = finishedAt ? Date.parse(startedAt) : initialStart;
  const secs = Math.max(0, Math.floor(((finishedAt ? Date.parse(finishedAt) : now) - base) / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(secs / 3600);
  const text = `${h > 0 ? `${h}:` : ""}${two(Math.floor((secs % 3600) / 60))}:${two(secs % 60)}`;

  return (
    <span
      role="timer"
      aria-label="Workout time"
      suppressHydrationWarning
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border/60 bg-secondary/50 px-2.5 font-mono text-xs tabular-nums text-foreground"
    >
      <Timer className={`size-3.5 -translate-y-px text-muted-foreground${finishedAt ? "" : " animate-pulse"}`} />
      {text}
    </span>
  );
}

function SessionPage() {
  const { sessionId } = Route.useParams();
  const { data: session } = useSuspenseQuery(sessionQuery(sessionId));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  // Left half-done on an earlier day: it sits in the log as incomplete and can no longer be continued.
  const incomplete = isExpired(session);
  const finished = session.finished_at !== null || incomplete;

  const [entries, setEntries] = useState<Record<string, Entry>>(() => {
    const init: Record<string, Entry> = {};
    for (const l of session.set_logs) {
      init[keyOf(l.exercise_id, l.set_number)] = {
        weight: l.weight === null ? "" : tidyNumber(String(l.weight)),
        reps: l.reps === null ? "" : tidyNumber(String(l.reps)),
      };
    }
    return init;
  });
  const [done, setDone] = useState<string[]>(session.done_exercise_ids);
  // Exercises marked done on this visit: only these play the cooldown.
  const [justDone, setJustDone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const finishLock = useRef(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const deleteLock = useRef(false);

  const entriesRef = useRef(entries);
  const doneRef = useRef(done);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const savedRef = useRef<Record<string, Entry>>({ ...entries });
  const pending = useRef<Promise<unknown>>(Promise.resolve());

  function saveSet(exerciseId: string, setNumber: number) {
    if (finished) return;
    const k = keyOf(exerciseId, setNumber);
    clearTimeout(timers.current[k]);
    const cur = entriesRef.current[k] ?? EMPTY;
    const prev = savedRef.current[k] ?? EMPTY;
    if (cur.weight === prev.weight && cur.reps === prev.reps) return;
    savedRef.current[k] = cur;
    const write = must(
      supabase.from("set_logs").upsert(
        {
          session_id: session.id,
          exercise_id: exerciseId,
          set_number: setNumber,
          weight: toPositive(cur.weight),
          reps: toPositive(cur.reps),
        },
        { onConflict: "session_id,exercise_id,set_number" },
      ),
    ).then(() => queryClient.invalidateQueries());
    pending.current = Promise.allSettled([pending.current, write]);
  }

  /** Saves every number that was typed but not stored yet. */
  function flushAll() {
    for (const k of Object.keys(entriesRef.current)) {
      const i = k.lastIndexOf(":");
      saveSet(k.slice(0, i), Number(k.slice(i + 1)));
    }
  }
  const flushRef = useRef(flushAll);
  flushRef.current = flushAll;

  // Closing the tab, switching apps or leaving the screen stores what was typed. The workout itself stays in progress.
  useEffect(() => {
    const flush = () => flushRef.current();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      flush();
    };
  }, []);

  /** Lets a field that is still focused save, then waits for every save. */
  async function settle() {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    flushAll();
    await pending.current;
  }

  async function saveDone(next: string[]) {
    doneRef.current = next;
    setDone(next);
    await must(supabase.from("sessions").update({ done_exercise_ids: next }).eq("id", session.id));
    void queryClient.invalidateQueries();
  }

  function changeEntry(exerciseId: string, setNumber: number, next: Entry) {
    const k = keyOf(exerciseId, setNumber);
    entriesRef.current = { ...entriesRef.current, [k]: next };
    setEntries(entriesRef.current);
    // Any edit un-marks the exercise.
    if (doneRef.current.includes(exerciseId)) {
      setJustDone((cur) => cur.filter((id) => id !== exerciseId));
      void saveDone(doneRef.current.filter((id) => id !== exerciseId));
    }
    // Also save shortly after typing stops, in case the app is closed before the field is left.
    clearTimeout(timers.current[k]);
    timers.current[k] = setTimeout(() => saveSet(exerciseId, setNumber), 600);
  }

  // PR rule: beat the highest historical weight that reached the exercise's minimum reps.
  type Ex = (typeof session.exercises)[number];
  const prBase = (e: Ex) => {
    return session.prBases[e.id] ?? null;
  };
  const prWeight = (e: Ex, n: number, src: Record<string, Entry>) => {
    const base = prBase(e);
    const cur = src[keyOf(e.id, n)] ?? EMPTY;
    const w = toPositive(cur.weight);
    const r = toPositive(cur.reps);
    if (base === null || w === null || r === null) return null;
    return w > base && r >= (parseInt(e.rep_range ?? "", 10) || 1) ? w : null;
  };
  // Track PR sets in state so the flame only appears/disappears on leaving a box (never while typing).
  const [prKeys, setPrKeys] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const e of session.exercises)
      for (let n = 1; n <= e.sets; n++)
        if (prWeight(e, n, entries) !== null) init[keyOf(e.id, n)] = true;
    return init;
  });
  const isPr = (e: Ex) => Array.from({ length: e.sets }, (_, i) => Boolean(prKeys[keyOf(e.id, i + 1)])).some(Boolean);
  // Weight each set was last announced at, so leaving a box again never repeats the message.
  const announced = useRef<Record<string, number> | null>(null);
  if (announced.current === null) {
    announced.current = {};
    for (const e of session.exercises)
      for (let n = 1; n <= e.sets; n++) {
        const w = prWeight(e, n, entries);
        if (w !== null) announced.current[keyOf(e.id, n)] = w;
      }
  }
  function checkPr(e: Ex, n: number) {
    if (finished || !announced.current) return;
    const k = keyOf(e.id, n);
    const w = prWeight(e, n, entriesRef.current);
    setPrKeys((prev) => {
      const has = w !== null;
      if (Boolean(prev[k]) === has) return prev;
      const next = { ...prev };
      if (has) next[k] = true;
      else delete next[k];
      return next;
    });
    if (w === null) {
      delete announced.current[k];
      return;
    }
    if (announced.current[k] === w) return;
    // Only a weight above every PR already hit in this exercise counts, in the order the user entered them.
    let peak = prBase(e) ?? 0;
    let another = false;
    for (let i = 1; i <= e.sets; i++) {
      if (i === n) continue;
      const o = prWeight(e, i, entriesRef.current);
      if (o !== null) {
        another = true;
        peak = Math.max(peak, o);
      }
    }
    announced.current[k] = w;
    if (w > peak) bannerToast(another ? "ANOTHER PR UNLOCKED!🔥" : "NEW PR UNLOCKED🔥", e.name || "Unnamed");
  }

  const isFilled = (exerciseId: string, sets: number) =>
    Array.from({ length: sets }, (_, i) => entries[keyOf(exerciseId, i + 1)] ?? EMPTY).every(
      (e) => toPositive(e.weight) !== null && toPositive(e.reps) !== null,
    );
  // Done only counts while every set of the exercise is still filled in.
  const isDone = (exerciseId: string, sets: number) => done.includes(exerciseId) && isFilled(exerciseId, sets);
  const total = session.exercises.length;
  const doneCount = session.exercises.filter((e) => isDone(e.id, e.sets)).length;
  const allDone = total > 0 && doneCount === total;

  // Tapping only ever marks an exercise done. It goes back to "Mark as done" only when a set is changed or emptied.
  async function markDone(exerciseId: string) {
    if (doneRef.current.includes(exerciseId)) return;
    setJustDone((cur) => [...cur, exerciseId]);
    await saveDone([...doneRef.current, exerciseId]);
  }

  // The banner shows until the Finish button scrolls into view.
  const finishRef = useRef<HTMLDivElement>(null);
  const [finishVisible, setFinishVisible] = useState(true);
  useEffect(() => {
    const el = finishRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setFinishVisible(entry?.isIntersecting ?? true));
    io.observe(el);
    return () => io.disconnect();
  }, [finished]);

  // Back to this exact workout's card in its split, not necessarily today's scheduled one.
  const toSplit = () => {
    setLanding(session.split_id, session.workout_id);
    return navigate({ to: "/splits/$splitId", params: { splitId: session.split_id }, replace: true });
  };

  const hasEnteredValues = () =>
    Object.values(entriesRef.current).some((e) => toPositive(e.weight) !== null || toPositive(e.reps) !== null);

  // The phone's or browser's Back asks the same question as the arrow at the top.
  useBlocker({
    shouldBlockFn: () => {
      if (finished || finishLock.current || deleteLock.current) return false;
      setLeaveOpen(true);
      return true;
    },
    enableBeforeUnload: false,
  });

  async function leave() {
    if (finished || !claimAction(finishLock)) return;
    setBusy(true);
    let left = false;
    try {
      await settle();
      if (!hasEnteredValues()) await deleteSessions([session.id]);
      left = true;
      await toSplit();
      void queryClient.invalidateQueries();
    } finally {
      if (!left) finishLock.current = false;
      setBusy(false);
    }
  }

  async function finish(complete: boolean) {
    if (finished || !claimAction(finishLock)) return;
    setBusy(true);
    let saved = false;
    try {
      await settle();
      if (!hasEnteredValues()) {
        await deleteSessions([session.id]);
        saved = true;
        await toSplit();
        void queryClient.invalidateQueries();
        return;
      }
      await must(
        supabase.from("sessions").update({
          finished_at: new Date().toISOString(),
          workout_snapshot: { name: session.workout.name, exercises: session.exercises },
        }).eq("id", session.id),
      );
      saved = true;
      await queryClient.invalidateQueries();
      if (complete) bannerToast("Workout complete 🦍", "Every set, every exercise. Go eat.");
      else bannerToast("🦍 Workout ended");
      toSplit();
    } finally {
      if (!saved) finishLock.current = false;
      setBusy(false);
    }
  }

  async function deleteWorkout() {
    if (!claimAction(deleteLock)) return;
    let deleted = false;
    try {
      await deleteSessions([session.id]);
      deleted = true;
      queryClient.setQueryData(logsQuery.queryKey, (old) => old?.filter((l) => l.id !== session.id));
      bannerToast(deletedMessage(1));
      // Opened from Review Workout: back to that workout's card. Opened from the Log: back to the Log.
      if (router.state.location.state.fromWorkoutArea) await toSplit();
      else await navigate({ to: "/logs", replace: true });
      void queryClient.invalidateQueries();
    } finally {
      if (!deleted) deleteLock.current = false;
    }
  }

  async function onFinishClick() {
    if (finished || finishLock.current || busy) return;
    await settle();
    if (finished || finishLock.current) return;
    if (allDone) void finish(true);
    else setFinishOpen(true);
  }

  return (
    <Shell>
      <TopBar
        left={
          <>
            <button
              onClick={() => {
                if (!finished) setLeaveOpen(true);
                else if (canGoBack) router.history.back();
                else toSplit();
              }}
              aria-label="Back"
              className={iconButtonClass}
            >
              <ArrowLeft />
            </button>
            {finished ? (
              <span className="rounded-sm border border-border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                {allDone ? "Complete" : "Incomplete"}
              </span>
            ) : (
              <Eyebrow>In progress</Eyebrow>
            )}
          </>
        }
        right={
          <div className="flex items-center gap-2">
            {!incomplete && <WorkoutTimer startedAt={session.started_at} finishedAt={session.finished_at} />}
            {finished && (
              <button
                onClick={() => setDeleteOpen(true)}
                aria-label="Delete workout"
                className={cn(iconButtonClass, "size-8 text-foreground hover:text-destructive")}
              >
                <Trash2 className="-translate-y-[1.5px]" />
              </button>
            )}
          </div>
        }
      />
      <h1 className="break-words font-display text-4xl uppercase leading-none tracking-wide">
        {session.workout.name}
      </h1>
      <Eyebrow className="mt-4 text-foreground">
        {doneCount}/{total} done
      </Eyebrow>

      <div className="mt-10 space-y-10">
        {session.exercises.map((e, i) => {
          const filled = isFilled(e.id, e.sets);
          const exerciseDone = isDone(e.id, e.sets);
          return (
            <section key={e.id}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="flex min-w-0 items-baseline gap-2 text-base font-medium">
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 truncate">{e.name || "Unnamed"}</span>
                  {exerciseDone && (
                    <CircleCheckBig
                      role="img"
                      aria-label="Done"
                      className="size-5 shrink-0 self-center text-foreground"
                      strokeWidth={2.75}
                    />
                  )}
                 {isPr(e) && <Flame role="img" aria-label="PR" className="size-5 shrink-0 self-center text-foreground" strokeWidth={2.5} />}
                </h2>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {e.sets} × {e.rep_range || "—"}
                </span>
              </div>
              <div className={cn(rowGrid, "mt-4 pb-2")}>
                <span />
                <Eyebrow className="text-center text-[10px]">Last</Eyebrow>
                <Eyebrow className="text-center text-[10px]">Kg</Eyebrow>
                <Eyebrow className="text-center text-[10px]">Reps</Eyebrow>
              </div>
              <div className="space-y-2">
                {Array.from({ length: e.sets }, (_, s) => s + 1).map((n) => (
                  <SetRow
                    key={n}
                    setNumber={n}
                    entry={entries[keyOf(e.id, n)] ?? EMPTY}
                    last={session.last[e.id]?.find((l) => l.set_number === n)}
                    readOnly={finished}
                    onChange={(next) => changeEntry(e.id, n, next)}
                    onSave={() => {
                      saveSet(e.id, n);
                      checkPr(e, n);
                    }}
                  />
                ))}
              </div>
              {!finished && (
                <button
                  onClick={() => void markDone(e.id)}
                  disabled={!filled}
                  aria-pressed={exerciseDone}
                  className={cn(
                    "mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border font-mono text-[11px] uppercase tracking-[0.2em] transition-colors",
                    exerciseDone
                      ? cn("cursor-default border-foreground/60 bg-accent text-foreground", justDone.includes(e.id) && "done-cooldown")
                      : filled
                        ? "border-foreground/60 text-foreground hover:bg-accent"
                        : "border-dashed border-border text-muted-foreground/60",
                  )}
                >
                  {exerciseDone ? (
                    <>
                      <Check className="size-3.5" /> Done
                    </>
                  ) : filled ? (
                    "Mark as done"
                  ) : (
                    "Complete every set to mark as done"
                  )}
                </button>
              )}
            </section>
          );
        })}
      </div>

      {finished ? (
        <div
          aria-disabled="true"
          className="mt-14 flex h-14 w-full items-center justify-center rounded-full border border-border font-display text-base uppercase tracking-[0.2em] text-muted-foreground/60"
        >
          {incomplete ? "Unfinished" : "Finished"}
        </div>
      ) : (
        <div ref={finishRef} className="mt-14">
          <Button
            onClick={() => void onFinishClick()}
            disabled={busy}
            className="h-14 w-full font-display text-base uppercase tracking-[0.2em]"
          >
            Finish
          </Button>
        </div>
      )}

      {!finished && !finishVisible && (
        <button
          onClick={() => finishRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
          className="fixed inset-x-0 bottom-5 z-20 mx-auto flex h-11 w-fit items-center gap-2 rounded-full bg-foreground px-5 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-background shadow-lg"
        >
          Scroll down to finish <ArrowDown className="size-3.5" />
        </button>
      )}

      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title="You're mid-workout"
        description={hasEnteredValues()
          ? "Your numbers stay saved. Come back and hit Continue to pick up right where you left."
          : "Nothing was entered, so this empty workout will be discarded."}
        cancelLabel="Keep going"
        confirmLabel="Leave"
        onConfirm={() => void leave()}
      />
      <ConfirmDialog
        open={finishOpen}
        onOpenChange={setFinishOpen}
        title="Not done yet"
        description={`${doneCount} of ${total} exercises are marked done. Finish anyway? A re-attempt starts with empty boxes.`}
        cancelLabel="Keep going"
        confirmLabel="Finish anyway"
        onConfirm={() => void finish(false)}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={deleteDialogTitle([session.workout.name], 1)}
        description={DELETE_WORKOUT_DESCRIPTION}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void deleteWorkout()}
      />
    </Shell>
  );
}
