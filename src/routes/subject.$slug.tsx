import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ChevronLeft, Share2 } from "lucide-react";

import bg from "@/assets/bg-study.jpg.asset.json";
import { PageError, PageShell } from "@/components/vault/PageShell";
import { PromoSlot } from "@/components/vault/PromoSlot";
import {
  ComposerCredit,
  Markdown,
  ResourceActions,
  ResourceCard,
  shareOnWhatsApp,
} from "@/components/vault/ResourceCard";
import { Tag, cardClass, pillClass } from "@/components/vault/ui";
import { Button } from "@/components/ui/button";
import {
  ASSIGNMENT_LABELS,
  PYQ_YEARS,
  RESOURCE_TYPES,
  branchLabel,
  isResourceType,
  subjectHubQuery,
  yearLabel,
  type Resource,
  type ResourceType,
} from "@/lib/vaultStore";

type HubSearch = { tab?: string; exam?: string; yr?: number };

export const Route = createFileRoute("/subject/$slug")({
  validateSearch: (search: Record<string, unknown>): HubSearch => {
    const out: HubSearch = {};
    if (typeof search["tab"] === "string") out.tab = search["tab"];
    if (typeof search["exam"] === "string") out.exam = search["exam"];
    const yr = Number(search["yr"]);
    if (Number.isInteger(yr) && yr > 0) out.yr = yr;
    return out;
  },
  loader: async ({ context, params }) => {
    const hub = await context.queryClient.ensureQueryData(subjectHubQuery(params.slug));
    if (!hub) throw notFound();
    return { name: hub.subject.name, code: hub.subject.code };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Subject — GBP Vault" }, { name: "robots", content: "noindex" }] };
    const title = `${loaderData.name} — Notes, PYQs & Cheatsheets | GBP Vault`;
    const description = `Unit notes, CT and end-sem PYQs, assignments and a last-night cheatsheet for ${loaderData.name}${loaderData.code ? ` (${loaderData.code})` : ""}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: SubjectHub,
  errorComponent: () => <PageError message="This subject didn't load" />,
  notFoundComponent: () => <PageError message="Subject not found" />,
});

function Empty({ what }: { what: string }) {
  return (
    <div className={`${cardClass} p-8 text-center text-sm text-muted-foreground`}>
      No {what} yet. Have some? Use Submit at the top to share them.
    </div>
  );
}

function SubjectHub() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const { data: hub } = useSuspenseQuery(subjectHubQuery(slug));
  if (!hub) return null;
  const { subject, resources } = hub;
  const tab: ResourceType = isResourceType(search.tab) ? search.tab : "notes";
  const of = (type: ResourceType) => resources.filter((r) => r.type === type);
  const ref = { slug: subject.slug, name: subject.name };

  return (
    <PageShell bg={bg.url}>
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-teal">
        <ChevronLeft className="size-4" />
        All subjects
      </Link>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold sm:text-4xl">{subject.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {subject.code && <span>{subject.code}</span>}
            <span>
              {branchLabel(subject.branch)}
              {subject.branch !== "common" && ` · ${yearLabel(subject.year)}`}
            </span>
            {subject.upcoming_exam && <Tag tone="gold">🔥 Upcoming Exam</Tag>}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 text-teal"
          onClick={() => shareOnWhatsApp(`${subject.name} notes, PYQs & cheatsheets on GBP Vault`, `/subject/${subject.slug}`)}
        >
          <Share2 />
          <span className="hidden sm:inline">Share on WhatsApp</span>
          <span className="sm:hidden">Share</span>
        </Button>
      </div>

      <nav aria-label="Resource type" className="-mx-4 mt-5 overflow-x-auto border-b border-border px-4">
        <div className="flex gap-1">
          {RESOURCE_TYPES.map((t) => (
            <Link
              key={t.key}
              to="/subject/$slug"
              params={{ slug }}
              search={{ tab: t.key }}
              aria-current={tab === t.key ? "page" : undefined}
              className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                tab === t.key ? "border-teal text-teal" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.key === "cheatsheet" ? "Cheatsheet" : t.plural}
              <span className="ml-1.5 text-xs opacity-70">{of(t.key).length}</span>
            </Link>
          ))}
        </div>
      </nav>

      <div className="mt-5 grid gap-4">
        {tab === "notes" && <NotesTab items={of("notes")} subject={ref} />}
        {tab === "pyq" && <PyqTab items={of("pyq")} subject={ref} slug={slug} exam={search.exam} yr={search.yr} />}
        {tab === "assignment" && <AssignmentsTab items={of("assignment")} subject={ref} />}
        {tab === "cheatsheet" && <CheatsheetTab items={of("cheatsheet")} subject={ref} />}
      </div>

      <div className="mt-6">
        <PromoSlot />
      </div>
    </PageShell>
  );
}

type TabProps = { items: Resource[]; subject: { slug: string; name: string } };

function NotesTab({ items, subject }: TabProps) {
  if (items.length === 0) return <Empty what="notes" />;
  return (
    <>
      {[1, 2, 3, 4, 5].map((unit) => {
        const unitItems = items.filter((r) => (r.unit ?? 1) === unit);
        return (
          <section key={unit} className="grid gap-2">
            <h2 className="text-sm font-bold tracking-wide text-primary">UNIT {unit}</h2>
            {unitItems.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                No notes for this unit yet.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {unitItems.map((r) => (
                  <ResourceCard key={r.id} r={r} subject={subject} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

function PyqTab({ items, subject, slug, exam, yr }: TabProps & { slug: string; exam: string | undefined; yr: number | undefined }) {
  const examFilter = exam === "CT" || exam === "Sem" ? exam : undefined;
  const shown = items
    .filter((r) => (!examFilter || r.exam_type === examFilter) && (!yr || r.exam_year === yr))
    .sort((a, b) => (b.exam_year ?? 0) - (a.exam_year ?? 0));
  const link = (next: { exam?: string; yr?: number }) => ({
    tab: "pyq",
    ...(next.exam ? { exam: next.exam } : {}),
    ...(next.yr ? { yr: next.yr } : {}),
  });
  const keep = { ...(examFilter ? { exam: examFilter } : {}), ...(yr ? { yr } : {}) };

  return (
    <>
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2" aria-label="Exam">
          {[
            { key: undefined, label: "All" },
            { key: "CT", label: "CT (Mid-Sem)" },
            { key: "Sem", label: "Sem (End-Sem)" },
          ].map((e) => {
            const { exam: _e, ...rest } = keep;
            return (
              <Link
                key={e.label}
                to="/subject/$slug"
                params={{ slug }}
                search={link(e.key ? { ...rest, exam: e.key } : rest)}
                className={pillClass(examFilter === e.key)}
              >
                {e.label}
              </Link>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Exam year">
          {[undefined, ...PYQ_YEARS].map((y) => {
            const { yr: _y, ...rest } = keep;
            return (
              <Link
                key={y ?? "all"}
                to="/subject/$slug"
                params={{ slug }}
                search={link(y ? { ...rest, yr: y } : rest)}
                className={pillClass(yr === y)}
              >
                {y ?? "All years"}
              </Link>
            );
          })}
        </div>
      </div>
      {shown.length === 0 ? (
        <Empty what={items.length === 0 ? "PYQs" : "PYQs for this filter"} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((r) => (
            <ResourceCard key={r.id} r={r} subject={subject} />
          ))}
        </div>
      )}
    </>
  );
}

function AssignmentsTab({ items, subject }: TabProps) {
  if (items.length === 0) return <Empty what="assignments" />;
  const order = (r: Resource) => {
    const i = ASSIGNMENT_LABELS.indexOf(r.assignment_label ?? "");
    return i === -1 ? ASSIGNMENT_LABELS.length : i;
  };
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {[...items]
        .sort((a, b) => order(a) - order(b))
        .map((r) => (
          <ResourceCard key={r.id} r={r} subject={subject} />
        ))}
    </div>
  );
}

function CheatsheetTab({ items, subject }: TabProps) {
  if (items.length === 0) return <Empty what="cheatsheet" />;
  return (
    <>
      {items.map((r) => (
        <article key={r.id} className={`${cardClass} grid gap-4 p-4 sm:p-6`}>
          <div className="grid gap-1.5">
            <div>
              <Tag tone="gold">Last-night revision</Tag>
            </div>
            <h2 className="text-xl font-bold">{r.title}</h2>
            <ComposerCredit r={r} />
          </div>
          <ResourceActions
            r={r}
            subject={subject}
            downloadLabel="Download Printable Cheatsheet PDF"
            prominent
            hideView={Boolean(r.content_md)}
          />
          {r.content_md && (
            <div className="rounded-lg border border-border bg-background/50 p-4">
              <Markdown>{r.content_md}</Markdown>
            </div>
          )}
        </article>
      ))}
    </>
  );
}
