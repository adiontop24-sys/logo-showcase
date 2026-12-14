import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Search, Share2 } from "lucide-react";

import bg from "@/assets/bg-explore.jpg.asset.json";
import { AdsterraAd } from "@/components/AdsterraAd";
import { PageError, PageShell } from "@/components/vault/PageShell";
import { shareOnWhatsApp } from "@/components/vault/ResourceCard";
import { Tag, cardClass, inputClass, pillClass } from "@/components/vault/ui";
import { BRANCHES, RESOURCE_TYPES, YEARS, branchLabel, resolveExplore, subjectsQuery, yearLabel } from "@/lib/vaultStore";

type ExploreSearch = { branch?: string; year?: number; q?: string };

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): ExploreSearch => {
    const out: ExploreSearch = {};
    if (typeof search["branch"] === "string") out.branch = search["branch"];
    const year = Number(search["year"]);
    if (Number.isInteger(year) && year > 0) out.year = year;
    if (typeof search["q"] === "string" && search["q"]) out.q = search["q"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "GBP Vault — Notes, PYQs & Cheatsheets" },
      {
        name: "description",
        content:
          "Browse unit notes, CT and end-sem PYQs, solved assignments and last-night cheatsheets by branch and year. No login needed.",
      },
      { property: "og:title", content: "GBP Vault — Notes, PYQs & Cheatsheets" },
      {
        property: "og:description",
        content: "Free exam-prep archive by students: notes, PYQs, assignments and cheatsheets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Explore,
  errorComponent: () => <PageError message="Subjects didn't load" />,
  notFoundComponent: () => <PageError message="Page not found" />,
});

function Explore() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { branch, year } = resolveExplore(search);
  // placeholders keep the previous branch/year rendered, so switching never blanks or jumps.
  const { data, isFetching } = useQuery(subjectsQuery(branch, year));
  const subjects = data ?? [];
  const q = (search.q ?? "").trim().toLowerCase();
  const shown = q ? subjects.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(q)) : subjects;
  // Only the very first load has nothing to show; otherwise the previous list stays put.
  const showSkeletons = isFetching && subjects.length === 0;

  const setQuery = (value: string) =>
    void navigate({
      to: ".",
      replace: true,
      resetScroll: false,
      search: (prev) => {
        const { q: _q, ...rest } = prev;
        return value ? { ...rest, q: value } : rest;
      },
    });

  return (
    <PageShell bg={bg.url}>
      <section className="flex flex-col items-center gap-3 pt-2 pb-6 text-center">
        <img
          src="/images/logo.png"
          alt="GBP Vault crest"
          width={144}
          height={144}
          fetchPriority="high"
          className="size-28 rounded-full object-cover drop-shadow-[0_8px_30px_rgba(0,0,0,0.5)] sm:size-36"
        />
        <h1 className="text-3xl font-extrabold tracking-wide sm:text-5xl">GBP VAULT</h1>
        <p className="text-xs tracking-[0.3em] text-primary sm:text-sm">NOTES • PYQS • CHEATSHEETS</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Everything you need the night before the exam. Free, no login, shared by students.
        </p>
      </section>

      <section aria-label="Branch" className="-mx-4 overflow-x-auto px-4 pb-1">
        <div className="flex gap-2 sm:flex-wrap sm:justify-center">
          {BRANCHES.map((b) => (
            <Link
              key={b.key}
              to="/"
              replace
              resetScroll={false}
              search={{ branch: b.key, year }}
              className={pillClass(b.key === branch)}
            >
              {b.label}
            </Link>
          ))}
        </div>
      </section>

      <section aria-label="Year" className="mt-3 flex flex-wrap justify-center gap-2">
        {YEARS.map((y) => (
          <Link
            key={y.value}
            to="/"
            replace
            resetScroll={false}
            search={{ branch, year: y.value }}
            className={pillClass(y.value === year)}
          >
            {y.label}
          </Link>
        ))}
      </section>

      <div className="mx-auto mt-5 max-w-xl">
        <label className="relative block">
          <span className="sr-only">Search subjects</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            className={`${inputClass} h-11 pl-9`}
            placeholder="Search subject name or code"
            value={search.q ?? ""}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <h2 className="mt-6 mb-3 text-lg font-bold">
        {branchLabel(branch)} · {yearLabel(year)}
      </h2>

      <div className="min-h-[320px]">
        {showSkeletons ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <SubjectSkeleton key={i} />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className={`${cardClass} p-8 text-center text-sm text-muted-foreground`}>
            {q ? "No subject matches your search." : "No subjects here yet — check back soon."}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((s) => (
              <article key={s.id} className={`${cardClass} flex flex-col gap-3 p-4 transition-shadow hover:shadow-glow`}>
                <Link to="/subject/$slug" params={{ slug: s.slug }} className="grid gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-lg leading-snug font-bold">{s.name}</h3>
                      {s.code && <p className="text-xs text-muted-foreground">{s.code}</p>}
                    </div>
                    {s.upcoming_exam && (
                      <span className="shrink-0">
                        <Tag tone="gold">🔥 Upcoming Exam</Tag>
                      </span>
                    )}
                  </div>
                  <dl className="grid grid-cols-4 gap-1.5 text-center">
                    {RESOURCE_TYPES.map((t) => (
                      <div key={t.key} className="rounded-md bg-background/60 px-1 py-1.5">
                        <dd className="text-base font-bold text-teal">{s.counts[t.key]}</dd>
                        <dt className="truncate text-[10px] text-muted-foreground">{t.plural}</dt>
                      </div>
                    ))}
                  </dl>
                </Link>
                <button
                  type="button"
                  onClick={() => shareOnWhatsApp(`${s.name} notes, PYQs & cheatsheets on GBP Vault`, `/subject/${s.slug}`)}
                  className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-teal hover:underline"
                >
                  <Share2 className="size-3.5" />
                  Share on WhatsApp
                </button>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6 flex justify-center">
        <AdsterraAd unit="banner-320x50" />
      </div>
    </PageShell>
  );
}

/** Compact dark-navy placeholder shown while the first subjects page loads. */
function SubjectSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-[#111E2E] p-4">
      <div className="grid gap-2">
        <div className="h-4 w-3/4 animate-pulse rounded bg-white/10" />
        <div className="h-3 w-1/4 animate-pulse rounded bg-white/5" />
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {RESOURCE_TYPES.map((t) => (
          <div key={t.key} className="h-9 animate-pulse rounded-md bg-white/5" />
        ))}
      </div>
      <div className="h-3 w-28 animate-pulse rounded bg-white/5" />
    </div>
  );
}
