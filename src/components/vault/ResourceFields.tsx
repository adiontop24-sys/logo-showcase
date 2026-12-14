import {
  ASSIGNMENT_LABELS,
  BRANCHES,
  EXAM_TYPE_PRESETS,
  EXAM_SESSION_PRESETS,
  FREQUENCY_TAGS,
  PYQ_YEARS,
  RESOURCE_TYPES,
  UNIT_PRESETS,
  YEARS,
  defaultTitle,
  type ResourceDraft,
  type ResourceType,
} from "@/lib/vaultStore";

import { Button } from "@/components/ui/button";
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
            onChange={(e) => {
              const type = e.target.value as ResourceType;
              onChange({ type, is_solved: type === "assignment" });
            }}
          >
            {RESOURCE_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Unit / Module">
          <select className={inputClass} value={draft.unit} onChange={(e) => onChange({ unit: e.target.value })}>
            {UNIT_PRESETS.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </select>
        </Field>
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
      <div className="grid gap-1.5">
        <span className="text-sm text-muted-foreground">
          Exam Type {draft.type === "pyq" ? "(required for PYQs)" : "(optional)"}
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Exam type">
          {EXAM_TYPE_PRESETS.map((examType) => (
            <Button
              key={examType}
              type="button"
              size="sm"
              variant={draft.exam_type === examType ? "default" : "outline"}
              aria-pressed={draft.exam_type === examType}
              onClick={() => onChange({ exam_type: examType })}
            >
              {examType}
            </Button>
          ))}
          {draft.type !== "pyq" && draft.exam_type && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ exam_type: "" })}>
              Clear
            </Button>
          )}
        </div>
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
      <div className="grid gap-2">
        <span className="text-sm text-muted-foreground">
          Exam Session / Year {draft.type === "pyq" ? "(required for PYQs)" : "(optional)"}
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Exam session presets">
          {EXAM_SESSION_PRESETS.map((session) => (
            <Button
              key={session}
              type="button"
              size="sm"
              variant={draft.session === session ? "default" : "outline"}
              aria-pressed={draft.session === session}
              onClick={() => onChange({ session })}
            >
              {session}
            </Button>
          ))}
        </div>
        <input
          className={inputClass}
          value={draft.session}
          maxLength={40}
          required={draft.type === "pyq"}
          placeholder={draft.type === "pyq" ? "Required, choose a pill or enter a custom session" : "Custom session, e.g. Odd 2025"}
          aria-label="Custom exam session or year"
          onChange={(e) => onChange({ session: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">Choose a preset or enter a custom session. Required for PYQs.</p>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          className="size-4 accent-emerald-500"
          checked={draft.is_solved}
          onChange={(e) => onChange({ is_solved: e.target.checked })}
        />
        <span>Has Solutions / Answer Key</span>
      </label>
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
            {BRANCHES.map((b) => (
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
