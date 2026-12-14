import {
  ASSIGNMENT_LABELS,
  BRANCHES,
  FREQUENCY_TAGS,
  PYQ_YEARS,
  RESOURCE_TYPES,
  YEARS,
  defaultTitle,
  type ResourceDraft,
  type ResourceType,
} from "@/lib/vaultStore";

import { Field, inputClass } from "./ui";

/** Type, the details that depend on it, and who composed it. Shared by publishing and editing. */
export function ResourceFields({
  draft,
  onChange,
}: {
  draft: ResourceDraft;
  onChange: (patch: Partial<ResourceDraft>) => void;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type">
          <select
            className={inputClass}
            value={draft.type}
            onChange={(e) => onChange({ type: e.target.value as ResourceType })}
          >
            {RESOURCE_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        {draft.type === "notes" && (
          <Field label="Unit">
            <select className={inputClass} value={draft.unit} onChange={(e) => onChange({ unit: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map((u) => (
                <option key={u} value={u}>
                  Unit {u}
                </option>
              ))}
            </select>
          </Field>
        )}
        {draft.type === "pyq" && (
          <Field label="Exam">
            <select
              className={inputClass}
              value={draft.exam_type}
              onChange={(e) => onChange({ exam_type: e.target.value === "Sem" ? "Sem" : "CT" })}
            >
              <option value="CT">CT (Mid-Sem)</option>
              <option value="Sem">Sem (End-Sem)</option>
            </select>
          </Field>
        )}
        {draft.type === "assignment" && (
          <Field label="Label">
            <select
              className={inputClass}
              value={draft.assignment_label}
              onChange={(e) => onChange({ assignment_label: e.target.value })}
            >
              {ASSIGNMENT_LABELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {draft.type === "pyq" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Exam year">
            <select
              className={inputClass}
              value={draft.exam_year}
              onChange={(e) => onChange({ exam_year: Number(e.target.value) })}
            >
              {PYQ_YEARS.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </Field>
          <Field label="Frequency tag">
            <select
              className={inputClass}
              value={draft.frequency_tag}
              onChange={(e) => onChange({ frequency_tag: e.target.value })}
            >
              <option value="">None</option>
              {FREQUENCY_TAGS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
        </div>
      )}
      {draft.type === "assignment" && (
        <Field label="Status">
          <select
            className={inputClass}
            value={draft.solved ? "solved" : "questions"}
            onChange={(e) => onChange({ solved: e.target.value === "solved" })}
          >
            <option value="solved">✅ Solved PDF</option>
            <option value="questions">📄 Questions Only</option>
          </select>
        </Field>
      )}
      <Field label="Title">
        <input
          className={inputClass}
          value={draft.title}
          maxLength={200}
          placeholder={defaultTitle(draft)}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Composer name">
          <input
            className={inputClass}
            value={draft.composer_name}
            maxLength={80}
            onChange={(e) => onChange({ composer_name: e.target.value })}
          />
        </Field>
        <Field label="Composer branch">
          <select
            className={inputClass}
            value={draft.composer_branch}
            onChange={(e) => onChange({ composer_branch: e.target.value })}
          >
            <option value="">—</option>
            {BRANCHES.filter((b) => b.key !== "common").map((b) => (
              <option key={b.key}>{b.label}</option>
            ))}
            {draft.composer_branch && !BRANCHES.some((b) => b.label === draft.composer_branch) && (
              <option>{draft.composer_branch}</option>
            )}
          </select>
        </Field>
        <Field label="Composer year">
          <select
            className={inputClass}
            value={draft.composer_year}
            onChange={(e) => onChange({ composer_year: e.target.value })}
          >
            <option value="">—</option>
            {YEARS.map((y) => (
              <option key={y.value}>{y.label}</option>
            ))}
            {draft.composer_year && !YEARS.some((y) => y.label === draft.composer_year) && (
              <option>{draft.composer_year}</option>
            )}
          </select>
        </Field>
      </div>
      <Field label="Composer social link (optional)">
        <input
          className={inputClass}
          value={draft.composer_social}
          maxLength={300}
          placeholder="https://"
          onChange={(e) => onChange({ composer_social: e.target.value })}
        />
      </Field>
    </div>
  );
}
