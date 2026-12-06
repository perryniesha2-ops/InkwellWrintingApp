"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, FileUp, Loader2 } from "lucide-react";
import { readDocxHtml } from "@/lib/outlineDocs";
import {
  defaultSplitLevel,
  matchingEntry,
  MAX_WORLD_DOC_CHARS,
  prepareWorldDoc,
  sectionFor,
  splitWorldDoc,
  WORLD_FIELD_LIMITS,
  type WorldDoc,
  type WorldImportItem,
  type WorldSection,
} from "@/lib/worldImport";
import WorldDocument from "@/components/bible/WorldDocument";

export interface WorldDraft {
  doc: WorldDoc;
  /** Images in the file, which aren't kept. */
  images: number;
}

const DOCX_ACCEPT = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc";

/** Read a .docx for the world: throws an Error with a message to show. */
async function readWorldDoc(file: File): Promise<WorldDraft> {
  const { html, title, images } = await readDocxHtml(file);
  return { doc: prepareWorldDoc(html, title, file.name), images };
}

/**
 * A document for one existing entry (attaching or replacing its document):
 * the section with the entry's name, or the whole document.
 */
export async function readDocumentFor(file: File, entryTitle: string): Promise<{ section: WorldSection; fileName: string }> {
  const { doc } = await readWorldDoc(file);
  const section = sectionFor(doc, entryTitle);
  if (!section.html.trim()) throw new Error("That document looks empty.");
  if (section.html.length > MAX_WORLD_DOC_CHARS) throw new Error("That document is too long to add.");
  return { section, fileName: file.name };
}

/** A hidden file input for .docx files; `open` shows the picker. */
export function useDocxPicker(onFile: (file: File) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept={DOCX_ACCEPT}
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onFile(file);
      }}
    />
  );
  return { input, open: () => ref.current?.click() };
}

/** "Upload Document (.docx)" under the World list. */
export function WorldImportButton({ onParsed }: { onParsed: (draft: WorldDraft) => void }) {
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const read = async (file: File) => {
    setReading(true);
    setError(null);
    try {
      onParsed(await readWorldDoc(file));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setReading(false);
    }
  };
  const picker = useDocxPicker((file) => void read(file));

  return (
    <div style={{ padding: "8px" }}>
      {picker.input}
      <button
        onClick={picker.open}
        disabled={reading}
        title="Add world entries from a Word document. Each section becomes an entry, with its tables and headings kept."
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: "8px", padding: "8px 10px",
          background: "transparent", border: "1px dashed var(--gold-border)", cursor: "pointer",
          color: "var(--gold-primary)", fontSize: "12px", fontFamily: "var(--font-inter)",
        }}>
        {reading ? <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} /> : <FileUp style={{ width: "13px", height: "13px" }} />}
        {reading ? "Reading…" : "Upload Document (.docx)"}
      </button>
      {error && (
        <p role="alert" style={{ margin: "6px 2px 0", fontSize: "11px", fontFamily: "var(--font-inter)", color: "#ef4444", lineHeight: 1.5 }}>
          {error}
        </p>
      )}
    </div>
  );
}

const label: React.CSSProperties = {
  fontSize: "10px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.08em",
  textTransform: "uppercase", color: "var(--text-dim)",
};
const input: React.CSSProperties = {
  width: "100%", padding: "6px 8px", background: "var(--bg-primary)", border: "1px solid var(--border-color)",
  color: "var(--text-primary)", fontSize: "12.5px", fontFamily: "var(--font-inter)", outline: "none",
};
const CATEGORY_SUGGESTIONS = ["location", "faction", "society", "culture", "lore", "magic", "technology", "religion", "item", "theme"];

interface Row {
  section: WorldSection;
  include: boolean;
  title: string;
  oneLine: string;
  /** "" for a new entry, else the id of the entry to update. */
  target: string;
  open: boolean;
}

const rowsFor = (doc: WorldDoc, level: number | null, existing: { id: string; title: string }[]): Row[] => {
  const sections = splitWorldDoc(doc, level);
  const several = sections.filter((s) => !s.preamble).length > 0;
  return sections.map((section) => ({
    section,
    // Text before the first heading is usually an introduction to the whole document.
    include: !(section.preamble && several),
    title: section.title,
    oneLine: section.subtitle,
    target: matchingEntry(existing, section.title)?.id ?? "",
    open: false,
  }));
};

