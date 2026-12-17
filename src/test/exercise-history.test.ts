import { describe, expect, it } from "vitest";
import { exerciseKey, pickLast, type LoggedSet } from "@/lib/workout";

const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString();
const row = (
  exercise_id: string,
  exercise_name: string,
  session_id: string,
  started_at: string,
  set_number: number,
  weight: number | null,
  reps: number | null,
): LoggedSet => ({ exercise_id, exercise_name, session_id, started_at, finished_at: started_at, set_number, weight, reps });

describe("sync common exercises", () => {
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
      row("d", "pushups", "today", at(16), 1, 99, 99),
    ];
    expect(pickLast(rows, at(16, 12), true)[exerciseKey("pushups")]).toEqual([
      { set_number: 1, weight: 25, reps: 8 },
      { set_number: 2, weight: 25, reps: 7 },
      { set_number: 3, weight: 20, reps: 8 },
    ]);
  });
});
