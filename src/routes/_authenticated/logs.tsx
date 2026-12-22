import { useRef, useState } from "react";
import { createFileRoute, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckSquare, ChevronRight, Square, Trash2 } from "lucide-react";
import { claimAction } from "@/lib/action-lock";
import { deleteSessions, logsQuery } from "@/lib/data";
import { DELETE_WORKOUT_DESCRIPTION, deleteDialogTitle, deletedMessage } from "@/lib/delete-workouts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { formatLogDay, localDateStr, weeksAgo } from "@/lib/schedule";
import { Eyebrow, RouteError, RouteNotFound, Shell, TopBar, bannerToast, iconButtonClass } from "@/components/chrome";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/logs")({
  head: () => ({ meta: [
    { title: "Log — GAURILLA" },
    { name: "description", content: "Review your completed workouts and training history in Gaurilla." },
    { property: "og:title", content: "Log — GAURILLA" },
    { property: "og:description", content: "Review your completed workouts and training history in Gaurilla." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(logsQuery),
  component: LogsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const weekTitle = (n: number) => (n === 0 ? "This week" : n === 1 ? "Last week" : `-${n} weeks`);

const HOLD_MS = 400;

function LogsPage() {
  const { data: logs } = useSuspenseQuery(logsQuery);
  const queryClient = useQueryClient();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const today = localDateStr();

  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Frozen when the pop-up opens so it doesn't change while closing.
  const [deleteTitle, setDeleteTitle] = useState("");
  const deleteLock = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);

  // Only entries still in the list count as selected.
  const selected = logs.filter((l) => picked.has(l.id));
  const selecting = selected.length > 0;
  const allSelected = selecting && selected.length === logs.length;

  // A short buzz on phones that support it; holding an entry already buzzes on its own.
  const buzz = () => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(40);
    }
  };

  const toggle = (id: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const cancelHold = () => clearTimeout(holdTimer.current);
  function startHold(id: string) {
    cancelHold();
    held.current = false;
    holdTimer.current = setTimeout(() => {
      // The click that follows the hold must not open or toggle the entry again.
      held.current = true;
      buzz();
      toggle(id);
    }, HOLD_MS);
  }

  function openDelete() {
    if (!selecting) return;
    setDeleteTitle(deleteDialogTitle(selected.map((l) => l.workout), logs.length));
    setDeleteOpen(true);
  }

  async function deleteSelected() {
    const ids = selected.map((l) => l.id);
    if (ids.length === 0 || !claimAction(deleteLock)) return;
    try {
      await deleteSessions(ids);
      setPicked(new Set());
      await queryClient.invalidateQueries();
      bannerToast(deletedMessage(ids.length));
    } finally {
      deleteLock.current = false;
    }
  }

  const rows = logs.map((l) => {
    const day = localDateStr(new Date(l.finishedAt));
    return { ...l, day, weeks: Math.max(0, weeksAgo(day, today)) };
  });
  const groups: { weeks: number; items: typeof rows }[] = [];
  for (const r of rows) {
    const g = groups.at(-1);
    if (g && g.weeks === r.weeks) g.items.push(r);
    else groups.push({ weeks: r.weeks, items: [r] });
  }

  return (
    <Shell>
      <TopBar
        left={
          <>
            <button
              onClick={() => (canGoBack ? router.history.back() : void router.navigate({ to: "/splits" }))}
              aria-label="Back"
              className={iconButtonClass}
            >
              <ArrowLeft />
            </button>
            <span className="truncate font-display text-sm uppercase tracking-[0.18em]">Log</span>
          </>
        }
        right={
          <>
            {selecting && (
              <button
                onPointerDown={buzz}
                onClick={() => {
                  buzz();
                  setPicked(allSelected ? new Set() : new Set(logs.map((l) => l.id)));
                }}
                className="inline-flex h-10 items-center rounded-md px-2 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground"
              >
                {allSelected ? "Deselect all" : "Select all"}
              </button>
            )}
            <button
              onClick={openDelete}
              disabled={!selecting}
              aria-label="Delete selected workouts"
              className={cn(
                iconButtonClass,
                selecting
                  ? "text-foreground hover:text-destructive"
                  : "cursor-not-allowed opacity-30 hover:bg-transparent hover:text-muted-foreground",
              )}
            >
              <Trash2 />
            </button>
          </>
        }
      />

      {groups.length === 0 && (
        <p className="text-sm text-muted-foreground">No finished workouts yet. They show up here once you finish one.</p>
      )}

      {groups.map((g, i) => (
        <section key={g.weeks} className={cn(i > 0 && "mt-8 border-t border-border pt-8")}>
          <Eyebrow className="mb-3">{weekTitle(g.weeks)}</Eyebrow>
          <ul className="space-y-2">
            {g.items.map((l) => {
              const isPicked = picked.has(l.id);
              return (
                <li key={l.id}>
                  <Link
                    to="/sessions/$sessionId"
                    params={{ sessionId: l.id }}
                    draggable={false}
                    onPointerDown={(e) => {
                      if (e.button === 0) {
                        if (selecting) buzz();
                        startHold(l.id);
                      }
                    }}
                    onPointerUp={cancelHold}
                    onPointerLeave={cancelHold}
                    onPointerCancel={cancelHold}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={(e) => {
                      if (held.current) {
                        held.current = false;
                        e.preventDefault();
                      } else if (selecting) {
                        e.preventDefault();
                        buzz();
                        toggle(l.id);
                      }
                    }}
                    className={cn(
                      "flex select-none items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 transition-colors [-webkit-touch-callout:none]",
                      isPicked ? "border-foreground/50" : "border-border hover:border-foreground/40",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-display text-base uppercase tracking-wide">{l.workout}</span>
                      <span className="mt-1 block truncate font-mono text-[11px] text-muted-foreground">
                        {l.split} · {formatLogDay(l.day)}
                      </span>
                    </span>
                    {!selecting ? (
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    ) : isPicked ? (
                      <CheckSquare role="img" aria-label="Selected" className="size-4 shrink-0 text-foreground" />
                    ) : (
                      <Square role="img" aria-label="Not selected" className="size-4 shrink-0 text-muted-foreground" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={deleteTitle}
        description={DELETE_WORKOUT_DESCRIPTION}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void deleteSelected()}
      />
    </Shell>
  );
}
