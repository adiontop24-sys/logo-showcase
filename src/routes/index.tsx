import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Search, Share2 } from "lucide-react";

import bg from "@/assets/bg-explore.jpg.asset.json";
import logo from "@/assets/logo.png.asset.json";
import { PageError, PageShell } from "@/components/vault/PageShell";
import { PromoSlot } from "@/components/vault/PromoSlot";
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
  loaderDeps: ({ search }) => resolveExplore(search),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(subjectsQuery(deps.branch, deps.year)),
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
  const { data: subjects } = useSuspenseQuery(subjectsQuery(branch, year));
  const q = (search.q ?? "").trim().toLowerCase();
  const shown = q ? subjects.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(q)) : subjects;

  const setQuery = (value: string) =>
    void navigate({
      to: ".",
      replace: true,
      search: (prev) => {
        const { q: _q, ...rest } = prev;
        return value ? { ...rest, q: value } : rest;
      },
    });

  return (
    <PageShell bg={bg.url}>
      <section className="flex flex-col items-center gap-3 pt-2 pb-6 text-center">
        <img
          src={logo.url}
          alt="GBP Vault crest"
          width={144}
          height={144}
          fetchPriority="high"
          className="size-28 drop-shadow-[0_8px_30px_rgba(0,0,0,0.5)] sm:size-36"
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
            <Link key={b.key} to="/" search={b.key === "common" ? {} : { branch: b.key }} className={pillClass(b.key === branch)}>
              {b.key === "common" && "⭐ "}
              {b.label}
            </Link>
          ))}
        </div>
      </section>

      <section aria-label="Year" className="mt-3 flex flex-wrap justify-center gap-2">
        {YEARS.map((y) =>
          branch === "common" ? (
            <span
              key={y.value}
              aria-disabled={y.value !== 1}
              className={`${pillClass(y.value === 1)} ${y.value === 1 ? "" : "opacity-40"}`}
            >
              {y.label}
            </span>
          ) : (
            <Link key={y.value} to="/" search={{ branch, year: y.value }} className={pillClass(y.value === year)}>
              {y.label}
            </Link>
          ),
        )}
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
        {branchLabel(branch)}
        {branch !== "common" && ` · ${yearLabel(year)}`}
      </h2>

      {shown.length === 0 ? (
        <div className={`${cardClass} p-8 text-center text-sm text-muted-foreground`}>
          {q ? (
            "No subject matches your search."
          ) : branch !== "common" && year === 1 ? (
            <>
              1st year subjects are shared by all branches.{" "}
              <Link to="/" className="text-teal hover:underline">
                Open 1st Year Common
              </Link>
            </>
          ) : (
            "Nothing here yet. Use Submit to share the first notes or papers for this branch and year."
          )}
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

      <div className="mt-6">
        <PromoSlot />
      </div>
    </PageShell>
  );
}
