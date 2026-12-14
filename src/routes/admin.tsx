import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import bg from "@/assets/bg-auth.jpg.asset.json";
import logo from "@/assets/logo.png.asset.json";
import { Manage, PendingQueue, Uploader } from "@/components/vault/AdminPanel";
import { PageShell } from "@/components/vault/PageShell";
import { Field, cardClass, inputClass, pillClass } from "@/components/vault/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { moderatorResourcesQuery } from "@/lib/vaultStore";

type AdminSearch = { tab?: string };

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): AdminSearch =>
    typeof search["tab"] === "string" ? { tab: search["tab"] } : {},
  head: () => ({
    meta: [
      { title: "Moderator Panel — GBP Vault" },
      { name: "description", content: "Sign in to publish and review GBP Vault resources." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Moderator Panel — GBP Vault" },
      { property: "og:description", content: "Sign in to publish and review GBP Vault resources." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Admin,
});

type AuthState = { status: "loading" | "signedOut" | "denied" | "moderator"; email: string | null };

function useModerator(): AuthState {
  const [state, setState] = useState<AuthState>({ status: "loading", email: null });
  useEffect(() => {
    let alive = true;
    const check = async (user: { id: string; email?: string | undefined } | null) => {
      if (!user) {
        if (alive) setState({ status: "signedOut", email: null });
        return;
      }
      const { data } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      if (alive) setState({ status: data === true ? "moderator" : "denied", email: user.email ?? null });
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void check(session?.user ?? null), 0);
    });
    void supabase.auth.getSession().then(({ data }) => check(data.session?.user ?? null));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return state;
}

function Admin() {
  const auth = useModerator();
  return (
    <PageShell bg={bg.url}>
      {auth.status === "loading" && <p className="py-24 text-center text-sm text-muted-foreground">Checking access…</p>}
      {auth.status === "signedOut" && <SignIn />}
      {auth.status === "denied" && (
        <div className={`${cardClass} mx-auto mt-10 grid max-w-md gap-3 p-6 text-center`}>
          <h1 className="text-xl font-bold">No moderator access</h1>
          <p className="text-sm text-muted-foreground">{auth.email} is signed in but isn't a moderator.</p>
          <Button variant="outline" onClick={() => void supabase.auth.signOut()}>
            Sign out
          </Button>
        </div>
      )}
      {auth.status === "moderator" && <Panel email={auth.email} />}
    </PageShell>
  );
}

function SignIn() {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const address = email.trim();
    if (mode === "signin") {
      const { error: err } = await supabase.auth.signInWithPassword({ email: address, password });
      if (err) setError(err.message);
    } else if (mode === "signup") {
      const { data, error: err } = await supabase.auth.signUp({
        email: address,
        password,
        options: { emailRedirectTo: `${window.location.origin}/admin` },
      });
      if (err) setError(err.message);
      else if (!data.session) setNotice("Check your email and open the confirmation link, then sign in here.");
    } else {
      const { error: err } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) setError(err.message);
      else setNotice("If that email has an account, a reset link is on its way.");
    }
    setBusy(false);
  };

  const title = mode === "signin" ? "Moderator sign in" : mode === "signup" ? "Create moderator account" : "Reset password";

  return (
    <div className={`${cardClass} mx-auto mt-6 grid max-w-sm gap-4 p-6`}>
      <div className="grid justify-items-center gap-2 text-center">
        <img src={logo.url} alt="" width={72} height={72} className="size-18" />
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-xs text-muted-foreground">Students don't need an account. This is only for moderators.</p>
      </div>
      <form onSubmit={submit} className="grid gap-3">
        <Field label="Email">
          <input
            type="email"
            required
            autoComplete="email"
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        {mode !== "forgot" && (
          <Field label="Password">
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-teal">
            {notice}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
        </Button>
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-xs">
        <button type="button" className="text-teal hover:underline" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "First time? Create your account" : "Back to sign in"}
        </button>
        {mode === "signin" && (
          <button type="button" className="text-muted-foreground hover:text-teal" onClick={() => setMode("forgot")}>
            Forgot password?
          </button>
        )}
      </div>
    </div>
  );
}

const TABS = [
  { key: "publish", label: "Fast-Publish" },
  { key: "pending", label: "Pending Queue" },
  { key: "manage", label: "Manage" },
];

function Panel({ email }: { email: string | null }) {
  const { tab = "publish" } = Route.useSearch();
  const { data: pending } = useQuery(moderatorResourcesQuery("pending"));
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold">Moderator Panel</h1>
          <p className="truncate text-xs text-muted-foreground">{email}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void supabase.auth.signOut().then(() => toast.success("Signed out."))}
        >
          Sign out
        </Button>
      </div>
      <nav aria-label="Moderator sections" className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map((t) => (
          <Link key={t.key} to="/admin" search={{ tab: t.key }} className={pillClass(tab === t.key)}>
            {t.label}
            {t.key === "pending" && pending && pending.length > 0 && (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{pending.length}</span>
            )}
          </Link>
        ))}
      </nav>
      {tab === "pending" ? <PendingQueue /> : tab === "manage" ? <Manage /> : <Uploader />}
    </div>
  );
}
