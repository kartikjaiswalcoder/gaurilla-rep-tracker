import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { toast } from "@/lib/notifications";
import { supabase } from "@/integrations/supabase/client";
import { dayStart, pickLast, type LastSet } from "@/lib/workout";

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

/** Sessions of a split that are still open, plus the ones finished today. */
export const recentSessionsQuery = (splitId: string) =>
  queryOptions({
    queryKey: ["recent-sessions", splitId],
    queryFn: async () => {
      const base = () =>
        supabase.from("sessions").select("id, workout_id, started_at, finished_at").eq("split_id", splitId);
      const [open, today] = await Promise.all([
        base().is("finished_at", null).order("started_at", { ascending: false }),
        base().gte("finished_at", dayStart(new Date().toISOString())),
      ]);
      if (open.error) throw new Error(open.error.message);
      if (today.error) throw new Error(today.error.message);
      return [...open.data, ...today.data];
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
        .select("*, workouts(id, name, exercises(*)), set_logs(*)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw notFound();
      const exercises = [...data.workouts.exercises].sort(byPos);

      // "Last": the newest finished session from an earlier day (see pickLast).
      let last: Record<string, LastSet[]> = {};
      const ids = exercises.map((e) => e.id);
      if (ids.length > 0) {
        const prev = await supabase
          .from("set_logs")
          .select("exercise_id, set_number, weight, reps, session_id, sessions!inner(started_at, finished_at)")
          .in("exercise_id", ids)
          .not("sessions.finished_at", "is", null)
          .lt("sessions.started_at", dayStart(data.started_at))
          .order("created_at", { ascending: false })
          .limit(1000);
        if (prev.error) throw new Error(prev.error.message);
        last = pickLast(
          prev.data.map((r) => ({
            exercise_id: r.exercise_id,
            session_id: r.session_id,
            set_number: r.set_number,
            weight: r.weight,
            reps: r.reps,
            started_at: r.sessions.started_at,
            finished_at: r.sessions.finished_at,
          })),
          data.started_at,
        );
      }
      return { ...data, workout: { id: data.workouts.id, name: data.workouts.name }, exercises, last };
    },
  });

/** Every finished workout, newest first. */
export const logsQuery = queryOptions({
  queryKey: ["logs"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("sessions")
      .select("id, finished_at, workouts(name), splits(name)")
      .not("finished_at", "is", null)
      .order("finished_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return data.map((s) => ({
      id: s.id,
      finishedAt: s.finished_at ?? "",
      workout: s.workouts.name,
      split: s.splits.name,
    }));
  },
});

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
