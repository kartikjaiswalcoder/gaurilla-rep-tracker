import { describe, expect, it } from "vitest";
import { claimAction } from "@/lib/action-lock";

describe("duplicate-click protection", () => {
  it("accepts one split import and one notification from 20 clicks", () => {
    const lock = { current: false };
    let splits = 0;
    let notifications = 0;
    for (let click = 0; click < 20; click++) {
      if (!claimAction(lock)) continue;
      splits++;
      notifications++;
    }
    expect(splits).toBe(1);
    expect(notifications).toBe(1);
  });

  it("accepts one workout finish and one notification from 20 clicks", () => {
    const lock = { current: false };
    let finishes = 0;
    let notifications = 0;
    for (let click = 0; click < 20; click++) {
      if (!claimAction(lock)) continue;
      finishes++;
      notifications++;
    }
    expect(finishes).toBe(1);
    expect(notifications).toBe(1);
  });
});