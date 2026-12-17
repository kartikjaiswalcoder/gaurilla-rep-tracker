/**
 * One-time focus for a split's workout area after Leave, Finish or deleting a reviewed workout.
 * Kept in memory only, so a reload or fresh visit falls back to the normal default.
 */
let landing: { splitId: string; workoutId: string } | null = null;

export const setLanding = (splitId: string, workoutId: string) => {
  landing = { splitId, workoutId };
};
export const peekLanding = (splitId: string) => (landing?.splitId === splitId ? landing.workoutId : undefined);
export const clearLanding = () => {
  landing = null;
};

declare module "@tanstack/history" {
  interface HistoryState {
    /** Set when a finished workout is opened from Review Workout in the workout area. */
    fromWorkoutArea?: boolean;
  }
}
