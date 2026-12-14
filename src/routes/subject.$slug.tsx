import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ChevronLeft, Share2, Upload } from "lucide-react";
import { Fragment, useState } from "react";

import bg from "@/assets/bg-study.jpg.asset.json";
import { AdsterraAd } from "@/components/AdsterraAd";
import { ContributeDialog } from "@/components/vault/ContributeDialog";
import { PageError, PageShell } from "@/components/vault/PageShell";
import {
  ComposerCredit,
  Markdown,
  ResourceActions,
  ResourceBadges,
  ResourceCard,
  shareOnWhatsApp,
  type ResourceSubject,
} from "@/components/vault/ResourceCard";
import { Tag, cardClass, pillClass } from "@/components/vault/ui";
import { Button } from "@/components/ui/button";
import {
  ASSIGNMENT_LABELS,
  EXAM_TYPE_PRESETS,
  PYQ_YEARS,
  RESOURCE_TYPES,
  branchesLabel,
  formatExamType,
  formatUnit,
  isResourceType,
  subjectHubQuery,
  yearLabel,
  type Resource,
  type ResourceType,
} from "@/lib/vaultStore";

type HubSearch = { tab?: string; exam?: string; yr?: number; session?: string; examType?: string; solved?: boolean };

export const Route = createFileRoute("/subject/$slug")({
  validateSearch: (search: Record<string, unknown>): HubSearch => {
    const out: HubSearch = {};
    if (typeof search["tab"] === "string") out.tab = search["tab"];
    if (typeof search["exam"] === "string") out.exam = search["exam"];
    const yr = Number(search["yr"]);
    if (Number.isInteger(yr) && yr > 0) out.yr = yr;
    if (typeof search["session"] === "string" && search["session"].trim().length <= 40) {
      out.session = search["session"].trim();
    }
    if (typeof search["examType"] === "string" && search["examType"].trim().length <= 40) {
      out.examType = search["examType"].trim();
    }
    if (search["solved"] === true || search["solved"] === "true" || search["solved"] === "1") out.solved = true;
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

function Empty({ filtered = false }: { filtered?: boolean }) {
  return (
    <div className={`${cardClass} p-8 text-center text-sm text-muted-foreground`}>
      {filtered ? "Nothing matches this filter." : "No uploads yet — check back soon"}
    </div>
  );
}

function SubjectHub() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const { data: hub } = useSuspenseQuery(subjectHubQuery(slug));
  const [contributeOpen, setContributeOpen] = useState(false);
  if (!hub) return null;
  const { subject, resources } = hub;
  const tab: ResourceType = isResourceType(search.tab) ? search.tab : "notes";
  const sessions = [...new Set(resources.map((r) => r.session?.trim()).filter((session): session is string => Boolean(session)))]
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true, sensitivity: "base" }));
  const sessionFilter = sessions.includes(search.session ?? "") ? search.session : undefined;
  const examTypeFilter = EXAM_TYPE_PRESETS.some((examType) => examType === search.examType) ? search.examType : undefined;
  const solvedOnly = search.solved === true;
  const filterActive = Boolean(sessionFilter || examTypeFilter || solvedOnly);
  const filteredResources = resources.filter((resource) => {
    if (sessionFilter && resource.session?.trim() !== sessionFilter) return false;
    if (examTypeFilter && formatExamType(resource.exam_type) !== examTypeFilter) return false;
    if (solvedOnly && !(resource.is_solved ?? resource.solved ?? false)) return false;
    return true;
  });
  const of = (type: ResourceType) => filteredResources.filter((r) => r.type === type);
  const ref: ResourceSubject = {
    slug: subject.slug,
    name: subject.name,
    code: subject.code,
    branches: subject.branches,
    year: subject.year,
  };
  const currentPyqFilters = tab === "pyq"
    ? { ...(search.exam ? { exam: search.exam } : {}), ...(search.yr ? { yr: search.yr } : {}) }
    : {};
  const currentMetadataFilters = {
    ...(sessionFilter ? { session: sessionFilter } : {}),
    ...(examTypeFilter ? { examType: examTypeFilter } : {}),
    ...(solvedOnly ? { solved: true } : {}),
  };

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
              {branchesLabel(subject.branches)} · {yearLabel(subject.year)}
            </span>
            {subject.upcoming_exam && <Tag tone="gold">🔥 Upcoming Exam</Tag>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            className="text-teal"
            onClick={() => shareOnWhatsApp(`${subject.name} notes, PYQs & cheatsheets on GBP Vault`, `/subject/${subject.slug}`)}
          >
            <Share2 />
            <span className="hidden sm:inline">Share on WhatsApp</span>
            <span className="sm:hidden">Share</span>
          </Button>
          <Button size="sm" onClick={() => setContributeOpen(true)}>
            <Upload />
            <span className="hidden sm:inline">Contribute PDF</span>
            <span className="sm:hidden">Upload</span>
          </Button>
        </div>
      </div>

      <nav aria-label="Resource type" className="-mx-4 mt-5 overflow-x-auto border-b border-border px-4">
        <div className="flex gap-1">
          {RESOURCE_TYPES.map((t) => (
            <Link
              key={t.key}
              to="/subject/$slug"
              params={{ slug }}
              search={{
                tab: t.key,
                ...currentMetadataFilters,
                ...(t.key === "pyq" ? currentPyqFilters : {}),
              }}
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

      <div className="mt-4 grid gap-3 rounded-xl border border-border bg-card/60 p-3">
        {sessions.length > 0 && (
          <nav aria-label="Session / year filter" className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold text-muted-foreground">Session</span>
            {[undefined, ...sessions].map((session) => (
              <Link
                key={session ?? "all-sessions"}
                to="/subject/$slug"
                params={{ slug }}
                search={{
                  tab,
                  ...(session ? { session } : {}),
                  ...(examTypeFilter ? { examType: examTypeFilter } : {}),
                  ...(solvedOnly ? { solved: true } : {}),
                  ...currentPyqFilters,
                }}
                className={pillClass(sessionFilter === session)}
              >
                {session ?? "All Sessions"}
              </Link>
            ))}
          </nav>
        )}
        <nav aria-label="Exam type filter" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold text-muted-foreground">Exam Type</span>
          {[undefined, ...EXAM_TYPE_PRESETS].map((examType) => (
            <Link
              key={examType ?? "all-types"}
              to="/subject/$slug"
              params={{ slug }}
              search={{
                tab,
                ...(sessionFilter ? { session: sessionFilter } : {}),
                ...(examType ? { examType } : {}),
                ...(solvedOnly ? { solved: true } : {}),
                ...currentPyqFilters,
              }}
              className={pillClass(examTypeFilter === examType)}
            >
              {examType ?? "All Types"}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold text-muted-foreground">Solutions</span>
          <Link
            to="/subject/$slug"
            params={{ slug }}
            search={{
              tab,
              ...(sessionFilter ? { session: sessionFilter } : {}),
              ...(examTypeFilter ? { examType: examTypeFilter } : {}),
              ...currentPyqFilters,
              ...(!solvedOnly ? { solved: true } : {}),
            }}
            className={pillClass(solvedOnly)}
            aria-pressed={solvedOnly}
          >
            Solved Only
          </Link>
        </div>
      </div>

      <div className="mt-5 grid gap-4">
        {tab === "notes" && <NotesTab items={of("notes")} subject={ref} filtered={filterActive} />}
        {tab === "pyq" && (
          <PyqTab
            items={of("pyq")}
            subject={ref}
            slug={slug}
            exam={search.exam}
            yr={search.yr}
            session={sessionFilter}
            examType={examTypeFilter}
            solvedOnly={solvedOnly}
            filtered={filterActive}
          />
        )}
        {tab === "assignment" && <AssignmentsTab items={of("assignment")} subject={ref} filtered={filterActive} />}
        {tab === "cheatsheet" && <CheatsheetTab items={of("cheatsheet")} subject={ref} filtered={filterActive} />}
      </div>

      <div className="mt-6 flex justify-center">
        <AdsterraAd unit="banner-320x50" />
      </div>

      <ContributeDialog open={contributeOpen} onOpenChange={setContributeOpen} defaultSubjectId={subject.id} />
    </PageShell>
  );
}

type TabProps = { items: Resource[]; subject: ResourceSubject; filtered?: boolean };

function NotesTab({ items, subject, filtered = false }: TabProps) {
  if (items.length === 0) return <Empty filtered={filtered} />;
  return (
    <>
      {["All Units", "Unit 1", "Unit 2", "Unit 3", "Unit 4", "Unit 5"].map((unit) => {
        const unitItems = items.filter((r) => (formatUnit(r.unit) ?? "Unit 1") === unit);
        return (
          <Fragment key={unit}>
            <section className="grid gap-2">
              <h2 className="text-sm font-bold tracking-wide text-primary">{unit.toUpperCase()}</h2>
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
            {/* Native banner sits between the unit lists, never over the content. */}
            {unit === "Unit 2" && <AdsterraAd unit="native" className="my-2" />}
          </Fragment>
        );
      })}
    </>
  );
}

function PyqTab({
  items,
  subject,
  slug,
  exam,
  yr,
  session,
  examType,
  solvedOnly,
  filtered = false,
}: TabProps & {
  slug: string;
  exam: string | undefined;
  yr: number | undefined;
  session: string | undefined;
  examType: string | undefined;
  solvedOnly: boolean;
}) {
  const examFilter = exam === "CT" || exam === "Sem" ? exam : undefined;
  const shown = items
    .filter((r) => {
      const type = formatExamType(r.exam_type);
      const matchesLegacyExam =
        !examFilter ||
        (examFilter === "CT" ? type === "Mid-Sem" || type === "CT-1" || type === "CT-2" : type === "End-Sem");
      return matchesLegacyExam && (!yr || r.exam_year === yr);
    })
    .sort((a, b) => (b.exam_year ?? 0) - (a.exam_year ?? 0));
  const link = (next: { exam?: string; yr?: number }) => ({
    tab: "pyq",
    ...(session ? { session } : {}),
    ...(examType ? { examType } : {}),
    ...(solvedOnly ? { solved: true } : {}),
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
        <Empty filtered={filtered || items.length > 0 || Boolean(examFilter || yr)} />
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

function AssignmentsTab({ items, subject, filtered = false }: TabProps) {
  if (items.length === 0) return <Empty filtered={filtered} />;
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

function CheatsheetTab({ items, subject, filtered = false }: TabProps) {
  if (items.length === 0) return <Empty filtered={filtered} />;
  return (
    <>
      {items.map((r) => (
        <article key={r.id} className={`${cardClass} grid gap-4 p-4 sm:p-6`}>
          <div className="grid gap-1.5">
            <ResourceBadges r={r} />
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
            hideView={Boolean(r.content_md && !r.file_path)}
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
