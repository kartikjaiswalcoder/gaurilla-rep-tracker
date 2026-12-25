import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { browserTimeZone } from "@/lib/reminder-schedule";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const REMINDER_PROMPT_FIRST_VISIT = 3;
export const REMINDER_PROMPT_EVERY_VISITS = 4;

export type ReminderSettings = {
  userId: string;
  reminderTime: string | null;
  reminderTimezone: string;
  inviteDismissed: boolean;
};

export type DevicePushState =
  | "active"
  | "needs-permission"
  | "needs-subscribe"
  | "blocked"
  | "embedded"
  | "ios-install"
  | "unsupported";

export function isEmbedded(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

export function isIosDevice(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const bin = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function shouldOfferReminderPrompt(visit: number): boolean {
  return (
    visit >= REMINDER_PROMPT_FIRST_VISIT &&
    (visit - REMINDER_PROMPT_FIRST_VISIT) % REMINDER_PROMPT_EVERY_VISITS === 0
  );
}

export function bumpVisitCount(userId: string): number {
  const key = `gaurilla_visits:${userId}`;
  const next = Number(localStorage.getItem(key) || "0") + 1;
  localStorage.setItem(key, String(next));
  return next;
}

export function isAccountDismissedLocal(userId: string): boolean {
  return localStorage.getItem(`gaurilla_reminder_dismissed:${userId}`) === "1";
}

export function setAccountDismissedLocal(userId: string): void {
  localStorage.setItem(`gaurilla_reminder_dismissed:${userId}`, "1");
}

export function isDeviceDismissedLocal(userId: string): boolean {
  return localStorage.getItem(`gaurilla_device_reminder_dismissed:${userId}`) === "1";
}

export function setDeviceDismissedLocal(userId: string): void {
  localStorage.setItem(`gaurilla_device_reminder_dismissed:${userId}`, "1");
}

export const reminderSettingsQuery = queryOptions({
  queryKey: ["reminder-settings"],
  queryFn: async (): Promise<ReminderSettings> => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id ?? "";
    const { data } = await db
      .from("app_settings")
      .select("reminder_time, reminder_timezone, reminder_invite_dismissed")
      .eq("user_id", userId)
      .maybeSingle();

    return {
      userId,
      reminderTime: data?.reminder_time ?? null,
      reminderTimezone: data?.reminder_timezone ?? browserTimeZone(),
      inviteDismissed: Boolean(data?.reminder_invite_dismissed) || isAccountDismissedLocal(userId),
    };
  },
});

export async function saveReminderTime(userId: string, time: string | null): Promise<void> {
  const tz = browserTimeZone();
  await db.from("app_settings").upsert(
    {
      user_id: userId,
      reminder_time: time,
      reminder_timezone: tz,
      ...(time === null ? { reminder_invite_dismissed: true } : {}),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  // Reset today's stamps across all devices so the new time takes effect immediately.
  await db
    .from("push_subscriptions")
    .update({ reminder_sent_on: null, reminder_missed_sent_on: null })
    .eq("user_id", userId);

  if (time === null) setAccountDismissedLocal(userId);
}

export async function dismissAccountInvite(userId: string): Promise<void> {
  setAccountDismissedLocal(userId);
  await db.from("app_settings").upsert(
    {
      user_id: userId,
      reminder_invite_dismissed: true,
      reminder_timezone: browserTimeZone(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

export async function getDevicePushState(): Promise<DevicePushState> {
  if (isEmbedded()) return "embedded";
  if (isIosDevice() && !isStandalonePwa()) return "ios-install";
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission === "default") return "needs-permission";
  const sub = await getCurrentPushSubscription();
  return sub ? "active" : "needs-subscribe";
}

export async function saveDeviceSubscription(userId: string, sub: PushSubscription): Promise<void> {
  const json = sub.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.["p256dh"];
  const auth = json.keys?.["auth"];
  if (!endpoint || !p256dh || !auth) throw new Error("Invalid push subscription");

  // Shared-device safety: drop any other account's row for this endpoint.
  await db.from("push_subscriptions").delete().eq("endpoint", endpoint).neq("user_id", userId);

  await db.from("push_subscriptions").upsert(
    { user_id: userId, endpoint, p256dh, auth },
    { onConflict: "user_id,endpoint" },
  );
}

export async function subscribeThisDevice(userId: string, askPermission: boolean): Promise<PushSubscription | null> {
  if (isEmbedded() || !pushSupported()) return null;
  const vapidKey = import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string | undefined;
  if (!vapidKey) throw new Error("Missing VITE_VAPID_PUBLIC_KEY");

  if (askPermission && Notification.permission === "default") {
    const res = await Notification.requestPermission();
    if (res !== "granted") return null;
  }
  if (Notification.permission !== "granted") return null;

  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });
  }
  await saveDeviceSubscription(userId, sub);
  return sub;
}
