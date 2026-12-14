import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  BRANCHES,
  RESOURCE_TYPES,
  YEARS,
  allSubjectsQuery,
  branchLabel,
  guestSubmissionSchema,
  submitGuestResource,
  yearLabel,
  type GuestSubmission,
} from "@/lib/vaultStore";

import { Field, inputClass } from "./ui";

const blank: GuestSubmission = {
  name: "",
  branch: "",
  year: "",
  social: "",
  subjectId: "",
  type: "notes",
  title: "",
  link: "",
};

export function SubmitDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [form, setForm] = useState<GuestSubmission>(blank);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data: subjects = [] } = useQuery({ ...allSubjectsQuery(), enabled: open });
  const set = (patch: Partial<GuestSubmission>) => setForm((f) => ({ ...f, ...patch }));

  const submit = useMutation({
    mutationFn: () => submitGuestResource(form, file),
    onSuccess: () => {
      toast.success("Thanks! A moderator will review your submission.");
      setForm(blank);
      setFile(null);
      onOpenChange(false);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Something went wrong."),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = guestSubmissionSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the form.");
      return;
    }
    if (!file && !parsed.data.link) {
      setError("Attach a PDF or paste a link.");
      return;
    }
    submit.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Submit a resource</DialogTitle>
          <DialogDescription>
            No account needed. Your submission appears once a moderator approves it, with credit to you.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-3">
          <Field label="Your name">
            <input className={inputClass} value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Your branch">
              <select className={inputClass} value={form.branch} onChange={(e) => set({ branch: e.target.value })}>
                <option value="">Choose…</option>
                {BRANCHES.filter((b) => b.key !== "common").map((b) => (
                  <option key={b.key} value={b.label}>
                    {b.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Your year">
              <select className={inputClass} value={form.year} onChange={(e) => set({ year: e.target.value })}>
                <option value="">Choose…</option>
                {YEARS.map((y) => (
                  <option key={y.value} value={y.label}>
                    {y.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Social link (optional)">
            <input
              className={inputClass}
              value={form.social}
              maxLength={300}
              placeholder="https://"
              onChange={(e) => set({ social: e.target.value })}
            />
          </Field>
          <Field label="Subject">
            <select className={inputClass} value={form.subjectId} onChange={(e) => set({ subjectId: e.target.value })}>
              <option value="">Choose…</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {branchLabel(s.branch)}, {yearLabel(s.year)}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Resource type">
              <select
                className={inputClass}
                value={form.type}
                onChange={(e) => set({ type: e.target.value as GuestSubmission["type"] })}
              >
                {RESOURCE_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Short title (optional)">
              <input
                className={inputClass}
                value={form.title}
                maxLength={200}
                placeholder="Unit 2 notes"
                onChange={(e) => set({ title: e.target.value })}
              />
            </Field>
          </div>
          <Field label="PDF file (max 10 MB)">
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:text-foreground"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="…or a link to it">
            <input
              className={inputClass}
              value={form.link}
              maxLength={500}
              placeholder="https://drive.google.com/…"
              onChange={(e) => set({ link: e.target.value })}
            />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={submit.isPending}>
            {submit.isPending ? "Sending…" : "Send for review"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
