"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { actLabel, type OutlineSection } from "@/lib/outlineRecords";
import type { ImportedRecord } from "@/lib/outlineRecordImport";

/** Chapters found in an uploaded outline, waiting to be reviewed and added as records. */
export interface RecordImportDraft {
  outlineTitle: string;
  records: ImportedRecord[];
  /** Headings after the last chapter that were left out ("Open questions and continuity notes"). */
  skipped: string[];
}

const label: React.CSSProperties = {
  fontSize: "10px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.08em",
  textTransform: "uppercase", color: "var(--text-dim)",
};
const chip: React.CSSProperties = {
  fontSize: "11px", fontFamily: "var(--font-inter)", color: "var(--text-dim)", whiteSpace: "nowrap",
};
const inlineInput: React.CSSProperties = {
  width: "100%", background: "transparent", border: "1px solid transparent", outline: "none", padding: "2px 4px", margin: "0 -4px",
  fontFamily: "var(--font-inter)", fontWeight: 600, fontSize: "13.5px", color: "var(--text-primary)",
};

/** Is this chapter already in the outline, from an earlier import of the same text? */
const alreadyAdded = (record: ImportedRecord, existing: OutlineSection[]) =>
  existing.some((r) => r.chapterNumber === record.chapterNumber && (r.content ?? "").trim() === record.content);

/** Review the chapters found in an outline, then add them as outline records. */
export function OutlineRecordImportPreview({
  draft, existing, onCancel, onAdd,
}: {
  draft: RecordImportDraft;
  /** The outline records already in the Story Bible. */
  existing: OutlineSection[];
  onCancel: () => void;
  /** Add the chosen records. Throws an Error with a message to show. */
  onAdd: (records: ImportedRecord[]) => Promise<void>;
}) {
  const [rows, setRows] = useState(() => draft.records.map((record) => ({ record, include: !alreadyAdded(record, existing) })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = rows.filter((r) => r.include);
  const repeats = rows.length - rows.filter((r) => !alreadyAdded(r.record, existing)).length;
  const sameChapter = chosen.filter((r) => r.record.chapterNumber != null && existing.some((e) => e.chapterNumber === r.record.chapterNumber)).length;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onAdd(chosen.map((r) => r.record));
    } catch (err) {
      setError(err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : (err as Error).message);
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: "820px", margin: "0 auto", padding: "2rem 2rem 0", display: "flex", flexDirection: "column", minHeight: "100%" }}>
      <h2 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.03em", color: "var(--text-primary)", margin: "0 0 4px" }}>
        Add chapters as records
      </h2>
      <p style={{ fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", margin: "0 0 1.25rem", lineHeight: 1.6 }}>
        Found {draft.records.length} chapter{draft.records.length === 1 ? "" : "s"} in <strong>{draft.outlineTitle}</strong>. Each becomes a
        record in its act, with its chapter number, point of view, and its beats under What happens. Untick anything you don&apos;t want and fix any titles, then add them.
        {draft.skipped.length > 0 && <> Left out, after the last chapter: {draft.skipped.map((s) => `“${s}”`).join(", ")}.</>}
        {repeats > 0 && <> {repeats} {repeats === 1 ? "chapter is" : "chapters are"} already in your outline from an earlier import, so {repeats === 1 ? "it's" : "they're"} unticked.</>}
      </p>

      <label style={{ display: "flex", alignItems: "center", gap: "6px", ...label, cursor: "pointer", marginBottom: "8px" }}>
        <input
          type="checkbox"
          checked={chosen.length === rows.length}
          ref={(el) => {
            if (el) el.indeterminate = chosen.length > 0 && chosen.length < rows.length;
          }}
          onChange={(e) => setRows((list) => list.map((r) => ({ ...r, include: e.target.checked })))}
        />
        {chosen.length} of {rows.length} selected
      </label>

      <div style={{ flex: 1 }}>
        {rows.map(({ record, include }, i) => (
          <div
            key={i}
            style={{
              display: "flex", gap: "12px", padding: "12px 14px", marginBottom: "8px",
              background: "var(--bg-elevated)", border: "1px solid var(--border-color)",
              borderLeft: `3px solid ${include ? "var(--gold-primary)" : "var(--border-color)"}`,
              opacity: include ? 1 : 0.5,
            }}>
            <input
              type="checkbox"
              checked={include}
              aria-label={`Include “${record.title}”`}
              onChange={(e) => setRows((list) => list.map((r, j) => (j === i ? { ...r, include: e.target.checked } : r)))}
              style={{ marginTop: "4px", flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginBottom: "2px" }}>
                {record.chapterNumber != null && (
                  <span style={{ ...chip, fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "12px", color: "var(--gold-primary)" }}>
                    Chapter {record.chapterNumber}
                  </span>
                )}
                {record.act != null && <span style={chip}>{actLabel(record.act)}</span>}
                {record.povCharacter && <span style={chip}>POV · {record.povCharacter}</span>}
              </div>
              <input
                value={record.title}
                onChange={(e) => setRows((list) => list.map((r, j) => (j === i ? { ...r, record: { ...r.record, title: e.target.value } } : r)))}
                onFocus={(e) => { e.target.style.borderColor = "var(--gold-border)"; }}
                onBlur={(e) => { e.target.style.borderColor = "transparent"; }}
                aria-label="Record title"
                style={inlineInput}
              />
              {record.content && (
                <p style={{
                  margin: "2px 0 0", fontSize: "12.5px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", lineHeight: 1.55,
                  whiteSpace: "pre-wrap", display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden",
                }}>
                  {record.content}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <div style={{ position: "sticky", bottom: 0, background: "var(--bg-primary)", borderTop: "1px solid var(--border-color)", padding: "14px 0 18px", marginTop: "8px" }}>
        {sameChapter > 0 && (
          <p style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)" }}>
            {sameChapter} of the chosen chapters already {sameChapter === 1 ? "has a record" : "have records"}. The new ones are added alongside; nothing is replaced.
          </p>
        )}
        {error && (
          <p role="alert" style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "#ef4444" }}>{error}</p>
        )}
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            onClick={() => void save()}
            disabled={saving || chosen.length === 0}
            style={{
              display: "flex", alignItems: "center", gap: "6px", padding: "8px 16px", border: "none",
              background: "var(--gold-primary)", color: "var(--bg-primary)", cursor: chosen.length ? "pointer" : "not-allowed",
              fontSize: "12.5px", fontFamily: "var(--font-inter)", fontWeight: 600, opacity: saving || !chosen.length ? 0.6 : 1,
            }}>
            {saving && <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} />}
            Add {chosen.length} record{chosen.length === 1 ? "" : "s"}
          </button>
          <button
            onClick={onCancel}
            disabled={saving}
            style={{ padding: "8px 14px", background: "transparent", border: "1px solid var(--border-color)", color: "var(--text-muted)", cursor: "pointer", fontSize: "12.5px", fontFamily: "var(--font-inter)", fontWeight: 600 }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
