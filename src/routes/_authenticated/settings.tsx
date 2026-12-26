import { ReminderSettingsCard } from "@/components/reminders";
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { accountQuery } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Eyebrow, RouteError, RouteNotFound, Shell, TopBar, iconButtonClass } from "@/components/chrome";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [
    { title: "Settings — GAURILLA" },
    { name: "description", content: "Manage your Gaurilla account and sign-in settings." },
    { property: "og:title", content: "Settings — GAURILLA" },
    { property: "og:description", content: "Manage your Gaurilla account and sign-in settings." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(accountQuery),
  component: SettingsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function SettingsPage() {
  const { data: account } = useSuspenseQuery(accountQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function signOut() {
    setBusy(true);
    await queryClient.cancelQueries();
    await supabase.auth.signOut({ scope: "local" });
    await navigate({ to: "/auth", replace: true });
    queryClient.clear();
  }

  return (
    <Shell>
      <TopBar
        left={
          <>
            <Link to="/splits" aria-label="Back to splits" className={iconButtonClass}>
              <ArrowLeft />
            </Link>
            <span className="truncate font-display text-sm uppercase tracking-[0.18em]">Settings</span>
          </>
        }
      />

      <Eyebrow className="mb-4">Account</Eyebrow>
      <div className="flex items-center gap-4 rounded-lg border border-border bg-card p-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent font-display text-lg uppercase text-foreground">
          {account.name.charAt(0) || "?"}
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-medium text-foreground">{account.name}</p>
          <p className="truncate text-sm text-muted-foreground">{account.email}</p>
        </div>
      </div>
      <Button variant="outline" disabled={busy} onClick={() => setConfirmOpen(true)} className="mt-8 h-11 w-full">
        Sign out
      </Button>
      <ReminderSettingsCard />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Sign out"
        description="Are you sure you want to sign out?"
        confirmLabel="Sign out"
        onConfirm={() => void signOut()}
      />
    </Shell>
  );
}
