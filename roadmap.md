# Gaurilla migration

- [x] Select and delete logged workouts from the log list and the finished-workout view.

- [x] Cap split import and workout finish at one accepted click per successful action.

- [x] Import original app without UI changes.
- [x] Activate Cloud schema and existing sign-in methods.
- [x] Unify notifications and implement swipe gestures.
- [x] Check automatic diagnostics (no test or browser runs).
- [ ] Existing records and user import — awaiting exports.
- [ ] Published address — awaiting publish approval and address availability.
- [x] Empty attempts are discarded immediately; half-done nonempty attempts enter the Log after midnight as Incomplete / Unfinished and then update Last.
- [x] Ongoing workouts pick up template edits on Continue; completed and incomplete logs keep their saved version.
- [x] Sync common exercises by normalized name across workouts, with per-set Last fallbacks and a default-on account setting.
- [x] Re-booted in this project: backend, schema, Google and email sign-in, logo.
- [x] Ongoing workout is the default; one workout at a time; Leave, Finish and delete-from-Review return to that workout's card.
