import { useNavigate } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { signInModerator } from "@/lib/moderatorAuth";

import { Field, inputClass } from "./ui";

/** The hidden moderator login, opened by five quick taps on the navbar crest. */
export function ModeratorLoginModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInModerator(name, password);
      setName("");
      setPassword("");
      onOpenChange(false);
      toast.success("Moderator unlocked.");
      void navigate({ to: "/admin" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 border-primary/50 bg-[#111E2E] text-foreground shadow-glow sm:max-w-sm">
        <DialogHeader className="items-center gap-2 text-center sm:items-center">
          <span className="grid size-12 place-items-center rounded-full border border-primary/40 bg-primary/10 text-primary">
            <Lock className="size-5" />
          </span>
          <DialogTitle className="text-lg">Moderator Access</DialogTitle>
          <DialogDescription className="text-xs">Restricted area.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={submit}>
          <Field label="Moderator Name">
            <input
              className={inputClass}
              autoComplete="username"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              className={inputClass}
              autoComplete="current-password"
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
            {busy ? "Verifying…" : "Unlock"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
