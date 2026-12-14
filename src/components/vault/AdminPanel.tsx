import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  BRANCHES,
  MODERATOR_MAX_FILE_BYTES,
  YEARS,
  adsQuery,
  allSubjectsQuery,
  approvePendingGroup,
  branchLabel,
  branchesLabel,
  createSubjects,
  deleteResource,
  deleteSubject,
  draftFromResource,
  emptyDraft,
  fileUploadError,
  formatFileSize,
  getFileUrl,
  groupPendingRows,
  isImageResource,
  moderatorResourcesQuery,
  pendingPreviewUrl,
  pendingResourcesQuery,
  publishResource,
  rejectPendingGroup,
  safeUrl,
  setAdsEnabled,
  subjectLabel,
  updateResource,
  updateSubject,
  yearLabel,
  type ModeratorResource,
  type PendingGroup,
  type PendingResource,
  type ResourceDraft,
  type Subject,
} from "@/lib/vaultStore";

import { FileDropzone } from "./FileDropzone";
import { ResourceBadges } from "./ResourceCard";
import { ResourceFields } from "./ResourceFields";
import { FilePreview } from "./FilePreview";
import { Field, Tag, cardClass, inputClass, pillClass } from "./ui";

const NEW_SUBJECT = "__new";
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

function subjectLine(s: Pick<Subject, "name" | "branches" | "year"> | null) {
  return s ? subjectLabel(s) : "Unknown subject";
}

/* ---------- Monetization & Ads Control ---------- */

/** Master switch for every Adsterra unit; off at launch until a moderator flips it on. */
export function AdsControl() {
  const refresh = useRefresh();
  const { data: ads = false } = useQuery(adsQuery());
  const act = useMutation({
    mutationFn: (enabled: boolean) => setAdsEnabled(enabled),
    onSuccess: (_data, enabled) => {
      refresh();
      toast.success(
        enabled
          ? "Ads are live — all 5 Adsterra units are active."
          : "Ads stopped — the site is 100% ad-free.",
      );
    },
    onError: (e) => toast.error(errText(e)),
  });

  return (
    <section
      aria-label="Monetization and ads control"
      className={`${cardClass} grid gap-3 border-primary/40 bg-gradient-to-br from-primary/10 to-transparent p-4`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold text-primary">
          Monetization &amp; Ads Control
        </h2>
        <span
          role="status"
          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${
            ads ? "bg-teal/20 text-teal" : "bg-secondary text-muted-foreground"
          }`}
        >
          {ads ? "LIVE — All 5 Adsterra units active" : "PAUSED — Site is 100% ad-free"}
        </span>
      </div>
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-semibold">{ads ? "Stop All Ads" : "Enable All Ads"}</span>
          <span className="block text-xs text-muted-foreground">
            Master switch for all 5 Adsterra units — banners, native, social bar and the sponsor
            link. Off by default.
          </span>
        </span>
        <Switch
          checked={ads}
          disabled={act.isPending}
          aria-label="Master ads switch"
          onCheckedChange={(v) => act.mutate(v)}
        />
      </label>
    </section>
  );
}

/* ---------- Fast-Publish Uploader ---------- */

export function Uploader() {
  const refresh = useRefresh();
  const { data: subjects = [] } = useQuery(allSubjectsQuery());
  const [branches, setBranches] = useState<string[]>(["cse"]);
  const [year, setYear] = useState(1);
  const [subjectId, setSubjectId] = useState("");
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [draft, setDraft] = useState<ResourceDraft>(emptyDraft);
  const [mode, setMode] = useState<"pdf" | "text">("pdf");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [markdown, setMarkdown] = useState("");

  const options = subjects.filter(
    (s) => s.year === year && s.branches.some((b) => branches.includes(b)),
  );
  const toggleBranch = (key: string, on: boolean) => {
    setBranches((list) => (on ? [...list, key] : list.filter((b) => b !== key)));
    setSubjectId("");
  };

  // One gate for every path a file can arrive by: picked, dropped or pasted.
  const handleIncomingFile = (next: File | null | undefined) => {
    if (!next) return;
    const problem = fileUploadError(next, MODERATOR_MAX_FILE_BYTES);
    if (problem) {
      toast.error(problem);
      return;
    }
    setFile(next);
  };

  const publish = useMutation({
    mutationFn: async () => {
      if (!subjectId) throw new Error("Choose a subject.");
      // A new subject fans out into one row per ticked branch; the file itself
      // is stored once and shared, so branches never duplicate the upload.
      const ids =
        subjectId === NEW_SUBJECT
          ? (await createSubjects({ name: newName, code: newCode, branches, year })).map(
              (s) => s.id,
            )
          : [subjectId];
      await publishResource({
        subjectIds: ids,
        draft,
        file: mode === "pdf" ? file : null,
        markdown: mode === "text" ? markdown : "",
      });
      return ids;
    },
    onSuccess: async (ids) => {
      toast.success(
        ids.length > 1
          ? `Published to ${ids.length} branches. It's live now.`
          : "Published. It's live now.",
      );
      setSubjectId(ids[0] ?? "");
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
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm text-muted-foreground">
          Branches (tick every branch that shares this subject)
        </legend>
        <div className="flex flex-wrap gap-2">
          {BRANCHES.map((b) => {
            const on = branches.includes(b.key);
            return (
              <label key={b.key} className={`${pillClass(on)} cursor-pointer gap-2`}>
                <input
                  type="checkbox"
                  className="size-3.5 accent-current"
                  checked={on}
                  onChange={(e) => toggleBranch(b.key, e.target.checked)}
                />
                {b.label}
              </label>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          The subject and what you publish will be listed under every ticked branch.
        </p>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Year">
          <select
            className={inputClass}
            value={year}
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
        <Field label="Subject (required)">
          <select
            className={inputClass}
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
          >
            <option value="">Choose…</option>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {subjectLabel(s)}
                {s.code ? ` · ${s.code}` : ""}
              </option>
            ))}
            <option value={NEW_SUBJECT}>+ Add new subject</option>
          </select>
        </Field>
      </div>
      {subjectId === NEW_SUBJECT && (
        <div className="grid gap-3 rounded-lg border border-dashed border-border p-3 sm:grid-cols-[2fr_1fr]">
          <Field label="New subject name">
            <input
              className={inputClass}
              value={newName}
              maxLength={120}
              onChange={(e) => setNewName(e.target.value)}
            />
          </Field>
          <Field label="Subject code">
            <input
              className={inputClass}
              value={newCode}
              maxLength={30}
              onChange={(e) => setNewCode(e.target.value)}
            />
          </Field>
        </div>
      )}

      <ResourceFields draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />

      <div className="grid gap-3">
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={mode === "pdf" ? "default" : "outline"} onClick={() => setMode("pdf")}>
            Upload file
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "text" ? "default" : "outline"}
            onClick={() => setMode("text")}
          >
            Write content
          </Button>
        </div>
        {mode === "pdf" ? (
          <Field label="File (PDF or Image: PNG/JPG) (max 20 MB)">
            <FileDropzone onFile={handleIncomingFile} disabled={publish.isPending}>
              <input
                key={fileKey}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:text-foreground"
                onChange={(e) => handleIncomingFile(e.target.files?.[0])}
              />
            </FileDropzone>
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
          <DialogDescription>
            Fix the subject, type and credit before or after publishing.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Subject">
            <select
              className={inputClass}
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {subjectLine(s)}
                </option>
              ))}
            </select>
          </Field>
          <ResourceFields
            draft={draft}
            onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          />
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResourceRow({ r }: { r: ModeratorResource }) {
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
  const remove = useMutation(run(() => deleteResource(r), "Deleted."));
  const busy = remove.isPending;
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
            Preview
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
        <Button
          size="sm"
          variant="destructive"
          disabled={busy}
          onClick={() =>
            window.confirm(`Delete "${r.title}"? This cannot be undone.`) && remove.mutate()
          }
        >
          <Trash2 />
          Delete
        </Button>
      </div>
      {editing && <EditDialog resource={r} onClose={() => setEditing(false)} />}
    </li>
  );
}

