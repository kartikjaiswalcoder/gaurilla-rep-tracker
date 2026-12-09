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

export type LastSet = { set_number: number; weight: number | null; reps: number | null };

/** The "Last" column: 60kg × 12, – × 10 when no weight was logged, 60kg × – when no reps were, — when there is nothing. */
export function formatLast(last: LastSet | undefined): string {
  if (!last) return "—";
  const weight = last.weight === null ? "–" : `${last.weight}kg`;
  return `${weight} × ${last.reps === null ? "–" : last.reps}`;
}

export type LoggedSet = LastSet & {
  exercise_id: string;
  session_id: string;
  started_at: string;
  finished_at: string | null;
};

/**
 * "Last" for each exercise: the sets of the newest FINISHED session from a day
 * before the current session's day. Unfinished sessions and anything from the
 * same day (earlier attempts included) never count.
 */
export function pickLast(rows: LoggedSet[], currentStartedAt: string): Record<string, LastSet[]> {
  const cutoff = Date.parse(dayStart(currentStartedAt));
  const usable = rows.filter(
    (r) =>
      r.finished_at !== null &&
      Date.parse(r.started_at) < cutoff &&
      (r.weight !== null || r.reps !== null),
  );
  const latest: Record<string, { session: string; at: number }> = {};
  for (const r of usable) {
    const at = Date.parse(r.started_at);
    const cur = latest[r.exercise_id];
    if (!cur || at > cur.at) latest[r.exercise_id] = { session: r.session_id, at };
  }
  const last: Record<string, LastSet[]> = {};
  for (const r of usable) {
    if (latest[r.exercise_id]?.session !== r.session_id) continue;
    (last[r.exercise_id] ??= []).push({ set_number: r.set_number, weight: r.weight, reps: r.reps });
  }
  return last;
}
