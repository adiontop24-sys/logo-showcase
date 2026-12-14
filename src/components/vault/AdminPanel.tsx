import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  BRANCHES,
  YEARS,
  adsQuery,
  allSubjectsQuery,
  approveResource,
  branchLabel,
  createSubject,
  deleteResource,
  deleteSubject,
  draftFromResource,
  emptyDraft,
  getFileUrl,
  moderatorResourcesQuery,
  publishResource,
  rejectResource,
  safeUrl,
  setAdsEnabled,
  updateResource,
  updateSubject,
  yearLabel,
  type ModeratorResource,
  type ResourceDraft,
  type Subject,
} from "@/lib/vaultStore";

import { ResourceBadges } from "./ResourceCard";
import { ResourceFields } from "./ResourceFields";
import { Field, Tag, cardClass, inputClass } from "./ui";

const NEW_SUBJECT = "__new";
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

function subjectLine(s: Pick<Subject, "name" | "branch" | "year"> | null) {
  return s ? `${s.name} — ${branchLabel(s.branch)}${s.branch === "common" ? "" : `, ${yearLabel(s.year)}`}` : "Unknown subject";
}

/* ---------- Fast-Publish Uploader ---------- */

export function Uploader() {
  const refresh = useRefresh();
  const { data: subjects = [] } = useQuery(allSubjectsQuery());
  const [branch, setBranch] = useState("common");
  const [year, setYear] = useState(1);
  const [subjectId, setSubjectId] = useState("");
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [draft, setDraft] = useState<ResourceDraft>(emptyDraft);
  const [mode, setMode] = useState<"pdf" | "text">("pdf");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [markdown, setMarkdown] = useState("");

  const effectiveYear = branch === "common" ? 1 : year;
  const options = subjects.filter((s) => s.branch === branch && s.year === effectiveYear);

  const publish = useMutation({
    mutationFn: async () => {
      let id = subjectId;
      if (!id) throw new Error("Choose a subject.");
      if (id === NEW_SUBJECT) {
        id = (await createSubject({ name: newName, code: newCode, branch, year: effectiveYear })).id;
      }
      await publishResource({
        subjectId: id,
        draft,
        file: mode === "pdf" ? file : null,
        markdown: mode === "text" ? markdown : "",
      });
      return id;
    },
    onSuccess: async (id) => {
      toast.success("Published. It's live now.");
      setSubjectId(id);
      setNewName("");
      setNewCode("");
      setFile(null);
      setFileKey((k) => k + 1);
      setMarkdown("");
      setDraft((d) => ({ ...d, title: "" }));
      await refresh();
    },
    onError: (e) => toast.error(errText(e)),
  });

  return (
    <form
      className={`${cardClass} grid gap-4 p-4 sm:p-6`}
      onSubmit={(e) => {
        e.preventDefault();
        publish.mutate();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Branch">
          <select
            className={inputClass}
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value);
              setSubjectId("");
            }}
          >
            {BRANCHES.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Year">
          <select
            className={inputClass}
            value={effectiveYear}
            disabled={branch === "common"}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setSubjectId("");
            }}
          >
            {YEARS.map((y) => (
              <option key={y.value} value={y.value}>
                {y.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Subject">
          <select className={inputClass} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Choose…</option>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value={NEW_SUBJECT}>+ Add new subject</option>
          </select>
        </Field>
      </div>
      {subjectId === NEW_SUBJECT && (
        <div className="grid gap-3 rounded-lg border border-dashed border-border p-3 sm:grid-cols-[2fr_1fr]">
          <Field label="New subject name">
            <input className={inputClass} value={newName} maxLength={120} onChange={(e) => setNewName(e.target.value)} />
          </Field>
          <Field label="Subject code">
            <input className={inputClass} value={newCode} maxLength={30} onChange={(e) => setNewCode(e.target.value)} />
          </Field>
        </div>
      )}

      <ResourceFields draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />

      <div className="grid gap-3">
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={mode === "pdf" ? "default" : "outline"} onClick={() => setMode("pdf")}>
            Upload PDF
          </Button>
          <Button type="button" size="sm" variant={mode === "text" ? "default" : "outline"} onClick={() => setMode("text")}>
            Write content
          </Button>
        </div>
        {mode === "pdf" ? (
          <Field label="PDF file (max 20 MB)">
            <input
              key={fileKey}
              type="file"
              accept="application/pdf,.pdf"
              className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:text-foreground"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
        ) : (
          <Field label="Content (Markdown)">
            <textarea
              className={`${inputClass} h-56 py-2 font-mono`}
              value={markdown}
              maxLength={100000}
              placeholder={"## Heading\n- Key point\n- Formula"}
              onChange={(e) => setMarkdown(e.target.value)}
            />
          </Field>
        )}
      </div>

      <Button type="submit" size="lg" disabled={publish.isPending}>
        {publish.isPending ? "Publishing…" : "Publish now"}
      </Button>
    </form>
  );
}

/* ---------- Shared edit dialog ---------- */

function EditDialog({ resource, onClose }: { resource: ModeratorResource; onClose: () => void }) {
  const refresh = useRefresh();
  const { data: subjects = [] } = useQuery(allSubjectsQuery());
  const [draft, setDraft] = useState<ResourceDraft>(() => draftFromResource(resource));
  const [subjectId, setSubjectId] = useState(resource.subject_id);
  const save = useMutation({
    mutationFn: () => updateResource(resource.id, subjectId, draft),
    onSuccess: async () => {
      toast.success("Saved.");
      await refresh();
      onClose();
    },
    onError: (e) => toast.error(errText(e)),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit details</DialogTitle>
          <DialogDescription>Fix the subject, type and credit before or after publishing.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Subject">
            <select className={inputClass} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {subjectLine(s)}
                </option>
              ))}
            </select>
          </Field>
          <ResourceFields draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResourceRow({ r, pending }: { r: ModeratorResource; pending: boolean }) {
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const run = (fn: () => Promise<void>, done: string) => ({
    mutationFn: fn,
    onSuccess: async () => {
      toast.success(done);
      await refresh();
    },
    onError: (e: unknown) => toast.error(errText(e)),
  });
  const approve = useMutation(run(() => approveResource(r), "Approved and published."));
  const reject = useMutation(run(() => rejectResource(r), "Rejected."));
  const remove = useMutation(run(() => deleteResource(r), "Deleted."));
  const busy = approve.isPending || reject.isPending || remove.isPending;
  const link = safeUrl(r.external_url);

  const preview = async () => {
    const tab = window.open("", "_blank");
    try {
      const url = await getFileUrl(r);
      if (tab) tab.location.href = url;
    } catch (e) {
      tab?.close();
      toast.error(errText(e));
    }
  };

  return (
    <li className={`${cardClass} grid gap-3 p-4`}>
      <div className="grid gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          <Tag>{r.type}</Tag>
          <ResourceBadges r={r} />
        </div>
        <h3 className="font-bold">{r.title}</h3>
        <p className="text-xs text-muted-foreground">{subjectLine(r.subjects)}</p>
        <p className="text-xs text-muted-foreground">
          By <span className="text-teal">{r.composer_name}</span>
          {[r.composer_branch, r.composer_year].filter(Boolean).length > 0 &&
            ` · ${[r.composer_branch, r.composer_year].filter(Boolean).join(", ")}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {r.file_path && (
          <Button size="sm" variant="secondary" onClick={preview}>
            <Eye />
            Preview PDF
          </Button>
        )}
        {link && (
          <Button size="sm" variant="secondary" asChild>
            <a href={link} target="_blank" rel="noopener noreferrer">
              <Eye />
              Open link
            </a>
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
          <Pencil />
          Edit
        </Button>
        {pending ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => approve.mutate()}>
              <Check />
              Approve & Publish
            </Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => reject.mutate()}>
              <X />
              Reject
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="destructive"
            disabled={busy}
            onClick={() => window.confirm(`Delete "${r.title}"? This cannot be undone.`) && remove.mutate()}
          >
            <Trash2 />
            Delete
          </Button>
        )}
      </div>
      {editing && <EditDialog resource={r} onClose={() => setEditing(false)} />}
    </li>
  );
}

/* ---------- Pending Queue ---------- */

export function PendingQueue() {
  const { data, isLoading, error } = useQuery(moderatorResourcesQuery("pending"));
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <p className="text-sm text-destructive">The queue didn't load. Reload the page to try again.</p>;
  if (!data || data.length === 0)
    return <div className={`${cardClass} p-8 text-center text-sm text-muted-foreground`}>No submissions waiting for review.</div>;
  return (
    <ul className="grid gap-3">
      {data.map((r) => (
        <ResourceRow key={r.id} r={r} pending />
      ))}
    </ul>
  );
}

/* ---------- Manage Subjects & Content ---------- */

export function Manage() {
  const refresh = useRefresh();
  const { data: ads = false } = useQuery(adsQuery());
  const { data: subjects = [] } = useQuery(allSubjectsQuery());
  const { data: resources = [] } = useQuery(moderatorResourcesQuery("approved"));
  const [filter, setFilter] = useState("");
  const act = useMutation({
    mutationFn: (fn: () => Promise<void>) => fn(),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(errText(e)),
  });
  const shown = filter ? resources.filter((r) => r.subject_id === filter) : resources;

  return (
    <div className="grid gap-6">
      <label className={`${cardClass} flex items-center justify-between gap-3 p-4`}>
        <span>
          <span className="block font-semibold">Show sponsor slots</span>
          <span className="block text-xs text-muted-foreground">A 320 × 50 strip on phones and a 300 × 250 box on larger screens.</span>
        </span>
        <Switch checked={ads} disabled={act.isPending} onCheckedChange={(v) => act.mutate(() => setAdsEnabled(v))} />
      </label>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">Subjects</h2>
        <ul className="grid gap-2">
          {subjects.map((s) => (
            <li key={s.id} className={`${cardClass} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3`}>
              <div className="min-w-0">
                <p className="truncate font-semibold">{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[s.code, branchLabel(s.branch), s.branch === "common" ? "" : yearLabel(s.year)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  🔥 Upcoming Exam
                  <Switch
                    checked={s.upcoming_exam}
                    aria-label={`Upcoming exam for ${s.name}`}
                    onCheckedChange={(v) => act.mutate(() => updateSubject(s.id, { upcoming_exam: v }))}
                  />
                </label>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${s.name}`}
                  className="text-destructive"
                  onClick={() =>
                    window.confirm(`Delete ${s.name} and everything in it? This cannot be undone.`) &&
                    act.mutate(() => deleteSubject(s.id))
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-2">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-end">
          <h2 className="text-lg font-bold">Published content ({shown.length})</h2>
          <Field label="Filter by subject">
            <select className={inputClass} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((r) => (
            <ResourceRow key={r.id} r={r} pending={false} />
          ))}
        </ul>
      </section>
    </div>
  );
}
