import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must, recentSessionsQuery, splitQuery } from "@/lib/data";
import { clearLanding, peekLanding, setLanding } from "@/lib/landing";
import { formatLongDay, localDateStr, workoutIndexOn } from "@/lib/schedule";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Eyebrow, RouteError, RouteNotFound, Shell, TopBar, iconButtonClass } from "@/components/chrome";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/splits/$splitId/")({
  head: () => ({ meta: [
    { title: "Today — GAURILLA" },
    { name: "description", content: "See today’s workout in your Gaurilla training split." },
    { property: "og:title", content: "Today — GAURILLA" },
    { property: "og:description", content: "See today’s workout in your Gaurilla training split." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(splitQuery(params.splitId)),
      context.queryClient.ensureQueryData(recentSessionsQuery(params.splitId)),
    ]);
  },
  component: SplitToday,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const ctaClass = "mt-8 h-14 w-full font-display text-base uppercase tracking-[0.2em]";

function SplitToday() {
  const { splitId } = Route.useParams();
  const { data: split } = useSuspenseQuery(splitQuery(splitId));
  const { data: sessions } = useSuspenseQuery(recentSessionsQuery(splitId));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // undefined: nothing chosen yet. null: "Back to today". A workout id: browsing, or a one-time landing.
  const [pickedId, setPickedId] = useState<string | null | undefined>(() => peekLanding(splitId));
  useEffect(clearLanding, []);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [redoOpen, setRedoOpen] = useState(false);

  const today = localDateStr();
  const idx = workoutIndexOn(
    { days: split.training_days, loop: split.loop, startDate: split.start_date },
    split.workouts.length,
    today,
  );
  const scheduled = idx === null ? undefined : split.workouts[idx];
  // A workout genuinely in progress today takes over the default until it is finished.
  const ongoing = sessions.find((s) => s.finished_at === null);
  const ongoingWorkout = ongoing ? split.workouts.find((w) => w.id === ongoing.workout_id) : undefined;
  const ongoingName = ongoingWorkout?.name ?? "Workout";
  const workout =
    pickedId === undefined
      ? (ongoingWorkout ?? scheduled)
      : (split.workouts.find((w) => w.id === pickedId) ?? scheduled);
  const isScheduled = workout !== undefined && workout.id === scheduled?.id;
  const openSession = workout
    ? sessions.find((s) => s.workout_id === workout.id && s.finished_at === null)
    : undefined;
  // Today's newest finished attempt of this workout, if there is one.
  const finishedSession = workout
    ? sessions
        .filter((s) => s.workout_id === workout.id && s.finished_at !== null)
        .sort((a, b) => (b.finished_at ?? "").localeCompare(a.finished_at ?? ""))[0]
    : undefined;

  const open = (sessionId: string, review = false) => {
    // Back from a review returns to this workout's card once, not necessarily today's.
    if (review && workout) setLanding(split.id, workout.id);
    void navigate({
      to: "/sessions/$sessionId",
      params: { sessionId },
      ...(review ? { state: { fromWorkoutArea: true } } : {}),
    });
  };

  async function startFresh() {
    if (!workout) return;
    // One workout at a time: never create a second session while another is in progress.
    if (ongoing) {
      setBlockedOpen(true);
      return;
    }
    setBusy(true);
    try {
      const session = await must(
        supabase.from("sessions").insert({ split_id: split.id, workout_id: workout.id }).select("id").single(),
      );
      if (!session) return;
      // Go straight in; the other screens refresh in the background.
      open(session.id);
      void queryClient.invalidateQueries();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <TopBar
        left={
          <>
            <Link to="/splits" aria-label="Back to splits" className={iconButtonClass}>
              <ArrowLeft />
            </Link>
            <span className="truncate font-display text-sm uppercase tracking-[0.18em]">{split.name}</span>
          </>
        }
        right={
          <Link to="/splits/$splitId/edit" params={{ splitId }} aria-label="Edit split" className={iconButtonClass}>
            <Pencil />
          </Link>
        }
      />

      <div className="flex min-h-6 items-center gap-3">
        <Eyebrow>{formatLongDay(today)}</Eyebrow>
        {isScheduled && (
          <span className="shrink-0 rounded-sm bg-foreground px-2 py-1 font-mono text-[10px] font-semibold uppercase leading-none tracking-[0.2em] text-background">
            Today
          </span>
        )}
      </div>

      {workout && !isScheduled && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="shrink-0 rounded-sm bg-foreground px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-background">
              Off schedule
            </span>
            <span className="min-w-0 truncate text-xs text-muted-foreground">
              {scheduled ? `Today is ${scheduled.name}` : "Today is a rest day"}
            </span>
          </div>
          <button
            onClick={() => setPickedId(null)}
            className="shrink-0 text-xs text-foreground underline underline-offset-4"
          >
            Back to today
          </button>
        </div>
      )}

      {split.workouts.length === 0 ? (
        <div className="mt-4">
          <h1 className="font-display text-5xl uppercase leading-none tracking-wide">Empty</h1>
          <p className="mt-4 text-sm text-muted-foreground">This split has no workouts yet.</p>
          <Button asChild className="mt-8 h-12 w-full">
            <Link to="/splits/$splitId/edit" params={{ splitId }}>Build it</Link>
          </Button>
        </div>
      ) : !workout ? (
        <div className="mt-4">
          <h1 className="font-display text-6xl uppercase leading-none tracking-wide">Rest</h1>
          <p className="mt-4 text-sm text-muted-foreground">Nothing scheduled today. Recover.</p>
        </div>
      ) : (
        <div className="mt-4">
          <h1
            className={cn(
              "break-words font-display text-5xl uppercase leading-none tracking-wide",
              isScheduled && "glow-text",
            )}
          >
            {workout.name}
          </h1>
          <ul className="mt-8 divide-y divide-border border-y border-border">
            {workout.exercises.map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-4 py-3">
                <span className="min-w-0 truncate text-sm">{e.name || "Unnamed"}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {e.sets} × {e.rep_range || "—"}
                </span>
              </li>
            ))}
            {workout.exercises.length === 0 && (
              <li className="py-3 text-sm text-muted-foreground">
                No exercises yet.{" "}
                <Link
                  to="/workouts/$workoutId"
                  params={{ workoutId: workout.id }}
                  className="text-foreground underline underline-offset-4"
                >
                  Add some
                </Link>
              </li>
            )}
          </ul>
          {openSession ? (
            <Button onClick={() => open(openSession.id)} className={ctaClass}>
              Continue Workout
            </Button>
          ) : finishedSession ? (
            <>
              <Button onClick={() => open(finishedSession.id, true)} className={ctaClass}>
                Review Workout
              </Button>
              <button
                onClick={() => (ongoing ? setBlockedOpen(true) : setRedoOpen(true))}
                disabled={busy || workout.exercises.length === 0}
                className="mx-auto mt-4 block text-xs text-foreground underline underline-offset-4 transition-[filter] hover:drop-shadow-[0_0_12px_rgba(255,255,255,0.45)]"
              >
                Re-attempt workout
              </button>
            </>
          ) : (
            <Button
              onClick={() => void startFresh()}
              disabled={busy || workout.exercises.length === 0}
              className={ctaClass}
            >
              Start
            </Button>
          )}
        </div>
      )}

      {(split.workouts.length > 1 || (!scheduled && split.workouts.length > 0)) && (
        <section className="mt-14">
          <Eyebrow className="mb-3">All workouts</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {split.workouts.map((w) => (
              <button
                key={w.id}
                onClick={() => setPickedId(workout?.id === w.id && w.id !== scheduled?.id ? null : w.id)}
                aria-pressed={workout?.id === w.id}
                className={cn(
                  "h-9 rounded-md border px-3 text-xs uppercase tracking-wider transition-colors",
                  workout?.id === w.id
                    ? "border-foreground/60 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                  w.id === scheduled?.id && "glow-card text-foreground",
                )}
              >
                {w.name}
              </button>
            ))}
          </div>
        </section>
      )}
      <ConfirmDialog
        open={redoOpen}
        onOpenChange={setRedoOpen}
        title="Start a fresh session?"
        description="Current logs remain in history."
        confirmLabel="Re-attempt"
        onConfirm={() => void startFresh()}
      />
      <ConfirmDialog
        open={blockedOpen}
        onOpenChange={setBlockedOpen}
        title="Workout in progress"
        description={`${ongoingName} is already started. Click finish to start another.`}
        confirmLabel={`Continue ${ongoingName}`}
        onConfirm={() => {
          if (ongoing) open(ongoing.id);
        }}
      />
    </Shell>
  );
}
