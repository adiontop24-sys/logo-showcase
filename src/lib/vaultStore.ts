// GBP Vault service layer: every read and write of subjects, resources, files and settings.
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

import { safeFileName, type PreparedFile } from "./vaultDownloads";
import { canOpenPublicly } from "./vaultFiles";
import { createSubmissionUpload, getPublishedFileUrl } from "./vaultFiles.functions";

type Tables = Database["public"]["Tables"];
export type Subject = Tables["subjects"]["Row"];
export type Resource = Tables["resources"]["Row"];
export type ResourceType = Database["public"]["Enums"]["resource_type"];

export const BRANCHES = [
  { key: "cse", label: "CSE" },
  { key: "cse-aiml", label: "CSE (AI & ML)" },
  { key: "ece", label: "ECE" },
  { key: "ee", label: "EE" },
  { key: "me", label: "Mechanical" },
  { key: "mfg", label: "Manufacturing" },
  { key: "civil", label: "Civil" },
  { key: "biotech", label: "Biotechnology" },
] as const;

export const YEARS = [
  { value: 1, label: "1st Year" },
  { value: 2, label: "2nd Year" },
  { value: 3, label: "3rd Year" },
  { value: 4, label: "4th Year" },
] as const;

export const RESOURCE_TYPES: { key: ResourceType; label: string; plural: string }[] = [
  { key: "notes", label: "Notes", plural: "Notes" },
  { key: "pyq", label: "PYQ", plural: "PYQs" },
  { key: "assignment", label: "Assignment", plural: "Assignments" },
  { key: "cheatsheet", label: "Cheatsheet", plural: "Cheatsheets" },
];

export const PYQ_YEARS = [2026, 2025, 2024, 2023, 2022];
export const FREQUENCY_TAGS = ["🔥 Repeated 3x", "🔥 Repeated 2x", "High Weightage"];
export const ASSIGNMENT_LABELS = ["Assignment 1", "Assignment 2", "Assignment 3", "Tutorial/Lab"];

export const GUEST_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MODERATOR_MAX_FILE_BYTES = 20 * 1024 * 1024;

export function branchLabel(key: string): string {
  return BRANCHES.find((b) => b.key === key)?.label ?? key;
}

/** "CSE, ECE" for a subject shared by several branches, in the pills' order. */
export function branchesLabel(keys: string[]): string {
  const known = BRANCHES.filter((b) => keys.includes(b.key)).map((b) => b.label);
  return known.length > 0 ? known.join(", ") : keys.join(", ");
}

export function yearLabel(year: number): string {
  return YEARS.find((y) => y.value === year)?.label ?? `Year ${year}`;
}

export function isResourceType(value: unknown): value is ResourceType {
  return RESOURCE_TYPES.some((t) => t.key === value);
}

export const DEFAULT_BRANCH = "cse";
export const DEFAULT_YEAR = 1;

/** Which branch and year the explorer shows: CSE, 1st Year unless the link says otherwise. */
export function resolveExplore(search: { branch?: string; year?: number }) {
  const branch = BRANCHES.some((b) => b.key === search.branch) ? (search.branch ?? DEFAULT_BRANCH) : DEFAULT_BRANCH;
  const year = YEARS.some((y) => y.value === search.year) ? (search.year ?? DEFAULT_YEAR) : DEFAULT_YEAR;
  return { branch, year };
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "subject"
  );
}

