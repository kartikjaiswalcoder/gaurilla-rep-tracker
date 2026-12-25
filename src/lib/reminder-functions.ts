import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const sendTestReminderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { endpoint: string }) => data)
  .handler(async ({ context, data }) => {
    const { sendPush } = await import("@/lib/push-server.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = context.supabase as any;

    const { data: row } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", context.userId)
      .eq("endpoint", data.endpoint)
      .maybeSingle();

    if (!row) return { ok: false as const, reason: "missing" as const };

    const result = await sendPush(row, {
      title: "GAURILLA",
      body: "Test reminder — notifications are working on this device.",
      url: "/settings",
      tag: "gaurilla-test",
    });

    if (result === "gone") {
      await db.from("push_subscriptions").delete().eq("id", row.id);
    }
    return { ok: result === "sent", reason: result };
  });
