import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { History, Plus, Settings } from "lucide-react";
import { recentSessionsQuery, splitQuery, splitsQuery } from "@/lib/data";
import { localDateStr, workoutIndexOn } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { Eyebrow, Logo, RouteError, RouteNotFound, Shell, TopBar, Wordmark, iconButtonClass } from "@/components/chrome";

export const Route = createFileRoute("/_authenticated/splits/")({
  head: () => ({ meta: [
    { title: "Your splits — GAURILLA" },
    { name: "description", content: "Choose and manage your personal Gaurilla training splits." },
    { property: "og:title", content: "Your splits — GAURILLA" },
    { property: "og:description", content: "Choose and manage your personal Gaurilla training splits." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(splitsQuery),
  component: Home,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Home() {
  const { data: splits } = useSuspenseQuery(splitsQuery);
  const today = localDateStr();
  const queryClient = useQueryClient();

  // Load every split in the background so opening one is instant.
  useEffect(() => {
    for (const s of splits) {
      void queryClient.prefetchQuery(splitQuery(s.id));
      void queryClient.prefetchQuery(recentSessionsQuery(s.id));
    }
  }, [splits, queryClient]);

  return (
    <Shell>
      <TopBar
        left={
          <>
            <Logo />
            <Wordmark className="text-lg" />
          </>
        }
        right={
          <>
            <Link
              to="/logs"
              aria-label="Workout log"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <History className="size-4" />
              <span className="font-display text-xs uppercase tracking-wider">LOG</span>
            </Link>
            <Link to="/settings" aria-label="Settings" className={iconButtonClass}>
              <Settings />
            </Link>
          </>
        }
      />
      <Eyebrow className="mb-4">Splits</Eyebrow>
      <div className="grid grid-cols-2 gap-3">
        {splits.map((s) => {
          const idx = workoutIndexOn(
            { days: s.training_days, loop: s.loop, startDate: s.start_date },
            s.workouts.length,
            today,
          );
          const active = idx !== null && s.workouts[idx] !== undefined;
          const todayName =
            s.workouts.length === 0 ? "Empty" : idx === null ? "Rest" : (s.workouts[idx]?.name ?? "Rest");
          return (
            <Link
              key={s.id}
              to="/splits/$splitId"
              params={{ splitId: s.id }}
              className={cn(
                "group flex aspect-square flex-col justify-between rounded-lg border border-border bg-card p-4 transition-colors hover:border-foreground/40",
                active && "glow-card",
              )}
            >
              <Eyebrow className="text-[10px]">
                {s.training_days.length}d{s.loop ? " · loop" : ""}
              </Eyebrow>
              <div className="min-w-0">
                <p className="line-clamp-3 break-words font-display text-xl uppercase leading-tight tracking-wide">
                  {s.name}
                </p>
                <p className="mt-2 truncate text-xs text-muted-foreground">
                  Today · <span className={cn(active && "glow-text font-medium")}>{todayName}</span>
                </p>
              </div>
            </Link>
          );
        })}
        <Link
          to="/splits/new"
          aria-label="Add a split"
          className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground transition-colors hover:border-foreground/50 hover:text-foreground"
        >
          <Plus className="size-7" strokeWidth={1.5} />
        </Link>
      </div>
      {splits.length === 0 && (
        <p className="mt-6 text-sm text-muted-foreground">Nothing here yet. Add your first split.</p>
      )}
    </Shell>
  );
}
