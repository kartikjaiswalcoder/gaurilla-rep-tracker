import { describe, expect, it } from "vitest";
import { deleteDialogTitle, deletedMessage } from "@/lib/delete-workouts";

describe("workout delete wording", () => {
  it("names the workout when exactly one is selected", () => {
    expect(deleteDialogTitle(["Push"], 5)).toBe('Do you want to delete this "Push" workout?');
  });
  it("says all workouts when every entry is selected", () => {
    expect(deleteDialogTitle(["Push", "Pull", "Legs"], 3)).toBe("Do you want to delete all workouts?");
  });
  it("counts the workouts when several but not all are selected", () => {
    expect(deleteDialogTitle(["Push", "Pull", "Legs"], 7)).toBe("Do you want to delete 3 workouts?");
  });
  it("announces the deletion", () => {
    expect(deletedMessage(1)).toBe("Workout deleted");
    expect(deletedMessage(4)).toBe("4 workouts deleted");
  });
});