/** Only http(s) links are ever stored or rendered as links. */
export function safeUrl(value: string | null | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  return /^https?:\/\/\S+$/i.test(v) ? v : null;
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/* ---------- Drafts: the editable details of a resource ---------- */

export type ResourceDraft = {
  type: ResourceType;
  title: string;
  unit: number;
  exam_type: "CT" | "Sem";
  exam_year: number;
  frequency_tag: string;
  assignment_label: string;
  solved: boolean;
  composer_name: string;
  composer_branch: string;
  composer_year: string;
  composer_social: string;
};

export function emptyDraft(): ResourceDraft {
  return {
    type: "notes",
    title: "",
    unit: 1,
    exam_type: "CT",
    exam_year: PYQ_YEARS[0] ?? 2026,
    frequency_tag: "",
    assignment_label: ASSIGNMENT_LABELS[0] ?? "Assignment 1",
    solved: true,
    composer_name: "",
    composer_branch: "",
    composer_year: "",
    composer_social: "",
  };
}

export function draftFromResource(r: Resource): ResourceDraft {
  const base = emptyDraft();
  return {
    type: r.type,
    title: r.title,
    unit: r.unit ?? base.unit,
    exam_type: r.exam_type === "Sem" ? "Sem" : "CT",
    exam_year: r.exam_year ?? base.exam_year,
    frequency_tag: r.frequency_tag ?? "",
    assignment_label: r.assignment_label ?? base.assignment_label,
    solved: r.solved ?? false,
    composer_name: r.composer_name,
    composer_branch: r.composer_branch,
    composer_year: r.composer_year,
    composer_social: r.composer_social ?? "",
  };
}

export function defaultTitle(d: ResourceDraft): string {
  if (d.type === "notes") return `Unit ${d.unit} Notes`;
  if (d.type === "pyq") return `${d.exam_type === "CT" ? "CT" : "End-Semester"} Question Paper`;
  if (d.type === "assignment") return d.assignment_label;
  return "Cheatsheet";
}

/** Keeps only the details that belong to the chosen type; the rest are cleared. */
export function toResourceFields(d: ResourceDraft) {
  return {
    type: d.type,
    title: d.title.trim() || defaultTitle(d),
    unit: d.type === "notes" ? d.unit : null,
    exam_type: d.type === "pyq" ? d.exam_type : null,
    exam_year: d.type === "pyq" ? d.exam_year : null,
    frequency_tag: d.type === "pyq" && d.frequency_tag ? d.frequency_tag : null,
    assignment_label: d.type === "assignment" ? d.assignment_label : null,
    solved: d.type === "assignment" ? d.solved : null,
    composer_name: d.composer_name.trim(),
    composer_branch: d.composer_branch.trim(),
    composer_year: d.composer_year.trim(),
    composer_social: safeUrl(d.composer_social),
  };
}

/* ---------- Contributors ---------- */

export type ContributorItem = {
  id: string;
  title: string;
  type: ResourceType;
  composer_name: string;
  composer_branch: string;
  composer_year: string;
  composer_social: string | null;
  subject_slug: string;
  subject_name: string;
};

export type Contributor = {
  key: string;
  rank: number;
  name: string;
  branch: string;
  year: string;
  social: string | null;
  counts: Record<ResourceType, number>;
  total: number;
  items: ContributorItem[];
};

export function contributorKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Ranks contributors by how many approved resources carry their name. */
export function aggregateContributors(items: ContributorItem[]): Contributor[] {
  const map = new Map<string, Contributor>();
  for (const item of items) {
    const key = contributorKey(item.composer_name);
    if (!key) continue;
    let c = map.get(key);
    if (!c) {
      c = {
        key,
        rank: 0,
        name: item.composer_name.trim(),
        branch: item.composer_branch,
        year: item.composer_year,
        social: null,
        counts: { notes: 0, pyq: 0, assignment: 0, cheatsheet: 0 },
        total: 0,
        items: [],
      };
      map.set(key, c);
    }
    c.counts[item.type] += 1;
    c.total += 1;
    c.items.push(item);
    if (!c.branch) c.branch = item.composer_branch;
    if (!c.year) c.year = item.composer_year;
    if (!c.social) c.social = safeUrl(item.composer_social);
  }
  const list = [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  list.forEach((c, i) => {
    c.rank = i + 1;
  });
  return list;
}

/* ---------- Public reads ---------- */

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export type SubjectWithCounts = Subject & { counts: Record<ResourceType, number> };

export async function fetchSubjects(branch: string, year: number): Promise<SubjectWithCounts[]> {
  const { data: subjects, error } = await supabase
    .from("subjects")
    .select("*")
    .contains("branches", [branch])
    .eq("year", year)
    .order("name");
  fail(error);
  const list = subjects ?? [];
  if (list.length === 0) return [];
  const { data: rows, error: e2 } = await supabase
    .from("resources")
    .select("subject_id, type")
    .eq("status", "approved")
    .in(
      "subject_id",
      list.map((s) => s.id),
    )
    .limit(5000);
  fail(e2);
  return list.map((s) => {
    const counts: Record<ResourceType, number> = { notes: 0, pyq: 0, assignment: 0, cheatsheet: 0 };
    for (const r of rows ?? []) if (r.subject_id === s.id) counts[r.type] += 1;
    return { ...s, counts };
  });
}

export async function fetchAllSubjects(): Promise<Subject[]> {
  const { data, error } = await supabase.from("subjects").select("*").order("name");
  fail(error);
  return data ?? [];
}

export async function fetchSubjectHub(slug: string): Promise<{ subject: Subject; resources: Resource[] } | null> {
  const { data: subject, error } = await supabase.from("subjects").select("*").eq("slug", slug).maybeSingle();
  fail(error);
  if (!subject) return null;
  const { data: resources, error: e2 } = await supabase
    .from("resources")
    .select("*")
    .eq("subject_id", subject.id)
    .eq("status", "approved")
    .order("created_at");
  fail(e2);
  return { subject, resources: resources ?? [] };
}

export async function fetchContributorItems(): Promise<ContributorItem[]> {
  const { data, error } = await supabase
    .from("resources")
    .select("id, title, type, composer_name, composer_branch, composer_year, composer_social, subjects(slug, name)")
    .eq("status", "approved")
    .order("created_at")
    .limit(5000);
  fail(error);
  return (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    type: r.type,
    composer_name: r.composer_name,
    composer_branch: r.composer_branch,
    composer_year: r.composer_year,
    composer_social: r.composer_social,
    subject_slug: r.subjects?.slug ?? "",
    subject_name: r.subjects?.name ?? "",
  }));
}

