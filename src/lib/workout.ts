// Rules for typing numbers and for the "Last" column while training.

// Longest text and numbers the app accepts.
export const MAX_SPLIT_NAME = 30;
export const MAX_WORKOUT_NAME = 24;
export const MAX_EXERCISE_NAME = 40;
/** Digits in a weight before and after the decimal point, in a rep count, and in a sets count. */
export const MAX_WEIGHT_DIGITS = 3;
export const MAX_WEIGHT_DECIMALS = 1;
export const MAX_REP_DIGITS = 2;
export const MAX_SET_DIGITS = 2;
/** Most sets one exercise can have. */
export const MAX_SETS = 20;
/** Longest weight that can be typed (142.5) and longest rep target (12-15). */
export const MAX_WEIGHT_LENGTH = MAX_WEIGHT_DIGITS + 1 + MAX_WEIGHT_DECIMALS;
export const MAX_REP_RANGE_LENGTH = MAX_REP_DIGITS * 2 + 1;
/** Letters and digits in a share code. */
export const SHARE_CODE_LENGTH = 6;

/**
 * Weight in kg while typing: digits and one decimal point only, never a point first,
 * up to three digits before the point and one after it (142.5).
 */
export function cleanDecimal(s: string): string {
  const t = s.replace(/,/g, ".").replace(/[^0-9.]/g, "").replace(/^\.+/, "");
  const i = t.indexOf(".");
  if (i === -1) return t.slice(0, MAX_WEIGHT_DIGITS);
  return (
    t.slice(0, Math.min(i, MAX_WEIGHT_DIGITS)) +
    "." +
    t.slice(i + 1).replace(/\./g, "").slice(0, MAX_WEIGHT_DECIMALS)
  );
}

/** Sets and reps while typing: digits only, at most `max` of them. */
export const cleanInt = (s: string, max?: number): string => s.replace(/\D/g, "").slice(0, max);

/**
 * Rep target while typing: one number or a low-high range (12 or 12-15). Digits and a single
 * dash only, never a dash first, at most two digits on each side of the dash.
 */
export function cleanRepRange(s: string): string {
  const t = s.replace(/[^0-9-]/g, "").replace(/^-+/, "");
  const i = t.indexOf("-");
  if (i === -1) return t.slice(0, MAX_REP_DIGITS);
  return t.slice(0, Math.min(i, MAX_REP_DIGITS)) + "-" + t.slice(i + 1).replace(/-/g, "").slice(0, MAX_REP_DIGITS);
}

/** Share code while typing: capital letters and digits only. */
export const cleanShareCode = (s: string): string =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, SHARE_CODE_LENGTH);

