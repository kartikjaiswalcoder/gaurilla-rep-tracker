import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Plus, Settings, Share2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must, splitQuery } from "@/lib/data";
import { WEEKDAYS, addDays, localDateStr, weekDates, workoutIndexOn } from "@/lib/schedule";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DayPicker } from "@/components/day-picker";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SortableList } from "@/components/sortable-list";
import { EditableTitle, Eyebrow, RouteError, RouteNotFound, Shell, TopBar, bannerToast, fieldClass, iconButtonClass } from "@/components/chrome";
import { cn } from "@/lib/utils";
import { MAX_SPLIT_NAME, MAX_WORKOUT_NAME } from "@/lib/workout";

export const Route = createFileRoute("/_authenticated/splits/$splitId/edit")({
  head: () => ({ meta: [
    { title: "Edit split — GAURILLA" },
    { name: "description", content: "Edit your Gaurilla training split, workout order, and training days." },
    { property: "og:title", content: "Edit split — GAURILLA" },
    { property: "og:description", content: "Edit your Gaurilla training split, workout order, and training days." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(splitQuery(params.splitId)),
  component: EditSplit,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function EditSplit() {
  const { splitId } = Route.useParams();
  const { data: split } = useSuspenseQuery(splitQuery(splitId));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [newName, setNewName] = useState("");
  const [deleting, setDeleting] = useState<{ id: string | null; name: string } | null>(null);

  const refresh = () => queryClient.invalidateQueries();
  const today = localDateStr();
  const [weekOffset, setWeekOffset] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [daysOpen, setDaysOpen] = useState(false);
  const [restartOpen, setRestartOpen] = useState(false);
  const [draftDays, setDraftDays] = useState<number[]>([]);
  const week = weekDates(addDays(today, weekOffset * 7));
  const plan = { days: split.training_days, loop: split.loop, startDate: split.start_date };
  const count = split.workouts.length;
  const sortedDays = [...split.training_days].sort((x, y) => x - y);
  const dayNames = sortedDays.map((d) => WEEKDAYS[d] ?? "").join(" ");
  const weekLabel =
    weekOffset === 0 ? "This week" : weekOffset === 1 ? "Next week" : weekOffset === -1 ? "Last week" : `${weekOffset > 0 ? "+" : ""}${weekOffset} weeks`;

  async function updateSplit(patch: { name?: string; training_days?: number[]; loop?: boolean; sync_common_exercises?: boolean; start_date?: string }) {
    await must(supabase.from("splits").update(patch).eq("id", split.id));
    await refresh();
  }

  // First tap makes the code, every tap after that copies it.
  async function shareSplit() {
    if (!split.share_code) {
      await must(supabase.rpc("share_split", { _split_id: split.id }));
      await refresh();
      return;
    }
    try {
      await navigator.clipboard.writeText(split.share_code);
      bannerToast("Code copied");
    } catch {
      bannerToast("Couldn't copy", "Press and hold the code to copy it.");
    }
  }

  async function addWorkout() {
    const name = newName.trim();
    if (!name) return;
    setNewName("");
    const position = split.workouts.reduce((m, w) => Math.max(m, w.position + 1), 0);
    await must(supabase.from("workouts").insert({ split_id: split.id, name, position }));
    await refresh();
  }

  async function removeWorkout(id: string) {
    await must(supabase.from("workouts").delete().eq("id", id));
    await refresh();
  }

  async function removeSplit() {
    await must(supabase.from("splits").delete().eq("id", split.id));
    queryClient.removeQueries({ queryKey: ["split", split.id] });
    await queryClient.invalidateQueries({ queryKey: ["splits"] });
    void navigate({ to: "/splits", replace: true });
  }

  return (
    <Shell>
      <TopBar
        className="mb-5"
        left={
          <>
            <Link to="/splits/$splitId" params={{ splitId }} aria-label="Back" className={iconButtonClass}>
              <ArrowLeft />
            </Link>
            <Eyebrow>Edit split</Eyebrow>
          </>
        }
        right={
          <button onClick={() => setSettingsOpen(true)} aria-label="Split settings" className={iconButtonClass}>
            <Settings />
          </button>
        }
      />

      <EditableTitle value={split.name} label="Split name" maxLength={MAX_SPLIT_NAME} onSave={(name) => void updateSplit({ name })} />

      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <Eyebrow>{weekLabel}</Eyebrow>
          <div className="flex items-center">
            <button onClick={() => setWeekOffset(weekOffset - 1)} aria-label="Previous week" className={cn(iconButtonClass, "size-8")}>
              <ChevronLeft />
            </button>
            <button onClick={() => setWeekOffset(weekOffset + 1)} aria-label="Next week" className={cn(iconButtonClass, "size-8")}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <ul className="grid grid-cols-7 gap-1">
          {week.map((d, i) => {
            const idx = workoutIndexOn(plan, count, d);
            const w = idx === null ? undefined : split.workouts[idx];
            const training = split.training_days.includes(i);
            const isToday = d === today;
            const label = w ? w.name : training ? "Empty" : "Rest";
            return (
              <li
                key={d}
                title={label}
                className={cn(
                  "flex min-w-0 flex-col items-center rounded-md border px-0.5 py-2",
                  isToday ? "glow-card bg-accent" : "border-border bg-card",
                )}
              >
                <span className={cn("font-mono text-[10px] uppercase tracking-wider", isToday ? "text-foreground" : "text-muted-foreground")}>
                  {WEEKDAYS[i]}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">{Number(d.slice(8))}</span>
                <span
                  className={cn(
                    "mt-1.5 w-full truncate text-center text-[10px] uppercase tracking-wide",
                    w ? "font-medium text-foreground" : "text-muted-foreground/60",
                  )}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ul>

        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogContent aria-describedby={undefined} className="max-w-sm gap-0">
            <DialogHeader>
              <DialogTitle className="font-display uppercase tracking-wider">Split settings</DialogTitle>
            </DialogHeader>
            <div className="mt-4 divide-y divide-border">
              <button
                onClick={() => {
                  setDraftDays(sortedDays);
                  setDaysOpen(true);
                }}
                className="group flex w-full items-center justify-between gap-4 py-4 text-left"
              >
                <span className="text-sm">Training days</span>
                <span className="flex min-w-0 items-center gap-2 font-mono text-xs text-muted-foreground transition-colors group-hover:text-foreground">
                  <span className="truncate">{dayNames || "None"}</span>
                  <ChevronRight className="size-4 shrink-0" />
                </span>
              </button>
              <div className="flex items-center justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="text-sm">Loop</p>
                  <p className="mt-1 text-xs text-muted-foreground">Carry on where last week ended.</p>
                  {split.loop && (
                    <button
                      onClick={() => setRestartOpen(true)}
                      className="mt-2 text-xs text-foreground underline underline-offset-4"
                    >
                      Restart loop this week
                    </button>
                  )}
                </div>
                {/* Turning the loop off and on again keeps its start week, so the rotation never shifts. */}
                <Switch
                  checked={split.loop}
                  onCheckedChange={(v) => void updateSplit({ loop: v })}
                  aria-label="Loop"
                />
              </div>
              <div className="flex items-center justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="text-sm">Sync common exercises</p>
                  <p className="mt-1 text-xs text-muted-foreground">Share Last numbers across workouts for same-named exercises.</p>
                </div>
                <Switch
                  checked={split.sync_common_exercises}
                  onCheckedChange={(v) => void updateSplit({ sync_common_exercises: v })}
                  aria-label="Sync common exercises"
                />
              </div>
              <button
                onClick={() => void shareSplit()}
                aria-label={split.share_code ? `Copy share code ${split.share_code}` : "Share split"}
                className="group flex w-full items-center justify-between gap-4 py-4 text-left"
              >
                <span className="text-sm">Share split</span>
                {split.share_code ? (
                  <span className="flex items-center gap-2 font-mono text-sm tracking-[0.2em] text-foreground select-all">
                    {split.share_code}
                    <Copy className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                  </span>
                ) : (
                  <Share2 className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                )}
              </button>
              <button
                onClick={() => setDeleting({ id: null, name: split.name })}
                className="flex w-full items-center justify-between gap-4 pt-4 text-left text-sm text-destructive transition-opacity hover:opacity-80"
              >
                Delete Split
                <Trash2 className="size-4 shrink-0" />
              </button>
            </div>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={restartOpen}
          onOpenChange={setRestartOpen}
          title="Restart rotation this week?"
          description="This will set this week as Week 1 of your rotation. Your past workout history will not be affected."
          confirmLabel="Restart"
          onConfirm={() => void updateSplit({ start_date: today }).then(() => setWeekOffset(0))}
        />

        <Dialog open={daysOpen} onOpenChange={setDaysOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="font-display uppercase tracking-wider">Training days</DialogTitle>
              <DialogDescription>Tap the days you go to the gym. The rest are rest days.</DialogDescription>
            </DialogHeader>
            <DayPicker value={draftDays} onChange={setDraftDays} />
            <Button
              disabled={draftDays.length === 0}
              onClick={() => {
                setDaysOpen(false);
                void updateSplit({ training_days: draftDays });
              }}
              className="h-11 w-full"
            >
              Save
            </Button>
          </DialogContent>
        </Dialog>
      </section>

      <section className="mt-6">
        <Eyebrow className="mb-3">Workouts</Eyebrow>
        <SortableList
          items={split.workouts}
          className="space-y-2"
          onReorder={async (next) => {
            await Promise.all(
              next.map((w, i) => must(supabase.from("workouts").update({ position: i }).eq("id", w.id))),
            );
            await refresh();
          }}
          render={(w, handle) => {
            return (
              <div className="flex items-center gap-1 rounded-lg border border-border bg-card py-2 pl-1 pr-1">
                {handle}
                <Link
                  to="/workouts/$workoutId"
                  params={{ workoutId: w.id }}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3 py-1 pl-1"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium uppercase tracking-wide">{w.name}</span>
                    <span className="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground">
                      {w.exercises.length} {w.exercises.length === 1 ? "exercise" : "exercises"}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
                <button
                  onClick={() => setDeleting({ id: w.id, name: w.name })}
                  aria-label={`Delete ${w.name}`}
                  className={iconButtonClass}
                >
                  <Trash2 />
                </button>
              </div>
            );
          }}
        />
        {count === 0 && <p className="mb-3 text-sm text-muted-foreground">No workouts yet. Add your first day.</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void addWorkout();
          }}
          className="mt-2 flex gap-2"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add a workout"
            aria-label="New workout name"
            maxLength={MAX_WORKOUT_NAME}
            className={fieldClass}
          />
          <button type="submit" aria-label="Add workout" className={cn(iconButtonClass, "size-11 border border-border")}>
            <Plus />
          </button>
        </form>
      </section>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title={deleting?.id ? "Delete workout?" : "Delete split?"}
        description={
          deleting?.id
            ? `"${deleting.name}" and everything you logged in it will be gone for good.`
            : `"${deleting?.name ?? ""}", all its workouts and everything you logged will be gone for good.`
        }
        confirmLabel="Delete"
        onConfirm={() => {
          const target = deleting;
          setDeleting(null);
          if (!target) return;
          if (target.id) void removeWorkout(target.id);
          else void removeSplit();
        }}
      />
    </Shell>
  );
}
