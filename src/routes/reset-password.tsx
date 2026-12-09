import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "@/lib/notifications";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Wordmark, fieldClass } from "@/components/chrome";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "New password — GAURILLA" },
      { name: "description", content: "Set a new password for your GAURILLA account." },
      { property: "og:title", content: "New password — GAURILLA" },
      { property: "og:description", content: "Set a new password for your GAURILLA account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("That link has expired. Ask for a new one from the sign-in page.");
      return;
    }
    toast.success("Password updated");
    void navigate({ to: "/splits", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-2">
        <Wordmark className="text-2xl" />
        <p className="pb-6 pt-2 text-sm text-muted-foreground">Choose a new password.</p>
        <label className="sr-only" htmlFor="new-password">New password</label>
        <input
          id="new-password"
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          placeholder="New password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={fieldClass}
        />
        <Button type="submit" disabled={busy} className="h-11 w-full">
          Save password
        </Button>
      </form>
    </main>
  );
}
