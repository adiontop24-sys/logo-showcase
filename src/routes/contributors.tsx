import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Award, Banknote, Crown, ExternalLink, Upload } from "lucide-react";
import { useState } from "react";

import bg from "@/assets/bg-contributors.jpg.asset.json";
import { AdsterraAd } from "@/components/AdsterraAd";
import { ContributeDialog } from "@/components/vault/ContributeDialog";
import { PageError, PageShell } from "@/components/vault/PageShell";
import { Tag, cardClass } from "@/components/vault/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  CONTRIBUTOR_REWARD,
  RESOURCE_TYPES,
  aggregateContributors,
  contributorsQuery,
  type Contributor,
} from "@/lib/vaultStore";

type WallSearch = { c?: string };

export const Route = createFileRoute("/contributors")({
  validateSearch: (search: Record<string, unknown>): WallSearch =>
    typeof search["c"] === "string" && search["c"] ? { c: search["c"] } : {},
  loader: ({ context }) => context.queryClient.ensureQueryData(contributorsQuery()),
  head: () => ({
    meta: [
      { title: "Contributors Hall of Fame — GBP Vault" },
      { name: "description", content: "The students who wrote and shared the notes, PYQs, assignments and cheatsheets on GBP Vault." },
      { property: "og:title", content: "Contributors Hall of Fame — GBP Vault" },
      { property: "og:description", content: "Ranked leaderboard of students who share study resources on GBP Vault." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Contributors,
  errorComponent: () => <PageError message="Contributors didn't load" />,
  notFoundComponent: () => <PageError message="Page not found" />,
});

function breakdown(c: Contributor) {
  return RESOURCE_TYPES.map((t) => `${c.counts[t.key]} ${c.counts[t.key] === 1 ? t.label : t.plural}`).join(" · ");
}

function Contributors() {
  const { c: openKey } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: items } = useSuspenseQuery(contributorsQuery());
  const [contributeOpen, setContributeOpen] = useState(false);
  const board = aggregateContributors(items);
  const selected = board.find((c) => c.key === openKey);

  return (
    <PageShell bg={bg.url}>
      <div className="mx-auto max-w-3xl">
        <header className="pb-6 text-center">
          <h1 className="text-3xl font-extrabold sm:text-4xl">Contributors Hall of Fame</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Every resource here was written or shared by a student. Tap a name to see their work.
          </p>
        </header>

        {CONTRIBUTOR_REWARD.enabled && (
          <section className="mb-6 grid gap-3 rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/15 to-transparent p-5">
            <div className="flex items-center gap-2">
              <Award className="size-5 text-primary" />
              <h2 className="font-display text-lg font-extrabold text-primary">Contributor Rewards</h2>
            </div>
            <p className="text-sm text-foreground">
              Every approved upload earns leaderboard points and a rank badge —{" "}
              <strong className="text-primary">#1 Top Contributor</strong>, <strong className="text-primary">#2</strong>,{" "}
              <strong className="text-primary">#3</strong> — plus a verified contributor tier.
            </p>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Banknote className="size-4" />
              {CONTRIBUTOR_REWARD.headline}
            </p>
            <p className="text-xs text-muted-foreground">{CONTRIBUTOR_REWARD.cycle}</p>
            <div>
              <Button size="sm" onClick={() => setContributeOpen(true)}>
                <Upload />
                Contribute a PDF
              </Button>
            </div>
          </section>
        )}

        {board.length === 0 ? (
          <div className={`${cardClass} p-8 text-center text-sm text-muted-foreground`}>No contributors yet.</div>
        ) : (
          <ol className="grid gap-3">
            {board.map((c) => (
              <li key={c.key}>
                <Link
                  to="/contributors"
                  search={{ c: c.key }}
                  resetScroll={false}
                  className={`${cardClass} grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-4 transition-shadow hover:shadow-glow`}
                >
                  <span
                    className={`flex size-10 items-center justify-center rounded-full font-display text-base font-extrabold ${
                      c.rank === 1
                        ? "bg-primary text-primary-foreground"
                        : c.rank <= 3
                          ? "bg-primary/25 text-primary"
                          : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {c.rank <= 3 ? `#${c.rank}` : c.rank}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-base font-bold">{c.name}</span>
                      {c.rank === 1 && (
                        <Tag tone="gold">
                          <Crown className="mr-1 size-3" />
                          Top Contributor
                        </Tag>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[c.branch, c.year].filter(Boolean).join(" · ")}
                    </span>
                    <span className="mt-1 block text-xs text-teal">{breakdown(c)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-2xl font-extrabold text-primary">{c.total}</span>
                    <span className="block text-[10px] text-muted-foreground">approved uploads</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-6 flex justify-center">
        <AdsterraAd unit="banner-320x50" />
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && void navigate({ to: ".", search: {}, resetScroll: false })}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>
                  {[selected.branch, selected.year].filter(Boolean).join(" · ")} · {breakdown(selected)}
                </DialogDescription>
              </DialogHeader>
              {selected.social && (
                <a
                  href={selected.social}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-teal hover:underline"
                >
                  <ExternalLink className="size-4" />
                  {selected.social.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                </a>
              )}
              <ul className="grid gap-2">
                {selected.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      to="/subject/$slug"
                      params={{ slug: item.subject_slug }}
                      search={{ tab: item.type }}
                      className="grid gap-1 rounded-lg border border-border bg-background/50 p-3 hover:border-teal/60"
                    >
                      <span className="text-sm font-semibold">{item.title}</span>
                      <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Tag tone="teal">{RESOURCE_TYPES.find((t) => t.key === item.type)?.label}</Tag>
                        {item.subject_name}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </DialogContent>
      </Dialog>
      <ContributeDialog open={contributeOpen} onOpenChange={setContributeOpen} />
    </PageShell>
  );
}
