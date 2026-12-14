import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import bg from "@/assets/bg-auth.jpg.asset.json";
import { PageShell } from "@/components/vault/PageShell";
import { Field, cardClass, inputClass } from "@/components/vault/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — GBP Vault" },
      { name: "description", content: "Set a new moderator password for GBP Vault." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Set a new password — GBP Vault" },
      { property: "og:description", content: "Set a new moderator password for GBP Vault." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) setError(err.message);
    else void navigate({ to: "/admin" });
  };

  return (
    <PageShell bg={bg.url}>
      <div className={`${cardClass} mx-auto mt-10 grid max-w-sm gap-4 p-6`}>
        <h1 className="text-xl font-bold">Set a new password</h1>
        {ready ? (
          <form onSubmit={submit} className="grid gap-3">
            <Field label="New password">
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save password"}
            </Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">Open this page from the reset link in your email.</p>
        )}
      </div>
    </PageShell>
  );
}
