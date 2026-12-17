import { describe, expect, it } from "vitest";
import { hasLoggedValues, isExpired } from "@/lib/workout";

describe("half-done workouts", () => {
  const now = new Date(2026, 11, 13, 12, 0, 0);
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

  it("stay continuable on the day they were started", () => {
    expect(isExpired({ started_at: at(13, 1), finished_at: null }, now)).toBe(false);
  });

  it("become incomplete once the day ends", () => {
    expect(isExpired({ started_at: at(12, 23), finished_at: null }, now)).toBe(true);
  });

  it("are never incomplete once finished", () => {
    expect(isExpired({ started_at: at(12, 20), finished_at: at(12, 21) }, now)).toBe(false);
  });

  it("go to the log only when something was entered", () => {
    expect(hasLoggedValues([])).toBe(false);
    expect(hasLoggedValues([{ weight: null, reps: null }])).toBe(false);
    expect(hasLoggedValues([{ weight: null, reps: 8 }])).toBe(true);
  });
});