/* ---------- Manage Subjects & Content ---------- */

export function Manage() {
  const refresh = useRefresh();
  const { data: subjects = [] } = useQuery(allSubjectsQuery());
  const { data: resources = [] } = useQuery(moderatorResourcesQuery());
  const [filter, setFilter] = useState("");
  const act = useMutation({
    mutationFn: (fn: () => Promise<void>) => fn(),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(errText(e)),
  });
  const shown = filter ? resources.filter((r) => r.subject_id === filter) : resources;

  return (
    <div className="grid gap-6">
      <section className="grid gap-2">
        <h2 className="text-lg font-bold">Subjects</h2>
        <ul className="grid gap-2">
          {subjects.map((s) => (
            <li
              key={s.id}
              className={`${cardClass} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3`}
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[s.code, branchesLabel(s.branches), yearLabel(s.year)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  🔥 Upcoming Exam
                  <Switch
                    checked={s.upcoming_exam}
                    aria-label={`Upcoming exam for ${s.name}`}
                    onCheckedChange={(v) =>
                      act.mutate(() => updateSubject(s.id, { upcoming_exam: v }))
                    }
                  />
                </label>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${s.name}`}
                  className="text-destructive"
                  onClick={() =>
                    window.confirm(
                      `Delete ${s.name} and everything in it? This cannot be undone.`,
                    ) && act.mutate(() => deleteSubject(s.id))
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
            <select
              className={inputClass}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {subjectLabel(s)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((r) => (
            <ResourceRow key={r.id} r={r} />
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ---------- Pending submissions (student contributions awaiting review) ---------- */

function PendingRow({ group, onApprove }: { group: PendingGroup; onApprove: () => void }) {
  const refresh = useRefresh();
  const r = group.primary;
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const reject = useMutation({
    mutationFn: () => rejectPendingGroup(group.rows),
    onSuccess: async () => {
      toast.success("Submission rejected.");
      await refresh();
    },
    onError: (e) => toast.error(errText(e)),
  });

  const preview = async () => {
    if (!r.file_path) return;
    setPreviewOpen(true);
    setPreviewUrl(null);
    try {
      setPreviewUrl(await pendingPreviewUrl(r.file_path));
    } catch (e) {
      setPreviewOpen(false);
      toast.error(errText(e));
    }
  };

  const contributor = [r.composer_branch, r.composer_year].filter(Boolean).join(", ");

  return (
    <li className={`${cardClass} grid gap-3 p-4`}>
      <div className="grid gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          <Tag tone="gold">Pending</Tag>
          {group.rows.some((row) => row.subjects?.status === "pending") && (
            <Tag tone="teal">New Subject Request</Tag>
          )}
          {group.branches.length > 1 && <Tag tone="green">{group.branches.length} branches</Tag>}
          <ResourceBadges r={r} />
        </div>
        <h3 className="font-bold">{r.title}</h3>
        <p className="text-xs text-muted-foreground">{subjectLine(r.subjects)}</p>
        <p className="text-xs text-muted-foreground">
          Branches:{" "}
          {group.branches.length > 0 ? group.branches.map((b) => branchLabel(b)).join(", ") : "—"}
        </p>
        <p className="text-xs text-muted-foreground">
          By <span className="text-teal">{r.composer_name}</span>
          {contributor && ` · ${contributor}`}
        </p>
        {r.composer_social && (
          <p className="truncate text-xs text-muted-foreground">{r.composer_social}</p>
        )}
        <p className="text-xs text-muted-foreground">
          File size: {formatFileSize(r.file_size_bytes) ?? "—"}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {r.file_path && (
          <Button size="sm" variant="secondary" onClick={preview}>
            <Eye />
            Preview
          </Button>
        )}
        <Button size="sm" onClick={onApprove}>
          <Check />
          Approve &amp; Publish
        </Button>
        <Button
          size="sm"
          variant="destructive"
          disabled={reject.isPending}
          onClick={() =>
            window.confirm(
              `Reject "${r.title}"? It will be removed from every branch it was submitted to.`,
            ) && reject.mutate()
          }
        >
          <X />
          Reject
        </Button>
      </div>
      <Dialog
        open={previewOpen}
        onOpenChange={(open) => {
          setPreviewOpen(open);
          if (!open) setPreviewUrl(null);
        }}
      >
        <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{r.title}</DialogTitle>
            <DialogDescription>Preview the submitted file before approving.</DialogDescription>
          </DialogHeader>
          {previewUrl ? (
            <FilePreview src={previewUrl} title={r.title} isImage={isImageResource(r)} />
          ) : (
            <p className="text-sm text-muted-foreground">Preparing preview…</p>
          )}
        </DialogContent>
      </Dialog>
    </li>
  );
}

function ApproveDialog({ group, onClose }: { group: PendingGroup; onClose: () => void }) {
  const refresh = useRefresh();
  const primary = group.primary;
  const year = primary.subjects?.year ?? 1;
  const [draft, setDraft] = useState<ResourceDraft>(() => draftFromResource(primary));
  const [branches, setBranches] = useState<string[]>(() =>
    group.branches.length > 0 ? group.branches : [primary.subjects?.branches?.[0] ?? BRANCHES[0].key],
  );
  const toggleBranch = (key: string) =>
    setBranches((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  const approve = useMutation({
    mutationFn: () => approvePendingGroup({ rows: group.rows, branches, draft, year }),
    onSuccess: async () => {
      toast.success("Approved and published.");
      await refresh();
      onClose();
    },
    onError: (e) => toast.error(errText(e)),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Approve &amp; publish</DialogTitle>
          <DialogDescription>
            Adjust the details and the branches, then publish. One copy of the file goes live under
            every selected branch.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            approve.mutate();
          }}
        >
          <div className="grid gap-1.5">
            <span className="text-sm text-muted-foreground">Publish to branches</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Publish to branches">
              {BRANCHES.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  className={pillClass(branches.includes(b.key))}
                  aria-pressed={branches.includes(b.key)}
                  onClick={() => toggleBranch(b.key)}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Each selected branch gets its own subject entry for the same upload.
            </p>
          </div>
          <ResourceFields
            draft={draft}
            onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          />
          <Button type="submit" disabled={approve.isPending || branches.length === 0}>
            {approve.isPending ? "Publishing…" : "Approve & Publish"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The review queue at the top of /admin: every student upload waiting on a decision. */
export function Pending() {
  const { data: pending = [] } = useQuery(pendingResourcesQuery());
  const groups = groupPendingRows(pending);
  const [approving, setApproving] = useState<PendingGroup | null>(null);
  return (
    <div className="grid gap-6">
      <section className="grid gap-2">
        <h2 className="text-lg font-bold">Pending submissions ({groups.length})</h2>
        {groups.length === 0 ? (
          <div className={`${cardClass} p-6 text-center text-sm text-muted-foreground`}>
            Nothing waiting for review. New student uploads land here.
          </div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {groups.map((g) => (
              <PendingRow key={g.key} group={g} onApprove={() => setApproving(g)} />
            ))}
          </ul>
        )}
      </section>
      {approving && <ApproveDialog group={approving} onClose={() => setApproving(null)} />}
    </div>
  );
}
