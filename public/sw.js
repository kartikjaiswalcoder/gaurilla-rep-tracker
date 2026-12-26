self.addEventListener("push", (event) => {
  let data = { title: "GAURILLA", body: "Time to train. 🦍", url: "/", tag: "gaurilla-reminder" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    // Keep defaults if payload is not JSON
  }
  const isMobile = /Android|iPhone|iPad|iPod/i.test(self.navigator.userAgent);
  const options = {
    body: data.body,
    tag: data.tag || "gaurilla-reminder",
    renotify: true,
    badge: "/favicon.png",
    data: { url: data.url || "/" },
  };
  options.icon = isMobile
    ? "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    : "/pc-notif-icon.png";
  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate?.(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
