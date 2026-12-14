// GBP Vault service layer: every read and write of subjects, resources, files and settings.
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

import { safeFileName, type PreparedFile } from "./vaultDownloads";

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
export const EXAM_SESSION_PRESETS = ["2026-27", "2025-26", "2024-25", "2023-24", "Odd Sem", "Even Sem"] as const;
export const EXAM_TYPE_PRESETS = ["End-Sem", "Mid-Sem", "CT-1", "CT-2", "Syllabus"] as const;
export const UNIT_PRESETS = ["All Units", "Unit 1", "Unit 2", "Unit 3", "Unit 4", "Unit 5"] as const;
export const FREQUENCY_TAGS = ["🔥 Repeated 3x", "🔥 Repeated 2x", "High Weightage"];
export const ASSIGNMENT_LABELS = ["Assignment 1", "Assignment 2", "Assignment 3", "Tutorial/Lab"];

export const MODERATOR_MAX_FILE_BYTES = 20 * 1024 * 1024;
/** Bigger ceiling for student contributions, since phones produce heavier scans. */
export const SUBMISSION_MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Where student uploads wait until a moderator publishes them. */
export const SUBMISSION_BUCKET = "submissions";
/** Bucket the public reads published PDFs from. */
export const PUBLISHED_BUCKET = "resources";

/** The confirmation students see after contributing. */
export const CONTRIBUTION_RECEIVED =
  "Submitted for moderator review! Once approved, your upload will appear live and boost your rank on the Contributors leaderboard.";

/**
 * Contributor rewards shown on the leaderboard. Edit these to announce the
 * current cycle; set `enabled` to false to hide the banner entirely.
 */
export const CONTRIBUTOR_REWARD = {
  enabled: true,
  headline: "Cash reward for the #1 highest contributor",
  cycle: "Reward cycle: every approved upload counts towards the current cycle. Ask a moderator for this term's prize details.",
};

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

/** "Basic Mechanical Engineering — ECE (1st Year)": keeps identical subject names apart. */
export function subjectLabel(s: Pick<Subject, "name" | "branches" | "year">): string {
  const branch = branchesLabel(s.branches);
  return branch ? `${s.name} — ${branch} (${yearLabel(s.year)})` : `${s.name} — ${yearLabel(s.year)}`;
}

export function formatExamType(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value === "CT") return "Mid-Sem";
  if (value === "Sem") return "End-Sem";
  // Legacy rows stored the lab/viva exam type under its old label.
  if (value.trim().toLowerCase() === "lab/viva" || value.trim().toLowerCase() === "lab / viva") return "Syllabus";
  return value;
}

export function formatUnit(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isInteger(value) ? `Unit ${value}` : null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return `Unit ${trimmed}`;
  if (/^unit\s*\d+$/i.test(trimmed)) return `Unit ${trimmed.replace(/^unit\s*/i, "")}`;
  if (/^all\s*units$/i.test(trimmed)) return "All Units";
  return trimmed;
}

export function formatFileSize(bytes: number | null | undefined): string | null {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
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
  unit: string;
  exam_type: string;
  exam_year: number;
  session: string;
  frequency_tag: string;
  assignment_label: string;
  is_solved: boolean;
  file_size_bytes: number | null;
  composer_name: string;
  composer_branch: string;
  composer_year: string;
  composer_social: string;
};

export function emptyDraft(): ResourceDraft {
  return {
    type: "notes",
    title: "",
    unit: "Unit 1",
    exam_type: "",
    exam_year: PYQ_YEARS[0] ?? 2026,
    session: "",
    frequency_tag: "",
    assignment_label: ASSIGNMENT_LABELS[0] ?? "Assignment 1",
    is_solved: false,
    file_size_bytes: null,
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
    unit: formatUnit(r.unit) ?? base.unit,
    exam_type: formatExamType(r.exam_type) ?? "",
    exam_year: r.exam_year ?? base.exam_year,
    session: r.session ?? "",
    frequency_tag: r.frequency_tag ?? "",
    assignment_label: r.assignment_label ?? base.assignment_label,
    is_solved: r.is_solved ?? r.solved ?? false,
    file_size_bytes: r.file_size_bytes ?? null,
    composer_name: r.composer_name,
    composer_branch: r.composer_branch,
    composer_year: r.composer_year,
    composer_social: r.composer_social ?? "",
  };
}

