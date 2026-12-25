import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const sendTestReminderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { sendPush } = await import("@/lib/push-server.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = context.supabase as any;

    const { data: rows } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", context.userId);

    if (!rows?.length) return { ok: false as const, sent: 0, total: 0 };

    let sent = 0;
    for (const row of rows) {
      const result = await sendPush(row, {
        title: "GAURILLA",
        body: "Test reminder — notifications are working. 🦍",
        url: "/settings",
        tag: "gaurilla-test",
      });
      if (result === "sent") sent++;
      else if (result === "gone") {
        await db.from("push_subscriptions").delete().eq("id", row.id);
      }
    }
    return { ok: sent > 0, sent, total: rows.length };
  });
