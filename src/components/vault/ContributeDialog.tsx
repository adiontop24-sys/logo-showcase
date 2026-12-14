import { useMutation, useQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  BRANCHES,
  CONTRIBUTION_RECEIVED,
  EXAM_SESSION_PRESETS,
  EXAM_TYPE_PRESETS,
  RESOURCE_TYPES,
  SUBMISSION_MAX_FILE_BYTES,
  UNIT_PRESETS,
  YEARS,
  allSubjectsQuery,
  emptyDraft,
  submitForReview,
  yearLabel,
  type ResourceDraft,
  type ResourceType,
} from "@/lib/vaultStore";

import { Field, inputClass, pillClass } from "./ui";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

/** Any visitor can send a PDF for review; it stays hidden until a moderator approves it. */
export function ContributeDialog({
  open,
  onOpenChange,
  defaultSubjectId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultSubjectId?: string;
}) {
  const { data: subjects = [] } = useQuery(allSubjectsQuery());
  const [subjectId, setSubjectId] = useState(defaultSubjectId ?? "");
  const [draft, setDraft] = useState<ResourceDraft>(emptyDraft);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const patch = (next: Partial<ResourceDraft>) => setDraft((d) => ({ ...d, ...next }));

  // Pre-select the subject the visitor opened this from.
  useEffect(() => {
    if (open && defaultSubjectId) setSubjectId(defaultSubjectId);
  }, [open, defaultSubjectId]);

  const submit = useMutation({
    mutationFn: async () => {
      if (!subjectId) throw new Error("Choose a subject.");
      if (!file) throw new Error("Attach a PDF to contribute.");
      await submitForReview({ subjectId, draft, file });
    },
    onSuccess: () => {
      toast.success(CONTRIBUTION_RECEIVED);
      setFile(null);
      setFileKey((k) => k + 1);
      setDraft(emptyDraft());
      onOpenChange(false);
    },
    onError: (e) => toast.error(errText(e)),
  });

  const isPyq = draft.type === "pyq";
  const maxMb = Math.round(SUBMISSION_MAX_FILE_BYTES / 1024 / 1024);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Contribute a PDF</DialogTitle>
          <DialogDescription>
            Share notes, PYQs or a cheatsheet. No account needed — a moderator reviews every upload before it goes live.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit.mutate();
          }}
        >
          <Field label="Subject (required)">
            <select className={inputClass} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
              <option value="">Choose a subject…</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.code ? ` (${s.code})` : ""} — {yearLabel(s.year)}
                </option>
              ))}
            </select>
          </Field>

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
                  onClick={() => patch({ type: t.key as ResourceType, is_solved: t.key === "assignment" })}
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
              placeholder="e.g. Data Structures Unit 3 Notes"
              onChange={(e) => patch({ title: e.target.value })}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Unit / Module">
              <select className={inputClass} value={draft.unit} onChange={(e) => patch({ unit: e.target.value })}>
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
                  onClick={() => patch({ exam_type: draft.exam_type === examType ? "" : examType })}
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

          <Field label={`PDF file (max ${maxMb} MB)`}>
            <input
              key={fileKey}
              type="file"
              accept="application/pdf,.pdf"
              required
              className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:text-foreground"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>

          <div className="grid gap-3 rounded-lg border border-dashed border-border p-3">
            <p className="text-sm font-semibold text-foreground">Your details (so we can credit you)</p>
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
          </div>

          <Button type="submit" size="lg" disabled={submit.isPending}>
            <Upload />
            {submit.isPending ? "Submitting…" : "Submit for review"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
