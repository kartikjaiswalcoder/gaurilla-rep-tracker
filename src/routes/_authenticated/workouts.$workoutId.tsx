import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must, workoutQuery } from "@/lib/data";
import { SortableList } from "@/components/sortable-list";
import { EditableTitle, Eyebrow, RouteError, RouteNotFound, Shell, TopBar, blurOnEnter, fieldClass, iconButtonClass } from "@/components/chrome";
import { DEFAULT_REP_RANGE, DEFAULT_SETS, MAX_EXERCISE_NAME, MAX_REP_RANGE_LENGTH, MAX_SETS, MAX_SET_DIGITS, MAX_WORKOUT_NAME, cleanInt, cleanRepRange, tidyRepRange, toPositive } from "@/lib/workout";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/workouts/$workoutId")({
  head: () => ({ meta: [
    { title: "Edit workout — GAURILLA" },
    { name: "description", content: "Edit the exercises, sets, and rep ranges in your Gaurilla workout." },
    { property: "og:title", content: "Edit workout — GAURILLA" },
    { property: "og:description", content: "Edit the exercises, sets, and rep ranges in your Gaurilla workout." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(workoutQuery(params.workoutId)),
  component: EditWorkout,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function EditWorkout() {
  const { workoutId } = Route.useParams();
  const { data: workout } = useSuspenseQuery(workoutQuery(workoutId));
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries();
  // Exercises added on this visit: their sets and reps show as gray suggestions until typed over.
  const [fresh, setFresh] = useState<string[]>([]);

  async function updateExercise(id: string, patch: { name?: string; sets?: number; rep_range?: string }) {
    await must(supabase.from("exercises").update(patch).eq("id", id));
    await refresh();
  }

  type Patch = { name: string } | { sets: number } | { rep_range: string };
  // What each field last stored, and the saves still waiting for a pause in typing.
  const stored = useRef<Record<string, string | number>>({});
  const queued = useRef<Record<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>>({});

  /** Saves one field now, unless it already holds this value. */
  function save(id: string, patch: Patch, current: string | number) {
    const [field, value] = Object.entries(patch)[0] as [string, string | number];
    const k = `${id}:${field}`;
    clearTimeout(queued.current[k]?.timer);
    delete queued.current[k];
    if (value === (stored.current[k] ?? current)) return;
    stored.current[k] = value;
    void updateExercise(id, patch);
  }

  /** Saves a field shortly after typing stops, so nothing depends on tapping outside it. */
  function saveSoon(id: string, patch: Patch, current: string | number) {
    const k = `${id}:${Object.keys(patch)[0]}`;
    clearTimeout(queued.current[k]?.timer);
    const run = () => save(id, patch, current);
    queued.current[k] = { timer: setTimeout(run, 500), run };
  }

  // Leaving the page (Back included) saves whatever is still waiting.
  useEffect(() => {
    const flush = () => Object.values(queued.current).forEach((q) => q.run());
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const setsOf = (raw: string) => {
    const typed = toPositive(cleanInt(raw));
    return typed === null ? DEFAULT_SETS : Math.min(MAX_SETS, typed);
  };

  async function addExercise() {
    const position = workout.exercises.reduce((m, e) => Math.max(m, e.position + 1), 0);
    const added = await must(
      supabase
        .from("exercises")
        .insert({ workout_id: workout.id, position, sets: DEFAULT_SETS, rep_range: DEFAULT_REP_RANGE })
        .select("id")
        .single(),
    );
    if (added) setFresh((cur) => [...cur, added.id]);
    await refresh();
  }

  async function removeExercise(id: string) {
    await must(supabase.from("exercises").delete().eq("id", id));
    await refresh();
  }

  return (
    <Shell>
      <TopBar
        left={
          <>
            <Link
              to="/splits/$splitId/edit"
              params={{ splitId: workout.split_id }}
              aria-label="Back"
              className={iconButtonClass}
            >
              <ArrowLeft />
            </Link>
            <Eyebrow>Edit workout</Eyebrow>
          </>
        }
      />

      <EditableTitle
        value={workout.name}
        label="Workout name"
        maxLength={MAX_WORKOUT_NAME}
        onSave={(name) => void must(supabase.from("workouts").update({ name }).eq("id", workout.id)).then(refresh)}
      />

      <div className="mt-10 grid grid-cols-[1.75rem_minmax(0,1fr)_3.25rem_4.75rem_2.5rem] items-center gap-1.5 pb-2">
        <span />
        <Eyebrow className="text-[10px]">Exercise</Eyebrow>
        <Eyebrow className="text-center text-[10px]">Sets</Eyebrow>
        <Eyebrow className="text-center text-[10px]">Reps</Eyebrow>
        <span />
      </div>

      <SortableList
        items={workout.exercises}
        className="space-y-1.5"
        onReorder={async (next) => {
          await Promise.all(
            next.map((e, i) => must(supabase.from("exercises").update({ position: i }).eq("id", e.id))),
          );
          await refresh();
        }}
        render={(e, handle) => (
          <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_3.25rem_4.75rem_2.5rem] items-center gap-1.5 bg-background">
            {handle}
            <input
              defaultValue={e.name}
              placeholder="Exercise"
              aria-label="Exercise name"
              maxLength={MAX_EXERCISE_NAME}
              autoFocus={e.name === ""}
              enterKeyHint="done"
              onKeyDown={blurOnEnter}
              onChange={(ev) => saveSoon(e.id, { name: ev.target.value.trim() }, e.name)}
              onBlur={(ev) => save(e.id, { name: ev.target.value.trim() }, e.name)}
              className={fieldClass}
            />
            <input
              defaultValue={fresh.includes(e.id) ? "" : e.sets}
              inputMode="numeric"
              maxLength={MAX_SET_DIGITS}
              placeholder={String(DEFAULT_SETS)}
              aria-label="Sets"
              enterKeyHint="done"
              onKeyDown={blurOnEnter}
              onChange={(ev) => {
                ev.target.value = cleanInt(ev.target.value, MAX_SET_DIGITS);
                saveSoon(e.id, { sets: setsOf(ev.target.value) }, e.sets);
              }}
              onBlur={(ev) => {
                // Empty or zero: the box goes back to the gray default, which is what's saved.
                const typed = toPositive(cleanInt(ev.target.value));
                const n = setsOf(ev.target.value);
                ev.target.value = typed === null ? "" : String(n);
                save(e.id, { sets: n }, e.sets);
              }}
              className={cn(fieldClass, "px-1 text-center font-mono")}
            />
            <input
              defaultValue={fresh.includes(e.id) ? "" : e.rep_range}
              placeholder={DEFAULT_REP_RANGE}
              aria-label="Rep range"
              inputMode="numeric"
              maxLength={MAX_REP_RANGE_LENGTH}
              enterKeyHint="done"
              onKeyDown={blurOnEnter}
              onChange={(ev) => {
                ev.target.value = cleanRepRange(ev.target.value);
                saveSoon(e.id, { rep_range: tidyRepRange(ev.target.value) || DEFAULT_REP_RANGE }, e.rep_range);
              }}
              onBlur={(ev) => {
                const typed = tidyRepRange(ev.target.value);
                const v = typed || DEFAULT_REP_RANGE;
                ev.target.value = typed;
                save(e.id, { rep_range: v }, e.rep_range);
              }}
              className={cn(fieldClass, "px-1 text-center font-mono")}
            />
            <button onClick={() => void removeExercise(e.id)} aria-label="Remove exercise" className={iconButtonClass}>
              <X />
            </button>
          </div>
        )}
      />

      {workout.exercises.length === 0 && (
        <p className="py-2 pl-[2.125rem] text-sm text-muted-foreground">No exercises yet.</p>
      )}

      <button
        onClick={() => void addExercise()}
        className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-dashed border-border text-sm text-muted-foreground transition-colors hover:border-foreground/50 hover:text-foreground"
      >
        <Plus className="size-4" /> Add exercise
      </button>
    </Shell>
  );
}
