// Decides which workout of a split falls on a given date. Dates are "YYYY-MM-DD" strings.
// Weeks start on Monday. `days` lists the weekdays trained (0 = Monday … 6 = Sunday); the others are rest days.

export type SplitPlan = { days: number[]; loop: boolean; startDate: string };

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const DAY = 86_400_000;

function toUtc(date: string): number {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday */
function weekdayIndex(ms: number): number {
  return (new Date(ms).getUTCDay() + 6) % 7;
}

export function localDateStr(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** The seven dates (Mon–Sun) of the week containing `date`. */
export function weekDates(date: string): string[] {
  const ms = toUtc(date);
  const monday = ms - weekdayIndex(ms) * DAY;
  return Array.from({ length: 7 }, (_, i) => fromUtc(monday + i * DAY));
}

export function addDays(date: string, n: number): string {
  return fromUtc(toUtc(date) + n * DAY);
}

/**
 * Index of the workout scheduled on `date`, or null on a rest day (or when the split has no workouts).
 * The first workout always lands on the earliest training day of the week.
 * Fixed splits restart every week and never repeat a workout: training days beyond the last workout stay empty.
 * Looping splits carry on from where the previous week ended, counted from the week of the start date.
 */
export function workoutIndexOn(plan: SplitPlan, workoutCount: number, date: string): number | null {
  if (workoutCount <= 0) return null;
  const days = [...new Set(plan.days)].filter((d) => d >= 0 && d <= 6).sort((x, y) => x - y);
  const ms = toUtc(date);
  const dow = weekdayIndex(ms);
  const slot = days.indexOf(dow);
  if (slot < 0) return null;
  if (!plan.loop) return slot < workoutCount ? slot : null;

  const start = toUtc(plan.startDate);
  const startMonday = start - weekdayIndex(start) * DAY;
  const weeks = Math.round((ms - dow * DAY - startMonday) / (7 * DAY));
  const k = weeks * days.length + slot;
  return ((k % workoutCount) + workoutCount) % workoutCount;
}

export function formatDay(date: string): string {
  return new Date(toUtc(date)).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatLongDay(date: string): string {
  return new Date(toUtc(date)).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** How many weeks before the week of `today` the week of `date` lies (0 = same week). Weeks start on Monday. */
export function weeksAgo(date: string, today: string): number {
  const monday = (d: string) => {
    const ms = toUtc(d);
    return ms - weekdayIndex(ms) * DAY;
  };
  return Math.round((monday(today) - monday(date)) / (7 * DAY));
}

export function formatLogDay(date: string): string {
  return new Date(toUtc(date)).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
