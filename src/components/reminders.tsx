import { useEffect, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/chrome";
import { TimePickerPill } from "@/components/time-picker-pill";
import { toast } from "@/lib/notifications";
import { DEFAULT_REMINDER_TIME, formatTime12 } from "@/lib/reminder-schedule";
import { sendTestReminderFn } from "@/lib/reminder-functions";
import {
  bumpVisitCount,
  dismissAccountInvite,
  getCurrentPushSubscription,
  getDevicePushState,
  isDeviceDismissedLocal,
  isEmbedded,
  reminderSettingsQuery,
  saveReminderTime,
  setDeviceDismissedLocal,
  shouldOfferReminderPrompt,
  subscribeThisDevice,
  type DevicePushState,
} from "@/lib/reminders";

export function ReminderSettingsCard() {
  const queryClient = useQueryClient();
  const { data: settings } = useQuery(reminderSettingsQuery);
  const [time, setTime] = useState(DEFAULT_REMINDER_TIME);
  const [deviceState, setDeviceState] = useState<DevicePushState>("unsupported");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings?.reminderTime) setTime(settings.reminderTime);
  }, [settings?.reminderTime]);

  useEffect(() => {
    void getDevicePushState().then(setDeviceState);
  }, []);

  if (!settings) return null;

  const isSaved = settings.reminderTime === time && settings.reminderTime !== null;

  async function onSave() {
    if (!settings) return;
    setBusy(true);
    try {
      await subscribeThisDevice(settings.userId, true).catch(() => null);
      await saveReminderTime(settings.userId, time);
      await queryClient.invalidateQueries({ queryKey: ["reminder-settings"] });
      setDeviceState(await getDevicePushState());
      toast.success(`Reminder saved for ${formatTime12(time)}`);
    } catch {
      toast.error("Couldn't save reminder.");
    } finally {
      setBusy(false);
    }
  }

  async function onTurnOff() {
    if (!settings) return;
    setBusy(true);
    try {
      await saveReminderTime(settings.userId, null);
      await queryClient.invalidateQueries({ queryKey: ["reminder-settings"] });
      toast("Reminders turned off");
    } catch {
      toast.error("Couldn't turn off reminders.");
    } finally {
      setBusy(false);
    }
  }

  async function onEnableDevice() {
    if (!settings) return;
    setBusy(true);
    try {
      const sub = await subscribeThisDevice(settings.userId, true);
      const next = await getDevicePushState();
      setDeviceState(next);
      if (sub) toast.success("Enabled on this device");
    } catch {
      toast.error("Couldn't enable notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function onSendTest() {
    setBusy(true);
    try {
      const sub = await getCurrentPushSubscription();
      if (!sub) {
        toast.error("Enable notifications on this device first.");
        return;
      }
      const res = await sendTestReminderFn({ data: { endpoint: sub.endpoint } });
      if (res.ok) toast.success("Test sent");
      else toast.error("Test notification failed.");
    } catch {
      toast.error("Couldn't send test.");
    } finally {
      setBusy(false);
    }
  }

  const statusText: Record<DevicePushState, string> = {
    active: "Active on this device",
    "needs-permission": "Not enabled on this device",
    "needs-subscribe": "Permission allowed — tap Enable",
    blocked: "Blocked in browser settings",
    embedded: "Open the published app to enable",
    "ios-install": "Add to Home Screen on iPhone to enable",
    unsupported: "Not supported in this browser",
  };

  return (
    <div className="mt-8">
      <Eyebrow className="mb-4">Daily reminder</Eyebrow>
      <div className="space-y-4 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <TimePickerPill value={time} onChange={setTime} />
          <div className="flex items-center gap-2">
            {settings.reminderTime && (
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void onTurnOff()}>
                Turn off
              </Button>
            )}
            <Button size="sm" disabled={busy || isSaved} onClick={() => void onSave()}>
              {!settings.reminderTime ? "Set reminder" : isSaved ? "Saved" : "Save"}
            </Button>
          </div>
        </div>

        {settings.reminderTime && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span>{statusText[deviceState]}</span>
            <div className="flex items-center gap-2">
              {(deviceState === "needs-permission" || deviceState === "needs-subscribe") && (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void onEnableDevice()}>
                  Enable on this device
                </Button>
              )}
              {deviceState === "active" && (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void onSendTest()}>
                  Send a test
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReminderPrompts() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: settings } = useQuery(reminderSettingsQuery);
  const [mode, setMode] = useState<"account" | "device" | null>(null);
  const [dontAsk, setDontAsk] = useState(false);

  useEffect(() => {
    if (!settings?.userId) return;
    const started = Date.now();
    const visit = bumpVisitCount(settings.userId);
    const wait = Math.max(0, 3100 - (Date.now() - started));

    let timer: number | undefined;

    void (async () => {
      if (settings.reminderTime) {
        if (!isEmbedded() && "Notification" in window && Notification.permission === "granted") {
          const sub = await getCurrentPushSubscription();
          if (!sub) await subscribeThisDevice(settings.userId, false).catch(() => null);
          return;
        }
        if (
          !isEmbedded() &&
          !isDeviceDismissedLocal(settings.userId) &&
          "Notification" in window &&
          Notification.permission === "default" &&
          shouldOfferReminderPrompt(visit)
        ) {
          timer = window.setTimeout(() => setMode("device"), wait);
        }
      } else if (!settings.inviteDismissed && shouldOfferReminderPrompt(visit)) {
        timer = window.setTimeout(() => setMode("account"), wait);
      }
    })();

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [settings?.userId, settings?.reminderTime, settings?.inviteDismissed]);

  if (!mode || !settings || pathname === "/settings") return null;

  function close() {
    if (dontAsk && settings) {
      if (mode === "account") {
        void dismissAccountInvite(settings.userId).then(() =>
          queryClient.invalidateQueries({ queryKey: ["reminder-settings"] }),
        );
      } else {
        setDeviceDismissedLocal(settings.userId);
      }
    }
    setMode(null);
    setDontAsk(false);
  }

  async function enableDevice() {
    if (!settings) return;
    await subscribeThisDevice(settings.userId, true).catch(() => null);
    setMode(null);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-xs rounded-xl border border-border bg-card p-6 text-center shadow-lg">
        <button
          type="button"
          aria-label="Close"
          onClick={close}
          className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" />
        </button>
        <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-secondary text-foreground">
          <Bell className="size-4" />
        </div>
        {mode === "account" ? (
          <>
            <p className="text-base font-medium text-foreground">Set a reminder!</p>
            <p className="mt-1 text-xs text-muted-foreground">Get a daily nudge so you never miss a session.</p>
            <Button
              className="mt-5 w-full rounded-full"
              onClick={() => {
                setMode(null);
                void navigate({ to: "/settings" });
              }}
            >
              Set reminder
            </Button>
          </>
        ) : (
          <>
            <p className="text-base font-medium text-foreground">
              Reminders are set for {formatTime12(settings.reminderTime ?? DEFAULT_REMINDER_TIME)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Turn them on for this device too.</p>
            <Button className="mt-5 w-full rounded-full" onClick={() => void enableDevice()}>
              Enable on this device
            </Button>
          </>
        )}
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={dontAsk}
            onChange={(e) => setDontAsk(e.target.checked)}
            className="size-3.5 accent-foreground"
          />
          {mode === "account" ? "Don't show this again" : "Don't ask on this device"}
        </label>
      </div>
    </div>
  );
}
