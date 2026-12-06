"use client";

import { useState } from "react";
import { FileText, FileUp, Loader2, RefreshCw, Trash2 } from "lucide-react";
import EntryDocument from "@/components/bible/EntryDocument";
import { readDocumentFor, useDocxPicker } from "@/components/bible/DocumentImport";

export interface EntryDocumentPatch {
  documentHtml: string | null;
  documentName: string | null;
  /** Set when the entry's summary (a world entry's one-line summary, a character's role) was empty. */
  summary?: string;
}

const smallButton: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: "5px", padding: "4px 9px", background: "transparent",
  border: "1px solid var(--border-color)", color: "var(--text-muted)", cursor: "pointer",
  fontSize: "11px", fontFamily: "var(--font-inter)", fontWeight: 600,
};

/**
 * A world entry's or character's uploaded document, with Replace and Remove;
 * or, for one without a document, a button to attach a Word document.
 */
export default function EntryDocumentCard({ entry, subtitle, hint, onChange, readOnly = false }: {
  entry: { name: string; summary?: string | null; documentHtml?: string | null; documentName?: string | null };
  /** A line shown in italics above the document. */
  subtitle?: string | null;
  /** The attach button's tooltip. */
  hint: string;
  /** Save the document fields. Throws an Error with a message to show. */
  onChange: (patch: EntryDocumentPatch) => Promise<void>;
  readOnly?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : (err as Error).message);
    } finally {
      setBusy(false);
      setConfirmRemove(false);
    }
  };

  const picker = useDocxPicker((file) =>
    void run(async () => {
      const { section, fileName } = await readDocumentFor(file, entry.name);
      await onChange({
        documentHtml: section.html,
        documentName: fileName,
        // Fill an empty summary from the document's subtitle line (or index row).
        ...(!entry.summary?.trim() && section.summary ? { summary: section.summary } : {}),
      });
    }),
  );

  const errorLine = error && (
    <p role="alert" style={{ margin: "8px 0 0", fontSize: "11.5px", fontFamily: "var(--font-inter)", color: "#ef4444", lineHeight: 1.5 }}>{error}</p>
  );

  if (!entry.documentHtml) {
    if (readOnly) return null;
    return (
      <div style={{ marginBottom: "1.25rem" }}>
        {picker.input}
        <button
          onClick={picker.open}
          disabled={busy}
          title={hint}
          style={{ ...smallButton, width: "100%", justifyContent: "center", padding: "8px", border: "1px dashed var(--gold-border)", color: "var(--gold-primary)", fontSize: "12px" }}>
          {busy ? <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} /> : <FileUp style={{ width: "13px", height: "13px" }} />}
          {busy ? "Reading…" : "Attach a Word document (.docx)"}
        </button>
        {errorLine}
      </div>
    );
  }

  return (
    <div style={{ marginBottom: "1.5rem", border: "1px solid var(--border-color)", background: "var(--bg-surface)" }}>
      {picker.input}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px 8px 16px", background: "var(--bg-elevated)", borderBottom: "1px solid var(--border-color)" }}>
        <FileText style={{ width: "13px", height: "13px", color: "var(--gold-primary)", flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: "11px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-muted)" }}>
          Document
          {entry.documentName && (
            <span style={{ marginLeft: "8px", fontWeight: 400, letterSpacing: 0, textTransform: "none", color: "var(--text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {entry.documentName}
            </span>
          )}
        </span>
        {!readOnly && (confirmRemove ? (
          <span role="alertdialog" aria-label="Remove document" style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)" }}>
            Remove the document?
            <button onClick={() => void run(() => onChange({ documentHtml: null, documentName: null }))} disabled={busy} style={{ ...smallButton, background: "#dc2626", borderColor: "#dc2626", color: "#fff" }}>
              {busy && <Loader2 className="animate-spin" style={{ width: "11px", height: "11px" }} />} Remove
            </button>
            <button onClick={() => setConfirmRemove(false)} disabled={busy} style={smallButton}>Cancel</button>
          </span>
        ) : (
          <>
            <button onClick={picker.open} disabled={busy} title="Replace it with a new version of the document" style={smallButton}>
              {busy ? <Loader2 className="animate-spin" style={{ width: "11px", height: "11px" }} /> : <RefreshCw style={{ width: "11px", height: "11px" }} />}
              Replace
            </button>
            <button onClick={() => { setError(null); setConfirmRemove(true); }} disabled={busy} title="Remove the document" aria-label="Remove document" style={smallButton}>
              <Trash2 style={{ width: "11px", height: "11px" }} />
            </button>
          </>
        ))}
      </div>
      <div style={{ padding: "18px 20px 8px" }}>
        {errorLine && <div style={{ marginBottom: "10px" }}>{errorLine}</div>}
        <EntryDocument html={entry.documentHtml} subtitle={subtitle} />
      </div>
    </div>
  );
}
