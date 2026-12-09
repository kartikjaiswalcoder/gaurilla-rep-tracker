import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "@/lib/notifications";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Logo, Wordmark, fieldClass } from "@/components/chrome";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — GAURILLA" },
      { name: "description", content: "Sign in to GAURILLA to build your splits and log your workouts." },
      { property: "og:title", content: "Sign in — GAURILLA" },
      { property: "og:description", content: "Sign in to GAURILLA to build your splits and log your workouts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "in" | "up" | "forgot";

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" style={{ width: 18, height: 18 }}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // The form stays hidden until we know nobody is signed in, so a signed-in user never sees it.
  const [signedOut, setSignedOut] = useState(false);

  // Already signed in (or just back from Google): go straight to the app.
  useEffect(() => {
    let live = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!live) return;
      if (data.user) void navigate({ to: "/splits", replace: true });
      else setSignedOut(true);
    });
    return () => {
      live = false;
    };
  }, [navigate]);

  async function oauth(provider: "google") {
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: `${window.location.origin}/auth`,
    });
    if (result.error) {
      toast.error("Sign-in didn't work. Try again.");
      return;
    }
    if (result.redirected) return;
    void navigate({ to: "/splits", replace: true });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("Check your email for a link to set a new password.");
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) throw error;
        if (data.session) void navigate({ to: "/splits", replace: true });
        else setNotice("Check your email and tap the link to confirm your account.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        void navigate({ to: "/splits", replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (!signedOut) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <Logo className="size-16 animate-pulse" />
        <span className="sr-only">Loading</span>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-10">
      <div className="w-full max-w-sm">
        <Logo className="mb-5 size-14" />
        <Wordmark className="text-2xl" />
        <p className="mt-2 text-sm text-muted-foreground">
          {mode === "up" ? "Create your account." : mode === "forgot" ? "Reset your password." : "Sign in to train."}
        </p>

        {mode !== "forgot" && (
          <>
            <div className="mt-8 space-y-2">
              <Button
                type="button"
                onClick={() => void oauth("google")}
                className="h-11 w-full gap-[10px] border border-[#8E918F] bg-[#131314] px-3 font-medium text-[#E3E3E3] hover:bg-[#131314]/80"
              >
                <GoogleLogo />
                Continue with Google
              </Button>
            </div>
            <div className="my-6 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
          </>
        )}

        <form onSubmit={submit} className={mode === "forgot" ? "mt-8 space-y-2" : "space-y-2"}>
          <label className="sr-only" htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
          {mode !== "forgot" && (
            <>
              <label className="sr-only" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === "up" ? "new-password" : "current-password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={fieldClass}
              />
            </>
          )}
          <Button type="submit" disabled={busy} className="h-11 w-full">
            {mode === "up" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in"}
          </Button>
        </form>

        {notice && <p className="mt-4 text-sm text-foreground">{notice}</p>}

        <div className="mt-6 flex items-center justify-between text-sm text-muted-foreground">
          <button
            type="button"
            onClick={() => { setMode(mode === "in" ? "up" : "in"); setNotice(null); }}
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            {mode === "in" ? "Create an account" : "I have an account"}
          </button>
          {mode === "in" && (
            <button
              type="button"
              onClick={() => { setMode("forgot"); setNotice(null); }}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot password
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
