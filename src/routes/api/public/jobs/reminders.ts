import { createFileRoute } from "@tanstack/react-router";
import {
  FOLLOW_UP_MINUTES,
  OPEN_SESSION_DELAY_MS,
  isValidTimeZone,
  localClock,
  parseReminderTime,
} from "@/lib/reminder-schedule";
import { workoutIndexOn } from "@/lib/schedule";

type SettingsRow = {
  user_id: string;
  reminder_time: string | null;
  reminder_timezone: string;
};

type SubRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  reminder_sent_on: string | null;
  reminder_missed_sent_on: string | null;
  reminder_open_sent_on: string | null;
};

type SessionRow = {
  id: string;
  user_id: string;
  started_at: string;
  finished_at: string | null;
  set_logs: Array<{ weight: number | null; reps: number | null }> | null;
  workouts: { name: string } | null;
};

type SplitRow = {
  user_id: string;
  training_days: number[];
  loop: boolean;
  start_date: string;
  workouts: Array<{ id: string }> | null;
};

function hasLoggedSet(s: SessionRow): boolean {
  return (s.set_logs ?? []).some((l) => l.weight !== null || l.reps !== null);
}

export const Route = createFileRoute("/api/public/jobs/reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["REMINDER_CRON_SECRET"];
        const auth = request.headers.get("authorization");
        if (!expected || auth !== `Bearer ${expected}`) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sendPush } = await import("@/lib/push-server.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = supabaseAdmin as any;

        const { data: settings, error } = await db
          .from("app_settings")
          .select("user_id, reminder_time, reminder_timezone")
          .not("reminder_time", "is", null);

        if (error || !settings?.length) {
          return Response.json({ sent: 0, checked: 0 });
        }

        const now = new Date();
        const nowMs = now.getTime();
        const sinceCutoff = new Date(nowMs - 48 * 60 * 60 * 1000).toISOString();
        const userIds = (settings as SettingsRow[]).map((s) => s.user_id);

        const [{ data: subs }, { data: sessions }, { data: splits }] = await Promise.all([
          db
            .from("push_subscriptions")
            .select("id, user_id, endpoint, p256dh, auth, reminder_sent_on, reminder_missed_sent_on, reminder_open_sent_on")
            .in("user_id", userIds),
          supabaseAdmin
            .from("sessions")
            .select("id, user_id, started_at, finished_at, workouts(name), set_logs(weight, reps)")
            .in("user_id", userIds)
            .gte("started_at", sinceCutoff),
          supabaseAdmin
            .from("splits")
            .select("user_id, training_days, loop, start_date, workouts(id)")
            .in("user_id", userIds),
        ]);
        
        const subsByUser = new Map<string, SubRow[]>();
        for (const s of (subs ?? []) as SubRow[]) {
          const list = subsByUser.get(s.user_id) ?? [];
          list.push(s);
          subsByUser.set(s.user_id, list);
        }

        const sessionsByUser = new Map<string, SessionRow[]>();
        for (const s of (sessions ?? []) as SessionRow[]) {
          const list = sessionsByUser.get(s.user_id) ?? [];
          list.push(s);
          sessionsByUser.set(s.user_id, list);
        }

        const splitsByUser = new Map<string, SplitRow[]>();
        for (const sp of (splits ?? []) as SplitRow[]) {
          const list = splitsByUser.get(sp.user_id) ?? [];
          list.push(sp);
          splitsByUser.set(sp.user_id, list);
        }

        let sent = 0;

        for (const row of settings as SettingsRow[]) {
          const devices = subsByUser.get(row.user_id) ?? [];
          if (devices.length === 0) continue;

          const tz = isValidTimeZone(row.reminder_timezone) ? row.reminder_timezone : "UTC";
          const target = parseReminderTime(row.reminder_time);
          if (target === null) continue;

          const { dateKey, minutes } = localClock(now, tz);
          const todaySessions = (sessionsByUser.get(row.user_id) ?? []).filter(
            (s) => localClock(new Date(s.started_at), tz).dateKey === dateKey,
          );

          // 1) Finished today -> send nothing all day.
          if (todaySessions.some((s) => s.finished_at !== null)) continue;

          const openSession = todaySessions
            .filter((s) => s.finished_at === null && hasLoggedSet(s))
            .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0];

          let col: "reminder_sent_on" | "reminder_missed_sent_on" | "reminder_open_sent_on" | null = null;
          let payload: { title: string; body: string; url: string; tag: string } | null = null;

          if (openSession) {
            // 2) Unfinished non-empty workout -> skip #1 and #2; send #3 after 2 hours.
            if (nowMs - Date.parse(openSession.started_at) >= OPEN_SESSION_DELAY_MS) {
              col = "reminder_open_sent_on";
              const name = openSession.workouts?.name;
              payload = {
                title: "Workout still open",
                body: name ? `You forgot to finish your "${name}" workout? 🦍` : "You forgot to finish your workout? 🦍",
                url: `/sessions/${openSession.id}`,
                tag: "gaurilla-reminder",
              };
            }
          } else {
            const scheduledToday = (splitsByUser.get(row.user_id) ?? []).some(
              (sp) =>
                workoutIndexOn(
                  { days: sp.training_days, loop: sp.loop, startDate: sp.start_date },
                  (sp.workouts ?? []).length,
                  dateKey,
                ) !== null,
            );
            if (!scheduledToday) continue;

            // 3) Nothing logged yet -> #1 at reminder time (+0..29m), #2 from +30m to midnight.
            const since = minutes - target;
            if (since >= 0 && since < FOLLOW_UP_MINUTES) {
              col = "reminder_sent_on";
              payload = {
                title: "Time to train",
                body: "Your workout for today is waiting. 🦍",
                url: "/",
                tag: "gaurilla-reminder",
              };
            } else if (since >= FOLLOW_UP_MINUTES) {
              col = "reminder_missed_sent_on";
              payload = {
                title: "Still time for your workout",
                body: "You haven't logged today's session yet. 🦍",
                url: "/",
                tag: "gaurilla-reminder",
              };
            }
          }

          if (!col || !payload) continue;

          for (const sub of devices) {
            if (sub[col] === dateKey) continue;
            const result = await sendPush(sub, payload);
            if (result === "sent") {
              sent++;
              await db.from("push_subscriptions").update({ [col]: dateKey }).eq("id", sub.id);
            } else if (result === "gone") {
              await db.from("push_subscriptions").delete().eq("id", sub.id);
            }
          }
        }

        return Response.json({ sent, checked: settings.length });
      },
    },
  },
});
