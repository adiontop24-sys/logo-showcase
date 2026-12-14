import { Link, Navigate, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import bg from "@/assets/bg-auth.jpg.asset.json";
import { AdsControl, Manage, Pending, StorageOptimizer, Uploader } from "@/components/vault/AdminPanel";
import { PageShell } from "@/components/vault/PageShell";
import { pillClass } from "@/components/vault/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { signOutModerator } from "@/lib/moderatorAuth";
import { pendingResourcesQuery } from "@/lib/vaultStore";

type AdminSearch = { tab?: string };

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): AdminSearch =>
    typeof search["tab"] === "string" ? { tab: search["tab"] } : {},
  head: () => ({
    meta: [
      { title: "Moderator Panel — GBP Vault" },
      { name: "description", content: "Sign in to publish GBP Vault resources." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Moderator Panel — GBP Vault" },
      { property: "og:description", content: "Sign in to publish GBP Vault resources." },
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
      try {
        const { data, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
        if (alive) {
          setState({
            status: !error && data === true ? "moderator" : "denied",
            email: user.email ?? null,
          });
        }
      } catch {
        if (alive) setState({ status: "denied", email: user.email ?? null });
      }
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void check(session?.user ?? null), 0);
    });
    void supabase.auth
      .getSession()
      .then(({ data, error }) => check(!error ? (data.session?.user ?? null) : null))
      .catch(() => check(null));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return state;
}

function Admin() {
  const auth = useModerator();
  // The panel is unlisted: never reveal it. Anyone without a moderator session is
  // bounced straight to the homepage.
  if (auth.status === "signedOut" || auth.status === "denied") return <Navigate to="/" replace />;
  return (
    <PageShell bg={bg.url}>
      {auth.status === "moderator" ? <Panel email={auth.email} /> : null}
    </PageShell>
  );
}

const TABS = [
  { key: "pending", label: "Pending Submissions" },
  { key: "publish", label: "Fast-Publish" },
  { key: "manage", label: "Manage" },
];

function Panel({ email }: { email: string | null }) {
  const { tab = "pending" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: pending = [] } = useQuery(pendingResourcesQuery());
  const handleSignOut = async () => {
    try {
      await signOutModerator();
      toast.success("Signed out.");
      await navigate({ to: "/" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign out.");
    }
  };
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
          onClick={() => void handleSignOut()}
        >
          Sign Out
        </Button>
      </div>
      <AdsControl />
      <StorageOptimizer />
      <nav aria-label="Moderator sections" className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map((t) => (
          <Link key={t.key} to="/admin" search={{ tab: t.key }} className={`${pillClass(tab === t.key)} gap-1.5`}>
            {t.label}
            {t.key === "pending" && pending.length > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">
                {pending.length}
              </span>
            )}
          </Link>
        ))}
      </nav>
      {tab === "pending" ? <Pending /> : tab === "manage" ? <Manage /> : <Uploader />}
    </div>
  );
}