export async function fetchAdsEnabled(): Promise<boolean> {
  const { data, error } = await supabase.from("site_settings").select("ads_enabled").maybeSingle();
  fail(error);
  return data?.ads_enabled ?? false;
}

export const subjectsQuery = (branch: string, year: number) =>
  queryOptions({ queryKey: ["subjects", branch, year], queryFn: () => fetchSubjects(branch, year) });
export const allSubjectsQuery = () => queryOptions({ queryKey: ["subjects", "all"], queryFn: fetchAllSubjects });
export const subjectHubQuery = (slug: string) =>
  queryOptions({ queryKey: ["subject", slug], queryFn: () => fetchSubjectHub(slug) });
export const contributorsQuery = () =>
  queryOptions({ queryKey: ["contributors"], queryFn: fetchContributorItems });
export const adsQuery = () => queryOptions({ queryKey: ["settings", "ads"], queryFn: fetchAdsEnabled });

/* ---------- Files ---------- */

function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function checkFile(file: File, maxBytes: number): void {
  if (!isPdf(file)) throw new Error("Please choose a PDF file.");
  if (file.size > maxBytes) throw new Error(`That PDF is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
}

/**
 * A short-lived link to a stored PDF. Pass a file name to make the browser download it.
 * Published files are signed by the server; anything else is readable only by a signed-in moderator.
 */
export async function getFileUrl(
  r: Pick<Resource, "id" | "status" | "file_bucket" | "file_path">,
  downloadName?: string,
): Promise<string> {
  if (!r.file_path) throw new Error("This item has no file.");
  if (canOpenPublicly(r)) {
    const { url } = await getPublishedFileUrl({ data: downloadName ? { id: r.id, downloadName } : { id: r.id } });
    if (!url) throw new Error("Could not open the file. Please try again.");
    return url;
  }
  const { data, error } = await supabase.storage
    .from(r.file_bucket)
    .createSignedUrl(r.file_path, 3600, downloadName ? { download: downloadName } : undefined);
  if (error || !data) throw new Error("Could not open the file. Please try again.");
  return data.signedUrl;
}

/** Fetches a stored PDF for the final download click; falls back to a download link if the bytes can't be read. */
export async function prepareDownload(
  r: Pick<Resource, "id" | "status" | "file_bucket" | "file_path">,
  fileName: string,
): Promise<PreparedFile> {
  const url = await getFileUrl(r, `${safeFileName(fileName)}.pdf`);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const bytes = await res.blob();
    return { blob: new Blob([bytes], { type: "application/pdf" }) };
  } catch {
    return { url };
  }
}

/* ---------- Guest submissions (no sign-in, always pending) ---------- */

export const guestSubmissionSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  branch: z.string().trim().min(1, "Choose your branch").max(60),
  year: z.string().trim().min(1, "Choose your year").max(20),
  social: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || safeUrl(v) !== null, "Social link must start with http:// or https://"),
  subjectId: z.string().uuid("Choose a subject"),
  type: z.enum(["notes", "pyq", "assignment", "cheatsheet"]),
  title: z.string().trim().max(200),
  link: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || safeUrl(v) !== null, "Link must start with http:// or https://"),
});
export type GuestSubmission = z.infer<typeof guestSubmissionSchema>;

/** The row a guest submission becomes: hidden until a moderator approves it. */
export function buildGuestRow(input: GuestSubmission, filePath: string | null) {
  const typeLabel = RESOURCE_TYPES.find((t) => t.key === input.type)?.label ?? "Resource";
  return {
    subject_id: input.subjectId,
    type: input.type,
    title: input.title || `${typeLabel} by ${input.name}`,
    composer_name: input.name,
    composer_branch: input.branch,
    composer_year: input.year,
    composer_social: safeUrl(input.social),
    external_url: safeUrl(input.link),
    file_bucket: "submissions",
    file_path: filePath,
    status: "pending" as const,
  };
}

export async function submitGuestResource(raw: GuestSubmission, file: File | null): Promise<void> {
  const input = guestSubmissionSchema.parse(raw);
  if (!file && !input.link) throw new Error("Attach a PDF or paste a link.");
  let filePath: string | null = null;
  if (file) {
    checkFile(file, GUEST_MAX_FILE_BYTES);
    const { slot } = await createSubmissionUpload();
    if (!slot) throw new Error("Could not upload the PDF. Please try again.");
    const { error } = await supabase.storage
      .from("submissions")
      .uploadToSignedUrl(slot.path, slot.token, file, { contentType: "application/pdf" });
    if (error) throw new Error("Could not upload the PDF. Please try again.");
    filePath = slot.path;
  }
  // No .select(): guests cannot read pending rows back.
  const { error } = await supabase.from("resources").insert(buildGuestRow(input, filePath));
  if (error) throw new Error("Could not send your submission. Please try again.");
}

/* ---------- Moderator reads and writes (allowed only for moderators by the database) ---------- */

export async function fetchResourcesByStatus(status: "pending" | "approved") {
  const { data, error } = await supabase
    .from("resources")
    .select("*, subjects(slug, name, branches, year)")
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(2000);
  fail(error);
  return data ?? [];
}
export type ModeratorResource = Awaited<ReturnType<typeof fetchResourcesByStatus>>[number];

export const moderatorResourcesQuery = (status: "pending" | "approved") =>
  queryOptions({ queryKey: ["moderator", "resources", status], queryFn: () => fetchResourcesByStatus(status) });

/** Only known branch keys, without repeats. */
export function cleanBranches(keys: string[]): string[] {
  return BRANCHES.map((b) => b.key as string).filter((k) => keys.includes(k));
}

export async function createSubject(input: { name: string; code: string; branches: string[]; year: number }): Promise<Subject> {
  const name = input.name.trim();
  if (!name) throw new Error("Enter the subject name.");
  const branches = cleanBranches(input.branches);
  if (branches.length === 0) throw new Error("Tick at least one branch.");
  const row = { name, code: input.code.trim(), branches, year: input.year };
  const base = slugify(name);
  for (const slug of [base, `${base}-${branches[0]}`, `${base}-${branches[0]}-${input.year}`]) {
    const { data, error } = await supabase.from("subjects").insert({ ...row, slug }).select().single();
    if (data) return data;
    if (error?.code !== "23505") throw new Error(error?.message ?? "Could not add the subject.");
  }
  throw new Error("A subject with this name already exists here.");
}

export async function updateSubject(id: string, patch: Tables["subjects"]["Update"]): Promise<void> {
  const { error } = await supabase.from("subjects").update(patch).eq("id", id);
  fail(error);
}

/** Lists an existing subject under more branches; never removes one. */
export async function addSubjectBranches(subject: Pick<Subject, "id" | "branches">, keys: string[]): Promise<void> {
  const merged = cleanBranches([...subject.branches, ...keys]);
  if (merged.length === subject.branches.length) return;
  await updateSubject(subject.id, { branches: merged });
}

export async function deleteSubject(id: string): Promise<void> {
  const { data: files } = await supabase.from("resources").select("file_bucket, file_path").eq("subject_id", id);
  const { error } = await supabase.from("subjects").delete().eq("id", id);
  fail(error);
  for (const f of files ?? []) if (f.file_path) await supabase.storage.from(f.file_bucket).remove([f.file_path]);
}

export async function publishResource(input: {
  subjectId: string;
  draft: ResourceDraft;
  file: File | null;
  markdown: string;
}): Promise<void> {
  const fields = toResourceFields(input.draft);
  if (!fields.composer_name) throw new Error("Enter the composer's name.");
  const markdown = input.markdown.trim();
  if (!input.file && !markdown) throw new Error("Attach a PDF or write the content.");
  let filePath: string | null = null;
  if (input.file) {
    checkFile(input.file, MODERATOR_MAX_FILE_BYTES);
    filePath = `${input.subjectId}/${crypto.randomUUID()}.pdf`;
    const { error } = await supabase.storage
      .from("resources")
      .upload(filePath, input.file, { contentType: "application/pdf" });
    if (error) throw new Error("Could not upload the PDF. Please try again.");
  }
  const { error } = await supabase.from("resources").insert({
    ...fields,
    subject_id: input.subjectId,
    content_md: input.file ? null : markdown,
    file_bucket: "resources",
    file_path: filePath,
    status: "approved",
  });
  fail(error);
}

export async function updateResource(id: string, subjectId: string, draft: ResourceDraft): Promise<void> {
  const fields = toResourceFields(draft);
  if (!fields.composer_name) throw new Error("Enter the composer's name.");
  const { error } = await supabase.from("resources").update({ ...fields, subject_id: subjectId }).eq("id", id);
  fail(error);
}

/** Publishes a guest submission; its PDF moves from the private inbox to the published files. */
export async function approveResource(r: Pick<Resource, "id" | "subject_id" | "file_bucket" | "file_path">): Promise<void> {
  let patch: Tables["resources"]["Update"] = { status: "approved" };
  if (r.file_path && r.file_bucket === "submissions") {
    const { data: blob, error } = await supabase.storage.from("submissions").download(r.file_path);
    if (error || !blob) throw new Error("Could not read the submitted PDF.");
    const newPath = `${r.subject_id}/${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await supabase.storage
      .from("resources")
      .upload(newPath, blob, { contentType: "application/pdf" });
    if (upErr) throw new Error("Could not publish the PDF.");
    patch = { ...patch, file_bucket: "resources", file_path: newPath };
  }
  const { error } = await supabase.from("resources").update(patch).eq("id", r.id);
  fail(error);
  if (patch.file_path && r.file_path) await supabase.storage.from("submissions").remove([r.file_path]);
}

export async function rejectResource(r: Pick<Resource, "id" | "file_bucket" | "file_path">): Promise<void> {
  const { error } = await supabase.from("resources").update({ status: "rejected", file_path: null }).eq("id", r.id);
  fail(error);
  if (r.file_path) await supabase.storage.from(r.file_bucket).remove([r.file_path]);
}

export async function deleteResource(r: Pick<Resource, "id" | "file_bucket" | "file_path">): Promise<void> {
  const { error } = await supabase.from("resources").delete().eq("id", r.id);
  fail(error);
  if (r.file_path) await supabase.storage.from(r.file_bucket).remove([r.file_path]);
}

export async function setAdsEnabled(enabled: boolean): Promise<void> {
  const { error } = await supabase.from("site_settings").update({ ads_enabled: enabled }).eq("id", true);
  fail(error);
}
