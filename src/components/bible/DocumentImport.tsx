"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, FileUp, Loader2 } from "lucide-react";
import { readDocxHtml } from "@/lib/outlineDocs";
import {
  defaultSplit,
  ENTRY_FIELD_LIMITS,
  matchingEntry,
  MAX_ENTRY_DOC_CHARS,
  prepareDoc,
  sameSplit,
  sectionFor,
  splitDoc,
  splitOptions,
  type DocImportItem,
  type DocSection,
  type EntryKind,
  type SourceDoc,
  type Split,
} from "@/lib/documentImport";
import EntryDocument from "@/components/bible/EntryDocument";

export interface DocDraft {
  kind: EntryKind;
  doc: SourceDoc;
  /** Images in the file, which aren't kept. */
  images: number;
}

const DOCX_ACCEPT = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc";

/** What each kind of entry calls things. */
const WORDS: Record<EntryKind, { entry: string; entries: string; heading: string; summary: string; apiPath: string }> = {
  world: { entry: "entry", entries: "entries", heading: "Upload world document", summary: "One-line summary", apiPath: "world" },
  character: { entry: "character", entries: "characters", heading: "Upload character document", summary: "Role", apiPath: "characters" },
};

/** Read a .docx: throws an Error with a message to show. */
async function readDoc(file: File): Promise<{ doc: SourceDoc; images: number }> {
  const { html, title, images } = await readDocxHtml(file);
  return { doc: prepareDoc(html, title, file.name), images };
}

/**
 * A document for one existing entry (attaching or replacing its document):
 * its section of the file, or the whole file.
 */