/** Review the entries found in a document, then add them to the World. */
export function WorldImportPreview({
  draft, bibleId, existing, onCancel, onImported,
}: {
  draft: WorldDraft;
  bibleId: string;
  /** The World's entries, which a section can update instead of adding a duplicate. */
  existing: { id: string; title: string }[];
  onCancel: () => void;
  /** The saved rows (snake_case), new and updated, in document order. */
  onImported: (rows: unknown[]) => void;
}) {
  const { doc } = draft;
  const [level, setLevel] = useState<number | null>(() => defaultSplitLevel(doc));
  const [rows, setRows] = useState<Row[]>(() => rowsFor(doc, level, existing));
  const [category, setCategory] = useState("location");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The ways to split this document, and how many entries each gives.
  const options = useMemo(
    () => [
      ...doc.levels.map((l) => ({
        level: l.level as number | null,
        label: `At each heading like “${l.example.length > 40 ? `${l.example.slice(0, 40)}…` : l.example}”`,
        // Not counting an introduction, which starts unticked.
        count: splitWorldDoc(doc, l.level).filter((sec) => !sec.preamble).length,
      })),
      { level: null as number | null, label: "Keep it as one entry", count: 1 },
    ],
    [doc],
  );

  const chosen = rows.filter((r) => r.include);
  const updating = chosen.filter((r) => r.target).length;
  const adding = chosen.length - updating;
  const edit = (i: number, patch: Partial<Row>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const tooLong = chosen.find((r) => r.section.html.length > MAX_WORLD_DOC_CHARS);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const entries: WorldImportItem[] = chosen.map((r) => ({
        ...(r.target ? { entryId: r.target } : {}),
        title: r.title.trim() || r.section.title,
        category: category.trim() || "location",
        oneLine: r.oneLine.trim(),
        documentHtml: r.section.html,
        documentName: doc.fileName,
      }));
      const res = await fetch(`/api/bible/${bibleId}/world/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const data = (await res.json().catch(() => ({}))) as { entries?: unknown[]; error?: string };
      if (!res.ok || !data.entries) throw new Error(data.error ?? "The entries couldn't be saved. Please try again.");
      onImported(data.entries);
    } catch (err) {
      setError(err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : (err as Error).message);
      setSaving(false);
    }
  };

  const action = [adding && `Add ${adding} entr${adding === 1 ? "y" : "ies"}`, updating && `${adding ? "update" : "Update"} ${updating}`]
    .filter(Boolean)
    .join(" and ") || "Add entries";

  return (
    <div style={{ maxWidth: "860px", margin: "0 auto", padding: "2rem 2rem 0", display: "flex", flexDirection: "column", minHeight: "100%" }}>
      <h2 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.03em", color: "var(--text-primary)", margin: "0 0 4px" }}>
        Upload world document
      </h2>
      <p style={{ fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", margin: "0 0 1.25rem", lineHeight: 1.6 }}>
        <strong>{doc.fileName}</strong>: each entry keeps its section of the document as written, tables and all.
        Untick anything you don&apos;t want and check the names, then add them.
        {draft.images > 0 && ` ${draft.images} image${draft.images === 1 ? " was" : "s were"} left out; images in documents aren't supported yet.`}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", marginBottom: "1rem" }}>
        {options.length > 1 && (
          <fieldset style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
            <legend style={{ ...label, marginBottom: "6px" }}>Split into entries</legend>
            {options.map((o) => (
              <label key={String(o.level)} style={{ display: "flex", alignItems: "center", gap: "7px", marginBottom: "4px", fontSize: "12.5px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)", cursor: "pointer" }}>
                <input
                  type="radio"
                  name="world-split"
                  checked={level === o.level}
                  onChange={() => {
                    setLevel(o.level);
                    setRows(rowsFor(doc, o.level, existing));
                  }}
                />
                {o.label}
                <span style={{ color: "var(--text-dim)" }}>({o.count} {o.count === 1 ? "entry" : "entries"})</span>
              </label>
            ))}
          </fieldset>
        )}
        <label style={{ display: "flex", flexDirection: "column", gap: "6px", width: "200px" }}>
          <span style={label}>Category for new entries</span>
          <input
            list="world-import-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            maxLength={WORLD_FIELD_LIMITS.category}
            style={input}
          />
          <datalist id="world-import-categories">
            {CATEGORY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
        <label style={{ display: "flex", alignItems: "center", gap: "6px", ...label, cursor: "pointer" }}>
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
      </div>

      <div style={{ flex: 1 }}>
        {rows.map((row, i) => {
          const updates = existing.find((e) => e.id === row.target);
          return (
            <div
              key={`${level}-${i}`}
              style={{
                padding: "12px 14px", marginBottom: "8px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)",
                borderLeft: `3px solid ${row.include ? "var(--gold-primary)" : "var(--border-color)"}`, opacity: row.include ? 1 : 0.55,
              }}>
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                <input
                  type="checkbox"
                  checked={row.include}
                  aria-label={`Include “${row.title}”`}
                  onChange={(e) => edit(i, { include: e.target.checked })}
                  style={{ marginTop: "8px", flexShrink: 0 }}
                />
                <div style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "8px 10px" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                    <span style={label}>{row.section.preamble ? "Introduction" : "Name"}</span>
                    {updates ? (
                      <span style={{ ...input, background: "transparent", border: "1px solid transparent", paddingLeft: 0, fontWeight: 600 }}>{updates.title}</span>
                    ) : (
                      <input value={row.title} maxLength={WORLD_FIELD_LIMITS.title} onChange={(e) => edit(i, { title: e.target.value })} aria-label="Entry name" style={{ ...input, fontWeight: 600 }} />
                    )}
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                    <span style={label}>One-line summary</span>
                    <input value={row.oneLine} maxLength={WORLD_FIELD_LIMITS.oneLine} onChange={(e) => edit(i, { oneLine: e.target.value })} aria-label="One-line summary" placeholder="Optional" style={{ ...input, fontStyle: row.oneLine ? "italic" : "normal" }} />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "3px", gridColumn: "1 / -1" }}>
                    <span style={label}>Save as</span>
                    <select value={row.target} onChange={(e) => edit(i, { target: e.target.value })} aria-label="Save as" style={{ ...input, cursor: "pointer" }}>
                      <option value="">A new entry</option>
                      {existing.map((e) => (
                        <option key={e.id} value={e.id}>The document for “{e.title || "Untitled Entry"}” (replaces its document)</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              <button
                onClick={() => edit(i, { open: !row.open })}
                aria-expanded={row.open}
                style={{ display: "inline-flex", alignItems: "center", gap: "4px", margin: "8px 0 0 26px", padding: 0, background: "none", border: "none", cursor: "pointer", fontSize: "11.5px", fontFamily: "var(--font-inter)", color: "var(--text-muted)" }}>
                {row.open ? <ChevronUp style={{ width: "12px", height: "12px" }} /> : <ChevronDown style={{ width: "12px", height: "12px" }} />}
                {row.open ? "Hide" : "Preview"} ({row.section.words.toLocaleString()} words)
              </button>
              {row.open && (
                <div style={{ margin: "10px 0 0 26px", padding: "14px 16px", background: "var(--bg-primary)", border: "1px solid var(--border-color)", maxHeight: "420px", overflowY: "auto" }}>
                  <WorldDocument html={row.section.html} subtitle={row.oneLine} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ position: "sticky", bottom: 0, background: "var(--bg-primary)", borderTop: "1px solid var(--border-color)", padding: "14px 0 18px", marginTop: "8px" }}>
        {updating > 0 && (
          <p style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "var(--text-muted)" }}>
            Updated entries get the new document; their names, categories and other details stay as they are.
          </p>
        )}
        {(error || tooLong) && (
          <p role="alert" style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "#ef4444" }}>
            {error ?? `“${tooLong!.title}” is too long to add. Split the document at a smaller heading.`}
          </p>
        )}
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            onClick={() => void save()}
            disabled={saving || chosen.length === 0 || !!tooLong}
            style={{
              display: "flex", alignItems: "center", gap: "6px", padding: "8px 16px", border: "none",
              background: "var(--gold-primary)", color: "var(--bg-primary)", cursor: chosen.length ? "pointer" : "not-allowed",
              fontSize: "12.5px", fontFamily: "var(--font-inter)", fontWeight: 600, opacity: saving || !chosen.length || tooLong ? 0.6 : 1,
            }}>
            {saving && <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} />}
            {action}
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