export function defaultTitle(d: ResourceDraft): string {
  if (d.type === "notes") return `${formatUnit(d.unit) ?? "Unit 1"} Notes`;
  if (d.type === "pyq") {
    const exam = formatExamType(d.exam_type);
    return `${exam === "End-Sem" ? "End-Semester" : exam === "Mid-Sem" || exam?.startsWith("CT-") ? "CT" : "Exam"} Question Paper`;
  }
  if (d.type === "assignment") return d.assignment_label;
  return "Cheatsheet";
}

/** Keeps only the details that belong to the chosen type; the rest are cleared. */
export function toResourceFields(d: ResourceDraft) {
  return {
    type: d.type,
    title: d.title.trim() || defaultTitle(d),
    unit: formatUnit(d.unit) || null,
    exam_type: formatExamType(d.exam_type),
    exam_year: d.type === "pyq" ? d.exam_year : null,
    session: d.session.trim() || null,
    frequency_tag: d.type === "pyq" && d.frequency_tag ? d.frequency_tag : null,
    assignment_label: d.type === "assignment" ? d.assignment_label : null,
    solved: d.type === "assignment" ? d.is_solved : null,
    is_solved: d.is_solved,
    file_size_bytes: d.file_size_bytes,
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
    .eq("status", "approved")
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
  const { data: subject, error } = await supabase
    .from("subjects")
    .select("*")
    .eq("slug", slug)
    .eq("status", "approved")
    .maybeSingle();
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
  queryOptions({
    queryKey: ["subjects", branch, year],
    queryFn: () => fetchSubjects(branch, year),
    // Keep the previous branch/year's list on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
export const allSubjectsQuery = () => queryOptions({ queryKey: ["subjects", "all"], queryFn: fetchAllSubjects });
export const subjectHubQuery = (slug: string) =>
  queryOptions({ queryKey: ["subject", slug], queryFn: () => fetchSubjectHub(slug) });
export const contributorsQuery = () =>
  queryOptions({ queryKey: ["contributors"], queryFn: fetchContributorItems });
export const adsQuery = () => queryOptions({ queryKey: ["settings", "ads"], queryFn: fetchAdsEnabled });

/* ---------- Files ---------- */

/** Every upload the site accepts: a PDF or a common image. */
const ALLOWED_FILE_MIME = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};
const IMAGE_EXTS = [".png", ".jpg", ".webp"];

/** The stored extension for a path or URL, normalised (JPEG becomes .jpg). Empty when unknown. */
function pathExtension(path: string): string {
  const clean = path.split(/[?#]/)[0]?.toLowerCase() ?? "";
  const match = /\.(pdf|png|jpe?g|webp)$/.exec(clean);
  if (!match) return "";
  return match[1] === "jpeg" ? ".jpg" : `.${match[1]}`;
}

/** The extension to store an upload under, from its name first, then its type. */
function fileExtension(file: File): string {
  const fromName = pathExtension(file.name);
  if (fromName) return fromName;
  const fromType = Object.entries(MIME_BY_EXT).find(([, mime]) => mime === file.type)?.[0];
  return fromType ?? ".pdf";
}

/** The MIME type to send to Storage: the browser's when allowed, else derived from the extension. */
function fileContentType(file: File): string {
  return ALLOWED_FILE_MIME.includes(file.type) ? file.type : (MIME_BY_EXT[fileExtension(file)] ?? "application/pdf");
}

function isAllowedFile(file: File): boolean {
  return ALLOWED_FILE_MIME.includes(file.type) || /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
}

function checkFile(file: File, maxBytes: number): void {
  if (!isAllowedFile(file)) throw new Error("Please choose a PDF or an image (PNG, JPG or WEBP).");
  if (file.size > maxBytes) throw new Error(`That file is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
}

type FileRef = Pick<Resource, "external_url" | "file_bucket" | "file_path">;

/** The extension a stored resource is served under, so downloads keep their real format. */
export function resourceFileExt(r: Pick<Resource, "external_url" | "file_path">): string {
  return pathExtension(r.file_path ?? "") || pathExtension(safeUrl(r.external_url) ?? "") || ".pdf";
}

/** Whether a resource points at an image, so it previews as one instead of in a PDF viewer. */
export function isImageResource(r: Pick<Resource, "external_url" | "file_path">): boolean {
  return IMAGE_EXTS.includes(pathExtension(r.file_path ?? "") || pathExtension(safeUrl(r.external_url) ?? ""));
}

/**
 * A link the browser can open straight away: an external link when the resource
 * has one, otherwise the file's public storage URL. Resolved entirely in the
 * client, so no server key is needed. Pass a file name to make the browser
 * download it instead of opening it.
 */
export function getFileUrl(r: FileRef, downloadName?: string): string {
  const external = safeUrl(r.external_url);
  if (external) return external;
  if (!r.file_path) throw new Error("This item has no file.");
  const { data } = supabase.storage
    .from(r.file_bucket || "resources")
    .getPublicUrl(r.file_path, downloadName ? { download: downloadName } : undefined);
  if (!data?.publicUrl) throw new Error("Could not open the file. Please try again.");
  return data.publicUrl;
}

/** Fetches a stored file for the final download click; falls back to a download link if the bytes can't be read. */
export async function prepareDownload(r: FileRef, fileName: string): Promise<PreparedFile> {
  const ext = resourceFileExt(r);
  const url = getFileUrl(r, `${safeFileName(fileName)}${ext}`);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const bytes = await res.blob();
    const contentType = res.headers.get("content-type") ?? MIME_BY_EXT[ext] ?? "application/octet-stream";
    return { blob: new Blob([bytes], { type: contentType }) };
  } catch {
    return { url };
  }
}

/* ---------- Moderator reads and writes (allowed only for moderators by the database) ---------- */

export async function fetchPublishedResources() {
  const { data, error } = await supabase
    .from("resources")
    .select("*, subjects(slug, name, branches, year)")
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(2000);
  fail(error);
  return data ?? [];
}
export type ModeratorResource = Awaited<ReturnType<typeof fetchPublishedResources>>[number];

export const moderatorResourcesQuery = () =>
  queryOptions({ queryKey: ["moderator", "resources"], queryFn: fetchPublishedResources });

/** Only known branch keys, without repeats. */
export function cleanBranches(keys: string[]): string[] {
  return BRANCHES.map((b) => b.key as string).filter((k) => keys.includes(k));
}

/**
 * Adds one subject row per ticked branch, so two branches never share a
 * subject_id (and therefore never share uploads). Each row carries a single
 * branch and a branch-prefixed slug. Returns the rows that were created.
 */
export async function createSubjects(input: {
  name: string;
  code: string;
  branches: string[];
  year: number;
}): Promise<Subject[]> {
  const name = input.name.trim();
  if (!name) throw new Error("Enter the subject name.");
  const branches = cleanBranches(input.branches);
  if (branches.length === 0) throw new Error("Tick at least one branch.");
  const code = input.code.trim();
  const base = slugify(name);
  const created: Subject[] = [];
  for (const branch of branches) {
    const row = { name, code, branches: [branch], branch, year: input.year };
    let inserted: Subject | null = null;
    for (const slug of [`${branch}-${base}`, `${branch}-${base}-${input.year}`]) {
      const { data, error } = await supabase.from("subjects").insert({ ...row, slug }).select().single();
      if (data) {
        inserted = data;
        break;
      }
      if (error?.code !== "23505") throw new Error(error?.message ?? "Could not add the subject.");
    }
    if (!inserted) throw new Error(`A subject with this name already exists for ${branchLabel(branch)}.`);
    created.push(inserted);
  }
  return created;
}

export async function updateSubject(id: string, patch: Tables["subjects"]["Update"]): Promise<void> {
  const { error } = await supabase.from("subjects").update(patch).eq("id", id);
  fail(error);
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
  if (input.draft.type === "pyq") {
    if (!input.draft.session.trim()) throw new Error("Add an exam session/year for this PYQ.");
    if (!input.draft.exam_type.trim()) throw new Error("Choose an exam type for this PYQ.");
  }
  if (!fields.composer_name) throw new Error("Enter the composer's name.");
  const markdown = input.markdown.trim();
  if (!input.file && !markdown) throw new Error("Attach a file or write the content.");
  let filePath: string | null = null;
  if (input.file) {
    checkFile(input.file, MODERATOR_MAX_FILE_BYTES);
    filePath = `${input.subjectId}/${crypto.randomUUID()}${fileExtension(input.file)}`;
    const { error } = await supabase.storage
      .from("resources")
      .upload(filePath, input.file, { contentType: fileContentType(input.file) });
    if (error) throw new Error("Could not upload the file. Please try again.");
  }
  const { error } = await supabase.from("resources").insert({
    ...fields,
    file_size_bytes: input.file?.size ?? fields.file_size_bytes,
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
  if (draft.type === "pyq") {
    if (!draft.session.trim()) throw new Error("Add an exam session/year for this PYQ.");
    if (!draft.exam_type.trim()) throw new Error("Choose an exam type for this PYQ.");
  }
  if (!fields.composer_name) throw new Error("Enter the composer's name.");
  const { error } = await supabase.from("resources").update({ ...fields, subject_id: subjectId }).eq("id", id);
  fail(error);
}

export async function deleteResource(r: Pick<Resource, "id" | "file_bucket" | "file_path">): Promise<void> {
  const { error } = await supabase.from("resources").delete().eq("id", r.id);
  fail(error);
  if (r.file_path) await supabase.storage.from(r.file_bucket || "resources").remove([r.file_path]);
}

export async function setAdsEnabled(enabled: boolean): Promise<void> {
  const { error } = await supabase.from("site_settings").update({ ads_enabled: enabled }).eq("id", true);
  fail(error);
}

/* ---------- Student contributions (pending until a moderator publishes them) ---------- */

/**
 * A student proposes a brand-new subject with their upload. It is inserted as
 * `status = 'pending'` and stays hidden from the public until a moderator
 * approves it. The id is generated here because guests cannot read a pending
 * row back (the public select policy only exposes approved subjects).
 */
export async function proposeSubject(input: { name: string; code: string; branch: string; year: number }): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error("Enter the subject name.");
  if (!BRANCHES.some((b) => b.key === input.branch)) throw new Error("Choose a branch.");
  const id = crypto.randomUUID();
  const { error } = await supabase.from("subjects").insert({
    id,
    name,
    code: input.code.trim(),
    branch: input.branch,
    branches: [input.branch],
    year: input.year,
    slug: `${input.branch}-y${input.year}-${slugify(name)}`,
    status: "pending",
  });
  if (error) {
    if (error.code === "23505") throw new Error("That subject already exists — pick it from the list.");
    throw new Error(error.message ?? "Could not add the new subject.");
  }
  return id;
}

/** A visitor's contribution: PDF to the inbox bucket, row waiting as `status = 'pending'`. */
export async function submitForReview(input: {
  subjectId?: string;
  /** Set instead of `subjectId` to propose a brand-new subject along with the upload. */
  newSubject?: { name: string; code: string; branch: string; year: number };
  draft: ResourceDraft;
  file: File;
}): Promise<void> {
  const fields = toResourceFields(input.draft);
  if (!input.draft.title.trim()) throw new Error("Give your upload a title.");
  if (!fields.composer_name) throw new Error("Add your name so we can credit you.");
  checkFile(input.file, SUBMISSION_MAX_FILE_BYTES);
  // A proposed subject is created first, so the upload can point at its new id.
  const subjectId = input.newSubject ? await proposeSubject(input.newSubject) : (input.subjectId ?? "").trim();
  if (!subjectId) throw new Error("Choose a subject.");
  const filePath = `${subjectId}/${crypto.randomUUID()}${fileExtension(input.file)}`;
  const { error: uploadError } = await supabase.storage
    .from(SUBMISSION_BUCKET)
    .upload(filePath, input.file, { contentType: fileContentType(input.file) });
  if (uploadError) throw new Error("Could not upload the file. Please try again.");
  // No .select(): guests are not allowed to read pending rows back.
  const { error } = await supabase.from("resources").insert({
    ...fields,
    file_size_bytes: input.file.size,
    subject_id: subjectId,
    content_md: null,
    file_bucket: SUBMISSION_BUCKET,
    file_path: filePath,
    status: "pending",
  });
  fail(error);
}

export async function fetchPendingResources() {
  const { data, error } = await supabase
    .from("resources")
    .select("*, subjects(slug, name, branches, year, status)")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(500);
  fail(error);
  return data ?? [];
}
export type PendingResource = Awaited<ReturnType<typeof fetchPendingResources>>[number];

export const pendingResourcesQuery = () =>
  queryOptions({ queryKey: ["moderator", "pending"], queryFn: fetchPendingResources });

/** A short-lived link so a moderator can inspect a pending PDF before deciding. */
export async function pendingPreviewUrl(filePath: string): Promise<string> {
  const { data, error } = await supabase.storage.from(SUBMISSION_BUCKET).createSignedUrl(filePath, 300);
  if (error || !data?.signedUrl) throw new Error(error?.message ?? "Could not open the preview.");
  return data.signedUrl;
}

/** Publishes a pending contribution: moves the PDF into the public bucket, then marks it approved. */
export async function approveResource(input: {
  resource: Pick<Resource, "id" | "file_path">;
  subjectId: string;
  draft: ResourceDraft;
}): Promise<void> {
  const fields = toResourceFields(input.draft);
  if (input.draft.type === "pyq") {
    if (!input.draft.session.trim()) throw new Error("Add an exam session/year for this PYQ.");
    if (!input.draft.exam_type.trim()) throw new Error("Choose an exam type for this PYQ.");
  }
  if (!fields.composer_name) throw new Error("Keep the contributor's name for credit.");
  let filePath = input.resource.file_path;
  if (input.resource.file_path) {
    const { data: blob, error: downloadError } = await supabase.storage
      .from(SUBMISSION_BUCKET)
      .download(input.resource.file_path);
    if (downloadError || !blob) throw new Error("Could not read the submitted file.");
    const ext = pathExtension(input.resource.file_path) || ".pdf";
    const destination = `${input.subjectId}/${crypto.randomUUID()}${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(PUBLISHED_BUCKET)
      .upload(destination, blob, { contentType: MIME_BY_EXT[ext] ?? "application/pdf" });
    if (uploadError) throw new Error("Could not publish the file. Please try again.");
    filePath = destination;
  }
  const { error } = await supabase
    .from("resources")
    .update({
      ...fields,
      subject_id: input.subjectId,
      file_bucket: PUBLISHED_BUCKET,
      file_path: filePath,
      status: "approved",
    })
    .eq("id", input.resource.id);
  if (error) {
    // The copy landed but the row did not: drop the orphan before surfacing the error.
    if (input.resource.file_path && filePath) await supabase.storage.from(PUBLISHED_BUCKET).remove([filePath]);
    fail(error);
  }
  // Published successfully, so the inbox copy is no longer needed.
  if (input.resource.file_path) await supabase.storage.from(SUBMISSION_BUCKET).remove([input.resource.file_path]);
  // A subject proposed with this upload goes live together with the PDF.
  const { error: subjectError } = await supabase.from("subjects").update({ status: "approved" }).eq("id", input.subjectId);
  fail(subjectError);
}

/** Declines a pending contribution: drops the inbox file and marks the row rejected. */
export async function rejectResource(
  resource: Pick<Resource, "id" | "file_path" | "subject_id">,
): Promise<void> {
  const { error } = await supabase.from("resources").update({ status: "rejected" }).eq("id", resource.id);
  fail(error);
  if (resource.file_path) await supabase.storage.from(SUBMISSION_BUCKET).remove([resource.file_path]);
  // If this upload came with a brand-new subject that has nothing else on it,
  // drop that still-pending subject too so it never lingers.
  const { data: subject } = await supabase
    .from("subjects")
    .select("status")
    .eq("id", resource.subject_id)
    .maybeSingle();
  if (subject?.status !== "pending") return;
  const { count } = await supabase
    .from("resources")
    .select("id", { count: "exact", head: true })
    .eq("subject_id", resource.subject_id)
    .neq("status", "rejected");
  if ((count ?? 0) === 0) {
    const { error: subjectError } = await supabase.from("subjects").delete().eq("id", resource.subject_id);
    if (subjectError) throw new Error(subjectError.message);
  }
}
