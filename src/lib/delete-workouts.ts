export const DELETE_WORKOUT_DESCRIPTION = "This will permanently remove the logged sets and cannot be undone.";

/** Title of the delete pop-up: one workout by name, all of them, or a count. */
export function deleteDialogTitle(selectedNames: string[], total: number): string {
  const [only] = selectedNames;
  if (selectedNames.length === 1 && only !== undefined) return `Do you want to delete this "${only}" workout?`;
  if (selectedNames.length === total) return "Do you want to delete all workouts?";
  return `Do you want to delete ${selectedNames.length} workouts?`;
}

export const deletedMessage = (count: number) => (count === 1 ? "Workout deleted" : `${count} workouts deleted`);
