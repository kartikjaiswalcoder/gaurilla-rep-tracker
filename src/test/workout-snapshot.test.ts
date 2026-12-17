import { describe, expect, it } from "vitest";
import { followsWorkoutEdits, readWorkoutSnapshot } from "@/lib/workout";

describe("logged workout snapshots", () => {
  it("shows the sets it was started with, in order", () => {
    const frozen = readWorkoutSnapshot({
      name: "Push",
      exercises: [
        { id: "b", name: "Dips", sets: 2, rep_range: "8-12", position: 1 },
        { id: "a", name: "Bench", sets: 3, rep_range: "6-8", position: 0 },
      ],
    });
    expect(frozen?.name).toBe("Push");
    expect(frozen?.exercises.map((e) => [e.id, e.sets])).toEqual([
      ["a", 3],
      ["b", 2],
    ]);
  });

  it("falls back to the current workout when nothing was stored", () => {
    expect(readWorkoutSnapshot(null)).toBeNull();
    expect(readWorkoutSnapshot({ name: "Push" })).toBeNull();
  });
});

describe("only ongoing workouts follow template edits", () => {
  const now = new Date(2026, 11, 15, 12);
  const today = new Date(2026, 11, 15, 9).toISOString();

  it("applies edits to a same-day Continue attempt", () => {
    expect(followsWorkoutEdits({ started_at: today, finished_at: null }, now)).toBe(true);
  });

  it("does not apply edits to completed logs", () => {
    expect(followsWorkoutEdits({ started_at: today, finished_at: today }, now)).toBe(false);
  });

  it("does not apply edits to expired incomplete logs", () => {
    expect(followsWorkoutEdits({ started_at: new Date(2026, 11, 14, 9).toISOString(), finished_at: null }, now)).toBe(false);
  });
});
