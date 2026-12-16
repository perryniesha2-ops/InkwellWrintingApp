"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import EntryDocument from "@/components/bible/EntryDocument";
import { fileExtension, formatBytes, isDocument, type NoteAttachment } from "@/lib/notes";
import { canOpenInBrowser, canShowText, openNoteDocument, readNoteDocumentText, type DocumentText } from "@/lib/noteDocuments";

const small: React.CSSProperties = { fontSize: "12px", fontFamily: "var(--font-inter)" };
const iconButton: React.CSSProperties = {
  ...small, color: "var(--text-muted)", background: "none", border: "1px solid var(--border-color)",
  cursor: "pointer", display: "flex", alignItems: "center", gap: "5px", padding: "4px 9px",
};

type Loaded = { state: "loading" } | { state: "done"; doc: DocumentText } | { state: "error"; message: string };

/** One document: a header with open/download, then its text when it can be shown. */
function NoteDocument({ attachment: a }: { attachment: NoteAttachment }) {
  const readable = canShowText(a);
  const [expanded, setExpanded] = useState(true);
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [openError, setOpenError] = useState<string | null>(null);

  // Keyed on the file, not the object: saving the note replaces the objects.
  const { path, name } = a;
  useEffect(() => {
    if (!readable) return;
    let cancelled = false;
    readNoteDocumentText({ path, name }).then(
      (doc) => { if (!cancelled) setLoaded({ state: "done", doc }); },
      (err: unknown) => { if (!cancelled) setLoaded({ state: "error", message: err instanceof Error ? err.message : `${name} couldn't be loaded.` }); },
    );
    return () => { cancelled = true; };
  }, [path, name, readable]);

  const open = async (mode: "open" | "download") => setOpenError(await openNoteDocument(a, mode));

  return (
    <section style={{ border: "1px solid var(--border-color)", background: "var(--bg-surface)" }}>
      <header style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", borderBottom: readable && expanded ? "1px solid var(--border-color)" : "none" }}>
        {readable ? (
          <button onClick={() => setExpanded((x) => !x)} aria-expanded={expanded} title={expanded ? "Hide text" : "Show text"}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--text-muted)", display: "flex" }}>
            {expanded ? <ChevronDown style={{ width: "15px", height: "15px" }} /> : <ChevronRight style={{ width: "15px", height: "15px" }} />}
          </button>
        ) : null}
        <span aria-hidden style={{
          flexShrink: 0, width: "32px", height: "32px", display: "flex", alignItems: "center", justifyContent: "center",
          background: "var(--gold-subtle)", color: "var(--gold-primary)", fontSize: "9px", fontWeight: 700,
          fontFamily: "var(--font-inter)", letterSpacing: "0.04em", textTransform: "uppercase",
        }}>
          {fileExtension(a.name) || <FileText style={{ width: "14px", height: "14px" }} />}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "14px", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {a.name}
          </div>
          <div style={{ ...small, fontSize: "11px", color: "var(--text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {[formatBytes(a.size), a.caption.trim()].filter(Boolean).join(" · ") || "Document"}
          </div>
        </div>
        {canOpenInBrowser(a) && (
          <button onClick={() => void open("open")} style={iconButton}>
            <ExternalLink style={{ width: "12px", height: "12px" }} /> Open
          </button>
        )}
        <button onClick={() => void open("download")} style={iconButton} title={`Download ${a.name}`}>
          <Download style={{ width: "12px", height: "12px" }} />{canOpenInBrowser(a) ? null : " Download"}
        </button>
      </header>
      {openError && <p style={{ ...small, margin: "8px 12px 0", color: "#ef4444" }}>{openError}</p>}
      {readable && expanded && (
        <div style={{ padding: "14px 16px", maxHeight: "640px", overflowY: "auto" }}>
          {loaded.state === "loading" ? (
            <p style={{ ...small, margin: 0, color: "var(--text-dim)", display: "flex", alignItems: "center", gap: "8px" }}>
              <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} /> Loading text…
            </p>
          ) : loaded.state === "error" ? (
            <p style={{ ...small, margin: 0, color: "#ef4444" }}>{loaded.message}</p>
          ) : "html" in loaded.doc ? (
            <EntryDocument html={loaded.doc.html} />
          ) : (
            <div style={{ fontFamily: "var(--font-inter)", fontSize: "14px", lineHeight: 1.65, color: "var(--text-secondary)", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {loaded.doc.text}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * The documents attached to a note (uploaded in the editor's Notes panel),
 * with the text of Word, text, Markdown and CSV files shown in place.
 */
export default function NoteDocuments({ attachments }: { attachments: NoteAttachment[] | null | undefined }) {
  const docs = (attachments ?? []).filter(isDocument);
  if (docs.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "2rem" }}>
      <div style={{ fontSize: "10px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-dim)" }}>
        Documents
      </div>
      {docs.map((a) => <NoteDocument key={a.path} attachment={a} />)}
    </div>
  );
}
