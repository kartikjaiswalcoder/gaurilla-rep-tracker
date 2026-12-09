import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/chrome";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GAURILLA — Minimal workout tracker" },
      {
        name: "description",
        content: "Your split. Your numbers. Nothing else. A minimal workout tracker you build yourself.",
      },
      { property: "og:title", content: "GAURILLA — Minimal workout tracker" },
      {
        property: "og:description",
        content: "Your split. Your numbers. Nothing else. A minimal workout tracker you build yourself.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

// No landing page: show the mark while we hand over to the app, which sends
// signed-out visitors on to the sign-in screen.
function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: "/splits", replace: true });
  }, [navigate]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background">
      <Logo className="size-16 animate-pulse" />
      <span className="sr-only">Loading</span>
    </main>
  );
}