export async function readDocumentFor(file: File, entryName: string): Promise<{ section: DocSection; fileName: string }> {
  const { doc } = await readDoc(file);
  const section = sectionFor(doc, entryName);
  if (!section.html.trim()) throw new Error("That document looks empty.");
  if (section.html.length > MAX_ENTRY_DOC_CHARS) throw new Error("That document is too long to add.");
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

/** "Upload Document (.docx)" under the Characters or World list. */
export function DocumentImportButton({ kind, onParsed }: { kind: EntryKind; onParsed: (draft: DocDraft) => void }) {
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = async (file: File) => {
    setReading(true);
    setError(null);
    try {
      onParsed({ kind, ...(await readDoc(file)) });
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
        title={`Add ${WORDS[kind].entries} from a Word document. Each section (or each row of an index table) becomes one, with its tables and headings kept.`}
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
const CATEGORY_SUGGESTIONS = ["location", "faction", "society", "culture", "creature", "lore", "magic", "technology", "religion", "item", "theme"];

interface Row {
  section: DocSection;
  include: boolean;
  name: string;
  summary: string;
  /** "" for a new entry, else the id of the entry to update. */
  target: string;
  open: boolean;
}

const rowsFor = (doc: SourceDoc, split: Split, existing: { id: string; name: string }[]): Row[] => {
  const sections = splitDoc(doc, split);
  const several = sections.some((s) => !s.preamble);
  return sections.map((section) => ({
    section,
    // An introduction to the whole document, or an index of the entries, starts unticked.
    include: !(section.preamble && several) && !section.isIndex,
    name: section.name,
    summary: section.summary,
    target: matchingEntry(existing, section.name)?.id ?? "",
    open: false,
  }));
};

/** Review the entries found in a document, then add them to the Story Bible. */
export function DocumentImportPreview({
  draft, bibleId, existing, onCancel, onImported,
}: {
  draft: DocDraft;
  bibleId: string;
  /** Entries of the same kind, which a section can update instead of adding a duplicate. */
  existing: { id: string; name: string }[];
  onCancel: () => void;
  /** The saved rows (snake_case), new and updated, in document order. */
  onImported: (rows: unknown[]) => void;
}) {
  const { doc, kind } = draft;
  const words = WORDS[kind];
  const [split, setSplit] = useState<Split>(() => defaultSplit(doc));
  const [rows, setRows] = useState<Row[]>(() => rowsFor(doc, split, existing));
  const [category, setCategory] = useState(doc.indexes.length && kind === "world" ? "creature" : "location");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(() => splitOptions(doc, words.entry), [doc, words.entry]);

  const chosen = rows.filter((r) => r.include);
  const updating = chosen.filter((r) => r.target).length;
  const adding = chosen.length - updating;
  const edit = (i: number, patch: Partial<Row>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const tooLong = chosen.find((r) => r.section.html.length > MAX_ENTRY_DOC_CHARS);
  const plural = (n: number) => `${n} ${n === 1 ? words.entry : words.entries}`;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const entries: DocImportItem[] = chosen.map((r) => ({
        ...(r.target ? { entryId: r.target } : {}),
        name: r.name.trim() || r.section.name,
        ...(kind === "world" ? { category: category.trim() || "location" } : {}),
        summary: r.summary.trim(),
        documentHtml: r.section.html,
        documentName: doc.fileName,
      }));
      const res = await fetch(`/api/bible/${bibleId}/${words.apiPath}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const data = (await res.json().catch(() => ({}))) as { entries?: unknown[]; error?: string };
      if (!res.ok || !data.entries) throw new Error(data.error ?? `The ${words.entries} couldn't be saved. Please try again.`);
      onImported(data.entries);
    } catch (err) {
      setError(err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : (err as Error).message);
      setSaving(false);
    }
  };

  const action = [adding && `Add ${plural(adding)}`, updating && `${adding ? "update" : "Update"} ${updating}`]
    .filter(Boolean)
    .join(" and ") || `Add ${words.entries}`;

  return (
    <div style={{ maxWidth: "860px", margin: "0 auto", padding: "2rem 2rem 0", display: "flex", flexDirection: "column", minHeight: "100%" }}>
      <h2 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.03em", color: "var(--text-primary)", margin: "0 0 4px" }}>
        {words.heading}
      </h2>
      <p style={{ fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", margin: "0 0 1.25rem", lineHeight: 1.6 }}>
        <strong>{doc.fileName}</strong>: each {words.entry} keeps its part of the document as written, tables and all.
        Untick anything you don&apos;t want and check the names, then add them.
        {draft.images > 0 && ` ${draft.images} image${draft.images === 1 ? " was" : "s were"} left out; images in documents aren't supported yet.`}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", marginBottom: "1rem" }}>
        {options.length > 1 && (
          <fieldset style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
            <legend style={{ ...label, marginBottom: "6px" }}>Split into {words.entries}</legend>
            {options.map((o) => (
              <label key={JSON.stringify(o.split)} style={{ display: "flex", alignItems: "center", gap: "7px", marginBottom: "4px", fontSize: "12.5px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)", cursor: "pointer" }}>
                <input
                  type="radio"
                  name="document-split"
                  checked={sameSplit(split, o.split)}
                  onChange={() => {
                    setSplit(o.split);
                    setRows(rowsFor(doc, o.split, existing));
                  }}
                />
                {o.label}
                <span style={{ color: "var(--text-dim)" }}>({plural(o.count)})</span>
              </label>
            ))}
          </fieldset>
        )}
        {kind === "world" && (
          <label style={{ display: "flex", flexDirection: "column", gap: "6px", width: "200px" }}>
            <span style={label}>Category for new entries</span>
            <input
              list="document-import-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              maxLength={ENTRY_FIELD_LIMITS.category}
              style={input}
            />
            <datalist id="document-import-categories">
              {CATEGORY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
        )}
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
              key={`${JSON.stringify(split)}-${i}`}
              style={{
                padding: "12px 14px", marginBottom: "8px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)",
                borderLeft: `3px solid ${row.include ? "var(--gold-primary)" : "var(--border-color)"}`, opacity: row.include ? 1 : 0.55,
              }}>
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                <input
                  type="checkbox"
                  checked={row.include}
                  aria-label={`Include “${row.name}”`}
                  onChange={(e) => edit(i, { include: e.target.checked })}
                  style={{ marginTop: "8px", flexShrink: 0 }}
                />
                <div style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "8px 10px" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                    <span style={label}>{row.section.preamble ? "Introduction" : row.section.isIndex ? "Index" : "Name"}</span>
                    {updates ? (
                      <span style={{ ...input, background: "transparent", border: "1px solid transparent", paddingLeft: 0, fontWeight: 600 }}>{updates.name}</span>
                    ) : (
                      <input value={row.name} maxLength={ENTRY_FIELD_LIMITS.name} onChange={(e) => edit(i, { name: e.target.value })} aria-label="Name" style={{ ...input, fontWeight: 600 }} />
                    )}
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                    <span style={label}>{words.summary}</span>
                    <input value={row.summary} maxLength={ENTRY_FIELD_LIMITS.summary} onChange={(e) => edit(i, { summary: e.target.value })} aria-label={words.summary} placeholder="Optional" style={{ ...input, fontStyle: row.summary ? "italic" : "normal" }} />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "3px", gridColumn: "1 / -1" }}>
                    <span style={label}>Save as</span>
                    <select value={row.target} onChange={(e) => edit(i, { target: e.target.value })} aria-label="Save as" style={{ ...input, cursor: "pointer" }}>
                      <option value="">A new {words.entry}</option>
                      {existing.map((e) => (
                        <option key={e.id} value={e.id}>The document for “{e.name || "Untitled"}” (replaces its document)</option>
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
                  <EntryDocument html={row.section.html} subtitle={row.summary} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ position: "sticky", bottom: 0, background: "var(--bg-primary)", borderTop: "1px solid var(--border-color)", padding: "14px 0 18px", marginTop: "8px" }}>
        {updating > 0 && (
          <p style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "var(--text-muted)" }}>
            Updated {words.entries} get the new document; their names and other details stay as they are.
          </p>
        )}
        {(error || tooLong) && (
          <p role="alert" style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "#ef4444" }}>
            {error ?? `“${tooLong!.name}” is too long to add. Split the document at a smaller heading.`}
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
