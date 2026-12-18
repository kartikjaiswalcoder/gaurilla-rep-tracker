<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Preserve imported screens as TanStack file routes and keep the target framework versions pinned, so migration does not change routing or runtime behavior.
- Route all application notification calls through `src/lib/notifications.tsx` and the shared pointer-driven Notification; Sonner handles only stacking and lifetime. Center the Sonner container at every viewport width independently of the notification's drag transform, preventing mobile offsets without changing gestures.
- Use the generated Cloud clients and managed OAuth integration, retaining owner-scoped database policies; sharing goes only through the `share_split` and `import_split` database functions.
- Claim import and finish actions synchronously with the shared action lock, retaining it after a successful write; disabled button state alone cannot prevent rapid duplicate clicks.
- Destructive confirmations use `ConfirmDialog` with `destructive`, and delete wording lives in `src/lib/delete-workouts.ts`, so the log list and the workout view cannot drift apart.
- An incomplete workout is derived, not stored: a session with no `finished_at` that started before today's device midnight (`isExpired` in `src/lib/workout.ts`); the user's day boundary is device-local, so no server job can close sessions.
- A share code resolves to an immutable snapshot row, never to the live split, and database triggers on splits, workouts and exercises clear the live split's code on any content change; triggers rather than screen code, so no edit path can leave a stale code.
- Same-day ongoing sessions use the live workout and refresh `workout_snapshot` when loaded; Finish saves the displayed version. Completed and expired incomplete sessions read the stored snapshot, so template edits update Continue without changing history. Logged sets remain independent of live exercise foreign keys.
- Empty attempts are discarded on Leave or Finish and filtered out of recent sessions and the Log; only attempts with at least one entered weight or rep can show Continue, Review or Re-attempt.
- Exercise history rules live in `exerciseKey` and `pickLast` in `src/lib/workout.ts`: the per-split `splits.sync_common_exercises` setting defaults on (the old `user_preferences` table is deprecated); synced history groups normalized names across that split's sessions only and picks each set independently, while off keeps exact exercise IDs; nonempty sets count as soon as their session is in the Log (finished at once, incomplete after device midnight), never from a same-day ongoing attempt.
