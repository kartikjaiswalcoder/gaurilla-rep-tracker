import { createFileRoute, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { logsQuery } from "@/lib/data";
import { formatLogDay, localDateStr, weeksAgo } from "@/lib/schedule";
import { Eyebrow, RouteError, RouteNotFound, Shell, TopBar, iconButtonClass } from "@/components/chrome";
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

function LogsPage() {
  const { data: logs } = useSuspenseQuery(logsQuery);
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const today = localDateStr();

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
      />

      {groups.length === 0 && (
        <p className="text-sm text-muted-foreground">No finished workouts yet. They show up here once you finish one.</p>
      )}

      {groups.map((g, i) => (
        <section key={g.weeks} className={cn(i > 0 && "mt-8 border-t border-border pt-8")}>
          <Eyebrow className="mb-3">{weekTitle(g.weeks)}</Eyebrow>
          <ul className="space-y-2">
            {g.items.map((l) => (
              <li key={l.id}>
                <Link
                  to="/sessions/$sessionId"
                  params={{ sessionId: l.id }}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-foreground/40"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-display text-base uppercase tracking-wide">{l.workout}</span>
                    <span className="mt-1 block truncate font-mono text-[11px] text-muted-foreground">
                      {l.split} · {formatLogDay(l.day)}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Shell>
  );
}