export function toNumber(s: string): number | null {
  if (!/\d/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** A typed number that counts: zero (0, 00, 0.0) is the same as an empty box. */
export function toPositive(s: string): number | null {
  const n = toNumber(s);
  return n !== null && n > 0 ? n : null;
}

/** What a number box shows once it is left: 02 becomes 2, 22. becomes 22, zero becomes empty. */
export function tidyNumber(s: string): string {
  const n = toPositive(s);
  return n === null ? "" : String(n);
}

/**
 * Rep target once the box is left: a single number or a low-high range.
 * Zeros are dropped (0-12 and 12-0 give 12), a range that does not go up keeps
 * its first number (12-2 gives 12, 9-9 gives 9), and nothing usable gives "" (the default).
 */
export function tidyRepRange(s: string): string {
  const nums = cleanRepRange(s)
    .split("-")
    .map((p) => Number(p))
    .filter((n) => n > 0);
  const [a, b] = nums;
  if (a === undefined) return "";
  return b !== undefined && b > a ? `${a}-${b}` : String(a);
}

export const DEFAULT_SETS = 3;
export const DEFAULT_REP_RANGE = "8-12";

/** Midnight (device time) of the day the given moment falls on. */
export function dayStart(iso: string): string {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/**
 * A workout left unfinished overnight: never finished and started before today (device time).
 * It can no longer be continued; it is kept in the log as incomplete, or dropped when empty.
 */
export function isExpired(
  session: { started_at: string; finished_at: string | null },
  now: Date = new Date(),
): boolean {
  return session.finished_at === null && Date.parse(session.started_at) < Date.parse(dayStart(now.toISOString()));
}

/** True when at least one weight or rep count was entered. */
export const hasLoggedValues = (sets: { weight: number | null; reps: number | null }[]): boolean =>
  sets.some((s) => s.weight !== null || s.reps !== null);

export type LastSet = { set_number: number; weight: number | null; reps: number | null };

/** The "Last" column: 60kg × 12, – × 10 when no weight was logged, 60kg × – when no reps were, — when there is nothing. */
export function formatLast(last: LastSet | undefined): string {
  if (!last) return "—";
  const weight = last.weight === null ? "–" : `${last.weight}kg`;
  return `${weight} × ${last.reps === null ? "–" : last.reps}`;
}

/** Matches spelling-only differences without changing the exercise's displayed name. */
export function exerciseKey(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  // A superset marker (superset, super set, super-set, ss, /ss) at the start or end is not part of the name.
  const unmarked = cleaned.replace(/^(?:super ?set|ss) /, "").replace(/ (?:super ?set|ss)$/, "");
  return (unmarked || cleaned)
    .split(/\s+/)
    .map((word) => {
      if (["flye", "flyes", "flies", "flys"].includes(word)) return "fly";
      if (/(ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2);
      if (word.endsWith("es")) return word.slice(0, -1);
      if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
      return word;
    })
    .join("");
}

export type LoggedSet = LastSet & {
  exercise_id: string;
  exercise_name: string;
  session_id: string;
  started_at: string;
  finished_at: string | null;
};

/** PR history ignores weights whose reps missed this exercise's minimum target. */
export function pickPrBase(
  rows: LoggedSet[],
  exercise: { id: string; name: string; rep_range: string },
  before: string,
  syncCommonExercises: boolean,
  now: Date = new Date(),
): number | null {
  const minimum = parseInt(exercise.rep_range, 10) || Number(DEFAULT_REP_RANGE.split("-")[0]);
  const history = rows.filter((r) =>
    (syncCommonExercises ? exerciseKey(r.exercise_name) === exerciseKey(exercise.name) : r.exercise_id === exercise.id) &&
    Date.parse(r.started_at) < Date.parse(before) &&
    (r.finished_at !== null || isExpired(r, now)) && r.weight !== null && r.weight > 0,
  );
  if (!history.length) return null;
  return history.reduce((peak, r) => r.reps !== null && r.reps >= minimum ? Math.max(peak, r.weight ?? 0) : peak, 0);
}

/**
 * "Last" uses every session already in the Log that started before `before`: finished ones
 * count at once, incomplete ones once they expire at device midnight. Ongoing attempts never count.
 * With syncing on, each set independently comes from the newest matching exercise
 * name, so a missing set keeps its own most recent earlier entry. Empty sets never count.
 */
export function pickLast(
  rows: LoggedSet[],
  before: string,
  syncCommonExercises = false,
  now: Date = new Date(),
): Record<string, LastSet[]> {
  const cutoff = Date.parse(before);
  const usable = rows.filter(
    (r) =>
      Date.parse(r.started_at) < cutoff &&
      (r.finished_at !== null || isExpired(r, now)) &&
      (r.weight !== null || r.reps !== null),
  );
  const last: Record<string, LastSet[]> = {};

  if (syncCommonExercises) {
    const latest: Record<string, { at: number; row: LoggedSet }> = {};
    for (const row of usable) {
      const key = `${exerciseKey(row.exercise_name)}:${row.set_number}`;
      const at = Date.parse(row.started_at);
      const current = latest[key];
      if (!current || at > current.at) latest[key] = { at, row };
    }
    for (const { row } of Object.values(latest)) {
      (last[exerciseKey(row.exercise_name)] ??= []).push({
        set_number: row.set_number,
        weight: row.weight,
        reps: row.reps,
      });
    }
    for (const sets of Object.values(last)) sets.sort((a, b) => a.set_number - b.set_number);
    return last;
  }

  const latest: Record<string, { session: string; at: number }> = {};
  for (const r of usable) {
    const at = Date.parse(r.started_at);
    const cur = latest[r.exercise_id];
    if (!cur || at > cur.at) latest[r.exercise_id] = { session: r.session_id, at };
  }
  for (const r of usable) {
    if (latest[r.exercise_id]?.session !== r.session_id) continue;
    (last[r.exercise_id] ??= []).push({ set_number: r.set_number, weight: r.weight, reps: r.reps });
  }
  return last;
}

export type FrozenExercise = { id: string; name: string; sets: number; rep_range: string; position: number };
export type FrozenWorkout = { name: string; exercises: FrozenExercise[] };

/** Only a same-day ongoing attempt follows edits; history uses its saved version. */
export function followsWorkoutEdits(
  session: { started_at: string; finished_at: string | null },
  now: Date = new Date(),
): boolean {
  return session.finished_at === null && !isExpired(session, now);
}

/**
 * The stored workout version used by completed and expired incomplete logs.
 * Ongoing sessions use the live template and refresh this copy when continued.
 * Returns null when the stored value is missing or unusable.
 */
export function readWorkoutSnapshot(value: unknown): FrozenWorkout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const name = v["name"];
  const list = v["exercises"];
  if (typeof name !== "string" || !Array.isArray(list)) return null;
  const exercises: FrozenExercise[] = [];
  for (const item of list as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const e = item as Record<string, unknown>;
    const id = e["id"];
    const sets = e["sets"];
    const exerciseName = e["name"];
    const repRange = e["rep_range"];
    const position = e["position"];
    if (typeof id !== "string" || typeof sets !== "number") return null;
    exercises.push({
      id,
      name: typeof exerciseName === "string" ? exerciseName : "",
      sets,
      rep_range: typeof repRange === "string" ? repRange : "",
      position: typeof position === "number" ? position : exercises.length,
    });
  }
  return { name, exercises: exercises.sort((a, b) => a.position - b.position) };
}
