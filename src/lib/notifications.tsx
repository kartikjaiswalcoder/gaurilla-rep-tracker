import type { ReactNode } from "react";
import { toast as sonnerToast, type ExternalToast } from "sonner";
import { Notification } from "@/components/notification";

function notify(title: ReactNode, options?: ExternalToast) {
  const description = typeof options?.description === "function" ? options.description() : options?.description;
  return sonnerToast.custom((id) => <Notification id={id} title={title} description={description} duration={options?.duration ?? 4000} />, { ...options, description: undefined, duration: Infinity });
}

// Every status uses the same layout and gestures; Sonner owns lifetime and stacking.
export const toast = Object.assign(notify, {
  success: notify,
  error: notify,
  warning: notify,
  info: notify,
  message: notify,
  loading: (title: ReactNode, options?: ExternalToast) => notify(title, { ...options, duration: Infinity }),
  dismiss: sonnerToast.dismiss,
});