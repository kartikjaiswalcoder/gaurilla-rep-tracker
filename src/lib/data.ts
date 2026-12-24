import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { toast } from "@/lib/notifications";
import { supabase } from "@/integrations/supabase/client";
import { dayStart, exerciseKey, followsWorkoutEdits, hasLoggedValues, pickLast, pickPrBase, readWorkoutSnapshot, type FrozenExercise, type LastSet, type LoggedSet } from "@/lib/workout";

const byPos = (a: { position: number }, b: { position: number }) => a.position - b.position;

/** Awaits a database call, shows a message and throws when it fails. */
export async function must<T>(
  call: PromiseLike<{ data: T; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await call;
  if (error) {
    toast.error("That didn't save. Try again.");
    throw new Error(error.message);
  }
  return data;
}

export const splitsQuery = queryOptions({
  queryKey: ["splits"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("splits")
      .select("*, workouts(id, name, position)")
      .order("created_at");
    if (error) throw new Error(error.message);
    return data.map((s) => ({ ...s, workouts: [...s.workouts].sort(byPos) }));
  },
});

export const splitQuery = (id: string) =>
  queryOptions({
    queryKey: ["split", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("splits")
        .select("*, workouts(*, exercises(*))")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw notFound();
      return {
        ...data,
        workouts: [...data.workouts]
          .sort(byPos)
          .map((w) => ({ ...w, exercises: [...w.exercises].sort(byPos) })),
      };
    },
  });

/** Today's nonempty attempts. Empty ones never offer Continue, Review or Re-attempt. */
export const recentSessionsQuery = (splitId: string) =>
  queryOptions({
    queryKey: ["recent-sessions", splitId],
    queryFn: async () => {
      const base = () =>
        supabase.from("sessions").select("id, workout_id, started_at, finished_at, set_logs(weight, reps)").eq("split_id", splitId);
      const midnight = dayStart(new Date().toISOString());
      const [open, today] = await Promise.all([
        base().is("finished_at", null).gte("started_at", midnight).order("started_at", { ascending: false }),
        base().gte("finished_at", midnight),
      ]);
      if (open.error) throw new Error(open.error.message);
      if (today.error) throw new Error(today.error.message);
      const sessions = [...open.data, ...today.data];
      // Leave a just-created session alone while its first screen is opening.
      const emptyIds = sessions
        .filter((s) => !hasLoggedValues(s.set_logs))
        .filter((s) => s.finished_at !== null || Date.parse(s.started_at) < Date.now() - 60_000)
        .map((s) => s.id);
      if (emptyIds.length > 0) await supabase.from("sessions").delete().in("id", emptyIds);
      return sessions.filter((s) => hasLoggedValues(s.set_logs));
    },
  });

export const workoutQuery = (id: string) =>
  queryOptions({
    queryKey: ["workout", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workouts")
        .select("*, exercises(*)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw notFound();
      return { ...data, exercises: [...data.exercises].sort(byPos) };
    },
  });

export const sessionQuery = (id: string) =>
  queryOptions({
    queryKey: ["session", id],
    // A workout must always reopen with the numbers that were saved last.
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("*, workouts(id, name, exercises(*)), splits(sync_common_exercises), set_logs(*)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw notFound();
      // A split-level setting: synced history is shared only between workouts of this split.
      const syncCommonExercises = data.splits.sync_common_exercises;
      // Continue uses the current template; completed and expired logs keep their stored copy.
      const ongoing = followsWorkoutEdits(data);
      const frozen = ongoing ? null : readWorkoutSnapshot(data.workout_snapshot);
      const exercises: FrozenExercise[] = frozen
        ? frozen.exercises
        : [...data.workouts.exercises]
            .sort(byPos)
            .map((e) => ({ id: e.id, name: e.name, sets: e.sets, rep_range: e.rep_range, position: e.position }));

      // Keep the last continued version for an attempt left incomplete overnight.
      if (ongoing) {
        const snapshot = { name: data.workouts.name, exercises };
        if (JSON.stringify(readWorkoutSnapshot(data.workout_snapshot)) !== JSON.stringify(snapshot)) {
          await must(supabase.from("sessions").update({ workout_snapshot: snapshot }).eq("id", id).is("finished_at", null));
        }
      }

      // "Last": sets of sessions already in the Log, optionally shared by exercise name.
      // An ongoing attempt sees everything logged so far; history sees what came before it.
      const lastBefore = ongoing ? new Date().toISOString() : data.started_at;
      const last: Record<string, LastSet[]> = {};
      const prBases: Record<string, number | null> = {};
      const ids = exercises.map((e) => e.id);
      if (ids.length > 0) {
        let rows: LoggedSet[] = [];
        if (syncCommonExercises) {
          const prev = await supabase
            .from("sessions")
            .select("id, started_at, finished_at, workout_snapshot, set_logs(exercise_id, set_number, weight, reps)")
            .eq("split_id", data.split_id)
            .lt("started_at", lastBefore)
            .order("started_at", { ascending: false })
            .limit(300);
          if (prev.error) throw new Error(prev.error.message);
          rows = prev.data.flatMap((session) => {
            const snapshot = readWorkoutSnapshot(session.workout_snapshot);
            const names = new Map(snapshot?.exercises.map((e) => [e.id, e.name]));
            return session.set_logs.flatMap((r) => {
              const exerciseName = names.get(r.exercise_id);
              if (!exerciseName) return [];
              return [{
                exercise_id: r.exercise_id,
                exercise_name: exerciseName,
                session_id: session.id,
                set_number: r.set_number,
                weight: r.weight,
                reps: r.reps,
                started_at: session.started_at,
                finished_at: session.finished_at,
              }];
            });
          });
        } else {
          const prev = await supabase
            .from("set_logs")
            .select("exercise_id, set_number, weight, reps, session_id, sessions!inner(started_at, finished_at)")
            .in("exercise_id", ids)
            .lt("sessions.started_at", lastBefore)
            .order("created_at", { ascending: false })
            .limit(1000);
          if (prev.error) throw new Error(prev.error.message);
          const names = new Map(exercises.map((e) => [e.id, e.name]));
          rows = prev.data.map((r) => ({
            exercise_id: r.exercise_id,
            exercise_name: names.get(r.exercise_id) ?? "",
            session_id: r.session_id,
            set_number: r.set_number,
            weight: r.weight,
            reps: r.reps,
            started_at: r.sessions.started_at,
            finished_at: r.sessions.finished_at,
          }));
        }
        const picked = pickLast(rows, lastBefore, syncCommonExercises);
        for (const exercise of exercises) {
          prBases[exercise.id] = pickPrBase(rows, exercise, lastBefore, syncCommonExercises);
          const sets = picked[syncCommonExercises ? exerciseKey(exercise.name) : exercise.id];
          if (sets) last[exercise.id] = sets;
        }
      }
      return { ...data, workout: { id: data.workouts.id, name: frozen?.name ?? data.workouts.name }, exercises, last, prBases };
    },
  });

/**
 * Every logged workout, newest first: the finished ones, plus the ones left half-done on an
 * earlier day (incomplete). A workout left overnight with nothing entered is deleted instead.
 */
export const logsQuery = queryOptions({
  queryKey: ["logs"],
  queryFn: async () => {
    const midnight = dayStart(new Date().toISOString());
    const [done, stale] = await Promise.all([
      supabase
        .from("sessions")
        .select("id, finished_at, workout_name:workout_snapshot->>name, workouts(name), splits(name), set_logs(weight, reps)")
        .not("finished_at", "is", null)
        .order("finished_at", { ascending: false })
        .limit(300),
      supabase
        .from("sessions")
        .select("id, started_at, workout_name:workout_snapshot->>name, workouts(name), splits(name), set_logs(weight, reps)")
        .is("finished_at", null)
        .lt("started_at", midnight)
        .order("started_at", { ascending: false })
        .limit(300),
    ]);
    if (done.error) throw new Error(done.error.message);
    if (stale.error) throw new Error(stale.error.message);

    const emptyIds = [...done.data, ...stale.data].filter((s) => !hasLoggedValues(s.set_logs)).map((s) => s.id);
    // Best effort: an empty leftover that fails to delete is simply tried again next time.
    if (emptyIds.length > 0) await supabase.from("sessions").delete().in("id", emptyIds);

    return [
      ...done.data.filter((s) => hasLoggedValues(s.set_logs)).map((s) => ({
        id: s.id,
        finishedAt: s.finished_at ?? "",
        workout: s.workout_name ?? s.workouts.name,
        split: s.splits.name,
      })),
      ...stale.data
        .filter((s) => hasLoggedValues(s.set_logs))
        .map((s) => ({ id: s.id, finishedAt: s.started_at, workout: s.workout_name ?? s.workouts.name, split: s.splits.name })),
    ]
      .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
      .slice(0, 300);
  },
});

/** Removes finished workouts for good; their logged sets go with them. */
export const deleteSessions = (ids: string[]) => must(supabase.from("sessions").delete().in("id", ids));

export const accountQuery = queryOptions({
  queryKey: ["account"],
  queryFn: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw new Error(error.message);
    const user = data.user;
    if (!user) throw new Error("Not signed in");
    const meta = user.user_metadata as Record<string, unknown>;
    const email = user.email ?? "";
    const metaName = [meta["full_name"], meta["name"]].find((v): v is string => typeof v === "string" && v.trim() !== "");
    return { email, name: metaName?.trim() ?? email.split("@")[0] ?? "" };
  },
});
