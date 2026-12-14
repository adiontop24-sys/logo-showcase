import { describe, expect, it } from "vitest";

import {
  BRANCHES,
  aggregateContributors,
  emptyDraft,
  formatExamType,
  formatFileSize,
  formatUnit,
  resolveExplore,
  toResourceFields,
  whatsappShareUrl,
  type ContributorItem,
} from "@/lib/vaultStore";
import { canOpenPublicly } from "@/lib/vaultFiles";

const item = (name: string, type: ContributorItem["type"]): ContributorItem => ({
  id: `${name}-${type}-${Math.random()}`,
  title: "t",
  type,
  composer_name: name,
  composer_branch: "CSE",
  composer_year: "3rd Year",
  composer_social: null,
  subject_slug: "s",
  subject_name: "S",
});

describe("contributors leaderboard", () => {
  it("ranks by number of resources and breaks down by type", () => {
    const board = aggregateContributors([
      item("Priya", "notes"),
      item("Aarav", "notes"),
      item("aarav ", "pyq"),
      item("Aarav", "cheatsheet"),
    ]);
    expect(board.map((c) => [c.rank, c.name, c.total])).toEqual([
      [1, "Aarav", 3],
      [2, "Priya", 1],
    ]);
    expect(board[0]?.counts).toEqual({ notes: 1, pyq: 1, assignment: 0, cheatsheet: 1 });
  });
});

describe("resource details", () => {
  it("keeps only the details of the chosen type", () => {
    const f = toResourceFields({
      ...emptyDraft(),
      type: "pyq",
      exam_type: "Sem",
      exam_year: 2024,
      session: " 2024-25 ",
      composer_name: "A",
    });
    expect(f).toMatchObject({
      unit: "Unit 1",
      exam_type: "End-Sem",
      exam_year: 2024,
      session: "2024-25",
      assignment_label: null,
      solved: null,
      is_solved: false,
      file_size_bytes: null,
    });
  });

  it("stores empty sessions as null for existing optional metadata", () => {
    expect(toResourceFields({ ...emptyDraft(), composer_name: "A" }).session).toBeNull();
  });

  it("normalizes legacy academic labels and formats file sizes", () => {
    expect(formatExamType("CT")).toBe("Mid-Sem");
    expect(formatExamType("Sem")).toBe("End-Sem");
    expect(formatUnit(3)).toBe("Unit 3");
    expect(formatUnit("all units")).toBe("All Units");
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe("2.4 MB");
  });
});

describe("explorer", () => {
  it("opens on CSE, 1st Year by default", () => {
    expect(resolveExplore({})).toEqual({ branch: "cse", year: 1 });
  });
  it("has no 1st Year Common branch", () => {
    expect(BRANCHES.map((b) => b.label)).toEqual([
      "CSE",
      "CSE (AI & ML)",
      "ECE",
      "EE",
      "Mechanical",
      "Manufacturing",
      "Civil",
      "Biotechnology",
    ]);
    expect(resolveExplore({ branch: "common" })).toEqual({ branch: "cse", year: 1 });
  });
});

describe("sharing", () => {
  it("builds a WhatsApp link", () => {
    expect(whatsappShareUrl("C notes https://x.y/s")).toBe("https://wa.me/?text=C%20notes%20https%3A%2F%2Fx.y%2Fs");
  });
});

describe("file access", () => {
  const file = { status: "approved", file_bucket: "resources", file_path: "s/a.pdf" };
  it("opens files of approved, published resources to everyone", () => {
    expect(canOpenPublicly(file)).toBe(true);
  });
  it("never opens pending, rejected or inbox files to the public", () => {
    expect(canOpenPublicly({ ...file, status: "pending" })).toBe(false);
    expect(canOpenPublicly({ ...file, status: "rejected" })).toBe(false);
    expect(canOpenPublicly({ ...file, file_bucket: "submissions" })).toBe(false);
    expect(canOpenPublicly(null)).toBe(false);
  });
});
