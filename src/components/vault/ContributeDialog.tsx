import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  BRANCHES,
  CONTRIBUTION_RECEIVED,
  DEFAULT_BRANCH,
  DEFAULT_YEAR,
  EXAM_SESSION_PRESETS,
  EXAM_TYPE_PRESETS,
  RESOURCE_TYPES,
  SUBMISSION_MAX_FILE_BYTES,
  UNIT_PRESETS,
  YEARS,
  allSubjectsQuery,
  emptyDraft,
  fileUploadError,
  subjectLabel,
  submitForReview,
  type ResourceDraft,
  type ResourceType,
} from "@/lib/vaultStore";

import { FileDropzone } from "./FileDropzone";
import { Field, inputClass, pillClass } from "./ui";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
/** Sentinel for the "add a new subject" choice in the Subject dropdown. */
const NEW_SUBJECT = "__new";

/** Any visitor can send a PDF for review; it stays hidden until a moderator approves it. */
export function ContributeDialog({
  open,
  onOpenChange,
  defaultSubjectId,
  defaultBranch,
  defaultYear,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultSubjectId?: string;
  defaultBranch?: string;
  defaultYear?: number;
}) {
  const { data: subjects = [] } = useQuery(allSubjectsQuery());
  // Pre-fill from the branch/year in the URL (set by the homepage explorer).
  const search = useRouterState({
    select: (s) => s.location.search as { branch?: string; year?: number },
  });
  const presetBranch =
    defaultBranch ?? (typeof search.branch === "string" ? search.branch : DEFAULT_BRANCH);
  const presetYear = defaultYear ?? (typeof search.year === "number" ? search.year : DEFAULT_YEAR);

  const [branch, setBranch] = useState(presetBranch);
  const [year, setYear] = useState(presetYear);
  const [subjectId, setSubjectId] = useState(defaultSubjectId ?? "");
  const [extraBranches, setExtraBranches] = useState<string[]>([]);
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [draft, setDraft] = useState<ResourceDraft>(emptyDraft);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const patch = (next: Partial<ResourceDraft>) => setDraft((d) => ({ ...d, ...next }));

  // One gate for every path a file can arrive by: picked, dropped or pasted.
  const handleIncomingFile = (next: File | null | undefined) => {
    if (!next) return;
    const problem = fileUploadError(next, SUBMISSION_MAX_FILE_BYTES);
    if (problem) {
      toast.error(problem);
      return;
    }
    setFile(next);
  };

  const isNewSubject = subjectId === NEW_SUBJECT;
  /** Every other branch, for the "also applies to" pills (the primary is excluded). */
  const otherBranches = BRANCHES.filter((b) => b.key !== branch);
  const toggleExtraBranch = (key: string) =>
    setExtraBranches((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));

  // Opening the dialog resets it: pin the subject's course when opened from a
  // subject page, otherwise fall back to the active branch/year.
  useEffect(() => {
    if (!open) return;
    setExtraBranches([]);
    const preset = defaultSubjectId ? subjects.find((s) => s.id === defaultSubjectId) : undefined;
    if (preset) {
      setSubjectId(preset.id);
      setBranch(preset.branches[0] ?? preset.branch ?? DEFAULT_BRANCH);
      setYear(preset.year);
    } else {
      setSubjectId("");
      setBranch(presetBranch);
      setYear(presetYear);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultSubjectId, subjects]);

  // Only approved subjects for the chosen course — a short, uncluttered list.
  const options = subjects.filter(
    (s) => s.status === "approved" && s.year === year && s.branches.includes(branch),
  );

  const submit = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Attach a file to contribute.");
      const chosen = isNewSubject ? undefined : subjects.find((s) => s.id === subjectId);
      const name = isNewSubject ? newName : (chosen?.name ?? "");
      const code = isNewSubject ? newCode : (chosen?.code ?? "");
      if (!name.trim()) throw new Error(isNewSubject ? "Enter the new subject name." : "Choose a subject.");
      await submitForReview({
        ...(chosen ? { subjectId: chosen.id } : {}),
        subjectName: name,
        subjectCode: code,
        branches: [branch, ...extraBranches],
        year,
        draft,
        file,
      });
    },
    onSuccess: () => {
      toast.success(CONTRIBUTION_RECEIVED);
      setFile(null);
      setFileKey((k) => k + 1);
      setDraft(emptyDraft());
      setSubjectId("");
      setExtraBranches([]);
      setNewName("");
      setNewCode("");
      onOpenChange(false);
    },
    onError: (e) => toast.error(errText(e)),
  });

  const isPyq = draft.type === "pyq";
  const maxMb = Math.round(SUBMISSION_MAX_FILE_BYTES / 1024 / 1024);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] gap-4 overflow-y-auto p-4 sm:max-w-xl sm:p-6">
        <DialogHeader>
          <DialogTitle>Contribute a PDF</DialogTitle>
          <DialogDescription>
            Share notes, PYQs or a cheatsheet. No account needed — a moderator reviews every upload
            before it goes live.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit.mutate();
          }}
        >
          <section className="grid gap-3 rounded-lg border border-border p-3">
            <p className="text-sm font-bold text-primary">1. Course &amp; Subject</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Branch">
                <select
                  className={inputClass}
                  value={branch}
                  onChange={(e) => {
                    const next = e.target.value;
                    setBranch(next);
                    setSubjectId("");
                    setExtraBranches((list) => list.filter((k) => k !== next));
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
            </div>
            <Field label="Subject (required)">
              <select
                className={inputClass}
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                required
              >
                <option value="">Choose a subject…</option>
                {options.map((s) => (
                  <option key={s.id} value={s.id}>
                    {subjectLabel(s)}
                    {s.code ? ` · ${s.code}` : ""}
                  </option>
                ))}
                <option value={NEW_SUBJECT}>+ Add a new subject…</option>
              </select>
            </Field>
            <div className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">
                Also applies to other branches (optional)
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Other branches">
                {otherBranches.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    className={pillClass(extraBranches.includes(b.key))}
                    aria-pressed={extraBranches.includes(b.key)}
                    onClick={() => toggleExtraBranch(b.key)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              {year === 1 && (
                <button
                  type="button"
                  className="justify-self-start text-xs text-teal hover:underline"
                  onClick={() => setExtraBranches(otherBranches.map((b) => b.key))}
                >
                  Select All Branches (Common 1st-Year Paper)
                </button>
              )}
              {extraBranches.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Your file is uploaded once and filed under each selected branch, so 1st-year
                  common papers reach every branch without duplicate uploads.
                </p>
              )}
            </div>
            {options.length === 0 && !isNewSubject && (
              <p className="text-xs text-muted-foreground">
                No approved subjects for this branch and year yet — pick “+ Add a new subject…” to
                propose one.
              </p>
            )}
            {isNewSubject && (
              <div className="grid gap-3 rounded-lg border border-dashed border-border p-3 sm:grid-cols-[2fr_1fr]">
                <Field label="New Subject Name (required)">
                  <input
                    className={inputClass}
                    value={newName}
                    maxLength={120}
                    required
                    placeholder="e.g. Data Structures"
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </Field>
                <Field label="Subject Code (optional)">
                  <input
                    className={inputClass}
                    value={newCode}
                    maxLength={30}
                    placeholder="e.g. BCS-301"
                    onChange={(e) => setNewCode(e.target.value)}
                  />
                </Field>
              </div>
            )}
            {isNewSubject && (
              <p className="text-xs text-muted-foreground">
                Your new subject is reviewed by a moderator and goes live together with your PDF.
              </p>
            )}
          </section>

          <section className="grid gap-3 rounded-lg border border-border p-3">
            <p className="text-sm font-bold text-primary">2. File Details</p>
            <div className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">Category</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
                {RESOURCE_TYPES.map((t) => (
                  <Button
                    key={t.key}
                    type="button"
                    size="sm"
                    variant={draft.type === t.key ? "default" : "outline"}
                    aria-pressed={draft.type === t.key}
                    onClick={() =>
                      patch({ type: t.key as ResourceType, is_solved: t.key === "assignment" })
                    }
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
            </div>
            <Field label="Title">
              <input
                className={inputClass}
                value={draft.title}
                maxLength={200}
                required
                placeholder="e.g. Data Structures Unit 3 Notes"
                onChange={(e) => patch({ title: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Unit / Module">
                <select
                  className={inputClass}
                  value={draft.unit}
                  onChange={(e) => patch({ unit: e.target.value })}
                >
                  {UNIT_PRESETS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Exam Session / Year">
                <input
                  className={inputClass}
                  value={draft.session}
                  maxLength={40}
                  required={isPyq}
                  placeholder="e.g. 2025-26 or Odd 2025"
                  list="contribute-sessions"
                  onChange={(e) => patch({ session: e.target.value })}
                />
              </Field>
            </div>
            <datalist id="contribute-sessions">
              {EXAM_SESSION_PRESETS.map((session) => (
                <option key={session} value={session} />
              ))}
            </datalist>
            <div className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">
                Exam Type {isPyq ? "(required for PYQs)" : "(optional)"}
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Exam type">
                {EXAM_TYPE_PRESETS.map((examType) => (
                  <button
                    key={examType}
                    type="button"
                    className={pillClass(draft.exam_type === examType)}
                    aria-pressed={draft.exam_type === examType}
                    onClick={() =>
                      patch({ exam_type: draft.exam_type === examType ? "" : examType })
                    }
                  >
                    {examType}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="size-4 accent-emerald-500"
                checked={draft.is_solved}
                onChange={(e) => patch({ is_solved: e.target.checked })}
              />
              <span>Has Solutions / Answer Key</span>
            </label>
            <Field label={`File (PDF or Image: PNG/JPG) (max ${maxMb} MB)`}>
              <FileDropzone onFile={handleIncomingFile} enabled={open} disabled={submit.isPending}>
                <input
                  key={fileKey}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  required
                  className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:text-foreground"
                  onChange={(e) => handleIncomingFile(e.target.files?.[0])}
                />
              </FileDropzone>
            </Field>
          </section>

          <section className="grid gap-3 rounded-lg border border-border p-3">
            <p className="text-sm font-bold text-primary">3. Contributor Credit</p>
            <Field label="Your Name (required)">
              <input
                className={inputClass}
                value={draft.composer_name}
                maxLength={80}
                required
                onChange={(e) => patch({ composer_name: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Branch">
                <select
                  className={inputClass}
                  value={draft.composer_branch}
                  onChange={(e) => patch({ composer_branch: e.target.value })}
                >
                  <option value="">—</option>
                  {BRANCHES.map((b) => (
                    <option key={b.key} value={b.label}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Year">
                <select
                  className={inputClass}
                  value={draft.composer_year}
                  onChange={(e) => patch({ composer_year: e.target.value })}
                >
                  <option value="">—</option>
                  {YEARS.map((y) => (
                    <option key={y.value} value={y.label}>
                      {y.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Instagram / LinkedIn / Contact (optional)">
              <input
                className={inputClass}
                value={draft.composer_social}
                maxLength={300}
                placeholder="https://"
                onChange={(e) => patch({ composer_social: e.target.value })}
              />
            </Field>
          </section>

          <Button type="submit" size="lg" disabled={submit.isPending}>
            <Upload />
            {submit.isPending ? "Submitting…" : "Submit for review"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
