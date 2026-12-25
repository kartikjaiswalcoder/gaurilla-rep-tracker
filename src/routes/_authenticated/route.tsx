import { ReminderPrompts } from "@/components/reminders";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

// Everything under this folder needs a signed-in user. Client-only: the session lives in the browser.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    // Validate the identity before entering the client-only private screens.
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  return (
    <>
      <Outlet />
      <ReminderPrompts />
    </>
  );
}
