import { describe, expect, it } from "vitest";
import { exerciseKey, pickLast, pickPrBase, type LoggedSet } from "@/lib/workout";

const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString();
const row = (
  exercise_id: string,
  exercise_name: string,
  session_id: string,
  started_at: string,
  set_number: number,
  weight: number | null,
  reps: number | null,
  finished = true,
): LoggedSet => ({ exercise_id, exercise_name, session_id, started_at, finished_at: finished ? started_at : null, set_number, weight, reps });

describe("sync common exercises", () => {
  it("keeps Last at 45 × 7 but permits a PR at 45 × 9 for an 8-12 target", () => {
    const rows = [row("a", "Pushdown", "old", at(10), 1, 40, 8), row("a", "Pushdown", "last", at(11), 1, 45, 7)];
    const base = pickPrBase(rows, { id: "a", name: "Pushdown", rep_range: "8-12" }, at(12), false);
    expect(base).toBe(40);
    expect(45 > (base ?? Infinity) && 9 >= 8).toBe(true);
    expect(pickLast(rows, at(12), false)["a"]?.[0]?.weight).toBe(45);
  });

  it("keeps the highest qualifying history, not just the latest set", () => {
    const rows = [row("a", "Pushdown", "old", at(10), 1, 50, 8), row("b", "Pushdowns", "last", at(11), 1, 45, 9)];
    expect(pickPrBase(rows, { id: "b", name: "Pushdown", rep_range: "8-12" }, at(12), true)).toBe(50);
    expect(pickPrBase(rows, { id: "b", name: "Pushdown", rep_range: "8-12" }, at(12), false)).toBe(45);
  });

  it("requires earlier logged weight and excludes ongoing and future sessions", () => {
    const exercise = { id: "a", name: "Pushdown", rep_range: "8-12" };
    expect(pickPrBase([], exercise, at(12), false)).toBeNull();
    expect(pickPrBase([row("a", "Pushdown", "open", at(12), 1, 60, 9, false)], exercise, at(12, 12), false, new Date(at(12, 12)))).toBeNull();
    expect(pickPrBase([row("a", "Pushdown", "future", at(13), 1, 60, 9)], exercise, at(12), false)).toBeNull();
  });
  it("matches case, spacing, punctuation and common plural spellings", () => {
    const pushup = exerciseKey("PUSH-up");
    for (const name of ["Pushup", "pushups", "push ups", "Push-Up", "PUSH-UPS"]) {
      expect(exerciseKey(name)).toBe(pushup);
    }
    expect(exerciseKey("Lateral Raises")).toBe(exerciseKey("lateral raise"));
    for (const name of ["fly", "flye", "flys", "flyes", "flies"]) {
      expect(exerciseKey(name)).toBe(exerciseKey("Fly"));
    }
  });

  it("ignores a superset marker at the start or end of a name, but not sup", () => {
    const curl = exerciseKey("Plate Wrist Curls");
    for (const name of [
      "SUPERSET Plate Wrist Curls",
      "sUperset plate wrist curl",
      "Super Set Plate Wrist Curls",
      "super-set Plate Wrist Curls",
      "super/set Plate Wrist Curls",
      "ss Plate Wrist Curls",
      "ss/ Plate Wrist Curls",
      "Plate Wrist Curls /ss",
      "Plate Wrist Curls superset",
    ]) {
      expect(exerciseKey(name)).toBe(curl);
    }
    expect(exerciseKey("Sup Plate Wrist Curls")).not.toBe(curl);
    expect(exerciseKey("Rear-Delt Flys")).not.toBe(exerciseKey("DB Rear-Delt Flys"));
  });

  it("uses the newest earlier-day values per set and falls back for a missing third set", () => {
    const rows = [
      row("a", "Push-ups", "old", at(10), 1, 20, 10),
      row("a", "Push-ups", "old", at(10), 2, 20, 9),
      row("a", "Push-ups", "old", at(10), 3, 20, 8),
      row("b", "push up", "new", at(14), 1, 25, 8),
      row("b", "push up", "new", at(14), 2, 25, 7),
      row("b", "push up", "new", at(14), 3, null, null),
      row("c", "PUSHUPS", "empty", at(15), 1, null, null),
      row("d", "pushups", "ongoing", at(16), 1, 99, 99, false),
    ];
    expect(pickLast(rows, at(16, 12), true, new Date(at(16, 12)))[exerciseKey("pushups")]).toEqual([
      { set_number: 1, weight: 25, reps: 8 },
      { set_number: 2, weight: 25, reps: 7 },
      { set_number: 3, weight: 20, reps: 8 },
    ]);
  });

  it("counts a workout the moment it is in the Log: finished at once, incomplete after midnight", () => {
    const now = new Date(at(16, 12));
    const key = exerciseKey("curl");
    const finishedToday = [row("a", "Curl", "old", at(10), 1, 10, 10), row("b", "Curls", "done", at(16), 1, 12, 8)];
    expect(pickLast(finishedToday, now.toISOString(), true, now)[key]).toEqual([{ set_number: 1, weight: 12, reps: 8 }]);
    expect(pickLast(finishedToday, now.toISOString(), false, now)["b"]).toEqual([{ set_number: 1, weight: 12, reps: 8 }]);

    const unfinished = (day: number) => [row("a", "Curl", "old", at(10), 1, 10, 10), row("b", "Curls", "left", at(day), 1, 12, 8, false)];
    expect(pickLast(unfinished(16), now.toISOString(), true, now)[key]).toEqual([{ set_number: 1, weight: 10, reps: 10 }]);
    expect(pickLast(unfinished(15), now.toISOString(), true, now)[key]).toEqual([{ set_number: 1, weight: 12, reps: 8 }]);
  });
});
