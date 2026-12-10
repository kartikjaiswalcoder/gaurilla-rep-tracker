import { useRef, useState } from "react";
import { claimAction } from "@/lib/action-lock";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/lib/notifications";
import { must } from "@/lib/data";
import { localDateStr } from "@/lib/schedule";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DayPicker } from "@/components/day-picker";
import { Eyebrow, Shell, TopBar, bannerToast, fieldClass, iconButtonClass } from "@/components/chrome";
import { cn } from "@/lib/utils";
import { MAX_SPLIT_NAME, MAX_WORKOUT_NAME, SHARE_CODE_LENGTH, cleanShareCode } from "@/lib/workout";

export const Route = createFileRoute("/_authenticated/splits/new")({
  head: () => ({ meta: [
    { title: "New split — GAURILLA" },
    { name: "description", content: "Create or import a Gaurilla training split." },
    { property: "og:title", content: "New split — GAURILLA" },
    { property: "og:description", content: "Create or import a Gaurilla training split." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: NewSplit,
});

function NewSplit() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5]);
  const [loop, setLoop] = useState(false);
  const [workouts, setWorkouts] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const importLock = useRef(false);

  const rest = 7 - days.length;

  async function create() {
    setBusy(true);
    try {
      const split = await must(
        supabase
          .from("splits")
          .insert({ name: name.trim(), training_days: days, loop, start_date: localDateStr() })
          .select("id")
          .single(),
      );
      if (!split) return;
      const names = workouts.map((w) => w.trim()).filter(Boolean);
      if (names.length > 0) {
        await must(
          supabase
            .from("workouts")
            .insert(names.map((n, i) => ({ split_id: split.id, name: n, position: i }))),
        );
      }
      await queryClient.invalidateQueries();
      void navigate({ to: "/splits/$splitId/edit", params: { splitId: split.id }, replace: true });
    } finally {
      setBusy(false);
    }
  }

  // A code gives a fresh copy of someone's split: its days, workouts, exercises, sets and reps. Nothing logged comes along.
  async function importSplit() {
    if (!claimAction(importLock)) return;
    setBusy(true);
    let imported = false;
    try {
      const { data: splitId, error } = await supabase.rpc("import_split", { _code: code, _start_date: localDateStr() });
      if (error) {
        toast.error("Couldn't import that split. Try again.");
        return;
      }
      if (!splitId) {
        toast.error("No split matches that code.");
        return;
      }
      imported = true;
      void queryClient.invalidateQueries();
      bannerToast("Split imported");
      // Back to the home screen, where the new split shows up beside the others.
      void navigate({ to: "/splits", replace: true });
    } finally {
      if (!imported) {
        importLock.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <Shell>
      <TopBar
        left={
          step === 0 ? (
            <Link to="/splits" aria-label="Back" className={iconButtonClass}>
              <ArrowLeft />
            </Link>
          ) : (
            <button onClick={() => setStep(step - 1)} aria-label="Back" className={iconButtonClass}>
              <ArrowLeft />
            </button>
          )
        }
        right={<Eyebrow>{step + 1} / 3</Eyebrow>}
      />

      {step === 0 && (
        <>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) setStep(1);
          }}
        >
          <h1 className="font-display text-3xl uppercase leading-tight tracking-wide">Name your split</h1>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Split name"
            aria-label="Split name"
            maxLength={MAX_SPLIT_NAME}
            className={cn(fieldClass, "mt-8 h-12")}
          />
          <Button type="submit" disabled={!name.trim()} className="mt-4 h-12 w-full">
            Next
          </Button>
        </form>
        <div className="my-8 flex items-center gap-4">
          <span className="h-px flex-1 bg-border" />
          <Eyebrow>Or</Eyebrow>
          <span className="h-px flex-1 bg-border" />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === SHARE_CODE_LENGTH) void importSplit();
          }}
        >
          <h2 className="font-display text-3xl uppercase leading-tight tracking-wide">Enter code</h2>
          <input
            value={code}
            onChange={(e) => setCode(cleanShareCode(e.target.value))}
            placeholder="Code"
            aria-label="Share code"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className={cn(fieldClass, "mt-8 h-12 font-mono tracking-[0.2em] placeholder:font-sans placeholder:tracking-normal")}
          />
          <Button type="submit" disabled={busy || code.length !== SHARE_CODE_LENGTH} className="mt-4 h-12 w-full">
            Import
          </Button>
        </form>
        </>
      )}

      {step === 1 && (
        <div>
          <h1 className="font-display text-3xl uppercase leading-tight tracking-wide">Training days</h1>
          <p className="mt-2 text-sm text-muted-foreground">Tap the days you go to the gym.</p>
          <DayPicker value={days} onChange={setDays} className="mt-8" />
          <p className="mt-3 text-sm text-muted-foreground">
            {days.length === 0
              ? "Pick at least one day."
              : rest === 0
                ? "No rest days."
                : `${days.length} training, ${rest} rest.`}
          </p>

          <label className="mt-8 flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
            <span className="min-w-0">
              <span className="block text-sm font-medium">Loop</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                Carry on where last week ended instead of restarting every week. For when your split
                has fewer days than you train.
              </span>
            </span>
            <Switch checked={loop} onCheckedChange={setLoop} />
          </label>

          <Button onClick={() => setStep(2)} disabled={days.length === 0} className="mt-4 h-12 w-full">
            Next
          </Button>
        </div>
      )}

      {step === 2 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <h1 className="font-display text-3xl uppercase leading-tight tracking-wide">Name your days</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Add as many as you want. Fewer than {days.length}? They repeat. You can change this later.
          </p>
          <div className="mt-8 space-y-2">
            {workouts.map((w, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">{i + 1}</span>
                <input
                  autoFocus={i === workouts.length - 1}
                  value={w}
                  onChange={(e) => setWorkouts(workouts.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder="Day name"
                  aria-label={`Day ${i + 1} name`}
                  maxLength={MAX_WORKOUT_NAME}
                  className={fieldClass}
                />
                {workouts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setWorkouts(workouts.filter((_, j) => j !== i))}
                    aria-label={`Remove day ${i + 1}`}
                    className={iconButtonClass}
                  >
                    <X />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setWorkouts([...workouts, ""])}
            className="mt-3 inline-flex h-10 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <Plus className="size-4" /> Add day
          </button>
          <Button type="submit" disabled={busy} className="mt-6 h-12 w-full">
            Create split
          </Button>
        </form>
      )}
    </Shell>
  );
}
