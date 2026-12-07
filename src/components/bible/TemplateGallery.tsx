"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { LayoutList, Loader2, X } from "lucide-react";
import { OUTLINE_TEMPLATES, countBeats, templateRecords, type OutlineTemplate } from "@/lib/outlineTemplates";
import { actLabel } from "@/lib/outlineRecords";

/**
 * Story structures to start an outline from. Applying one adds an outline
 * record per beat, in its act, and can also add the beats to the manuscript
 * as chapters.
 */
export default function TemplateGallery({ onClose, onAddRecords, onAddChapters, existingRecords }: {
  onClose: () => void;
  /** Add the template's outline records. Throws an Error with a message to show. */
  onAddRecords: (template: OutlineTemplate) => Promise<void>;
  /** Add the template's beats to the manuscript as chapters. Throws an Error with a message to show. */
  onAddChapters: (template: OutlineTemplate) => Promise<void>;
  /** How many outline records there are already. */
  existingRecords: number;
}) {
  const [selected, setSelected] = useState<OutlineTemplate>(OUTLINE_TEMPLATES[0]);
  const [withChapters, setWithChapters] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The template whose records were added when adding its chapters failed, so trying again adds only the chapters.
  const [recordsAddedFor, setRecordsAddedFor] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  const records = templateRecords(selected);
  const acts = [...new Set(records.map((r) => r.act))];
  const { chapters, scenes } = countBeats(selected);

  // Focus the dialog on open, and give focus back on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const message = (err: unknown) =>
    err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : (err as Error).message;

  const apply = async () => {
    setApplying(true);
    setError(null);
    try {
      if (recordsAddedFor !== selected.id) await onAddRecords(selected);
    } catch (err) {
      setError(message(err));
      setApplying(false);
      return;
    }
    try {
      if (withChapters) await onAddChapters(selected);
      onClose();
    } catch (err) {
      setRecordsAddedFor(selected.id);
      setError(`The outline records were added, but the chapters couldn't be added to the manuscript: ${message(err)} Try again, or untick that option and close.`);
      setApplying(false);
    }
  };

  return createPortal(
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget && !applying) onClose(); }}
      style={{ position: "fixed", inset: 0, zIndex: 9000, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
      <motion.div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-gallery-heading"
        tabIndex={-1}
        onKeyDown={(e) => { if (e.key === "Escape" && !applying) { e.preventDefault(); onClose(); } }}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          width: "min(960px, 100%)", height: "min(660px, 100%)", display: "flex", flexDirection: "column", outline: "none",
          background: "var(--bg-surface)", border: "1px solid var(--border-color)", boxShadow: "0 24px 64px rgba(0,0,0,0.5)",
        }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px 0 20px", height: "52px", borderBottom: "1px solid var(--border-color)", flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <LayoutList style={{ width: "15px", height: "15px", color: "var(--gold-primary)" }} />
            <span id="template-gallery-heading" style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "15px", color: "var(--text-primary)" }}>Outline Templates</span>
          </div>
          <button onClick={onClose} disabled={applying} aria-label="Close" style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", display: "flex", padding: "4px" }}>
            <X style={{ width: "15px", height: "15px" }} />
          </button>
        </div>

        <div style={{ flex: 1, minHeight: 0, display: "flex", flexWrap: "wrap" }}>
          {/* Template list */}
          <div style={{ flex: "1 1 260px", maxWidth: "100%", borderRight: "1px solid var(--border-color)", overflowY: "auto", padding: "8px", maxHeight: "100%" }}>
            {OUTLINE_TEMPLATES.map((t) => {
              const active = t.id === selected.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelected(t)}
                  aria-pressed={active}
                  style={{
                    display: "block", width: "100%", textAlign: "left", padding: "10px 12px", marginBottom: "2px",
                    background: active ? "var(--gold-subtle)" : "transparent", cursor: "pointer",
                    border: "none", borderLeft: active ? "2px solid var(--gold-primary)" : "2px solid transparent",
                  }}>
                  <div style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 600, fontSize: "13px", color: active ? "var(--gold-primary)" : "var(--text-primary)" }}>{t.name}</div>
                  <div style={{ fontFamily: "var(--font-inter)", fontSize: "11.5px", color: "var(--text-dim)", lineHeight: 1.45, marginTop: "2px" }}>{t.summary}</div>
                </button>
              );
            })}
          </div>

          {/* Preview: the records it adds, by act */}
          <div style={{ flex: "2 1 400px", minWidth: 0, display: "flex", flexDirection: "column", maxHeight: "100%" }}>
            <div style={{ padding: "20px 24px 8px", flexShrink: 0 }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "20px", letterSpacing: "-0.02em", color: "var(--text-primary)" }}>{selected.name}</h2>
              <p style={{ margin: "6px 0 0", fontFamily: "var(--font-inter)", fontSize: "12.5px", color: "var(--text-muted)", lineHeight: 1.5 }}>
                <strong style={{ color: "var(--text-secondary)" }}>Best for:</strong> {selected.bestFor}
              </p>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "0 24px 16px" }}>
              {acts.map((act) => (
                <section key={act} aria-label={actLabel(act)}>
                  <h3 style={{ margin: "14px 0 4px", fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "1.35rem", color: "var(--text-primary)" }}>{actLabel(act)}</h3>
                  <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
                    {records.filter((r) => r.act === act).map((r) => (
                      <li key={r.title} style={{ padding: "8px 0 8px 12px", borderLeft: "1px solid var(--gold-border)" }}>
                        <div style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "13px", color: "var(--text-primary)" }}>
                          {r.chapterNumber != null && <span style={{ color: "var(--text-dim)", fontWeight: 600 }}>Chapter {r.chapterNumber} · </span>}
                          {r.title}
                        </div>
                        <p style={{ margin: "3px 0 0", fontFamily: "var(--font-inter)", fontSize: "12px", lineHeight: 1.55, color: "var(--text-muted)" }}>{r.guidance}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
            <div style={{ padding: "12px 24px", borderTop: "1px solid var(--border-color)", flexShrink: 0 }}>
              <p style={{ margin: "0 0 8px", fontFamily: "var(--font-inter)", fontSize: "11.5px", color: "var(--text-dim)", lineHeight: 1.5 }}>
                Adds {records.length} outline records, placed in {acts.length === 1 ? actLabel(acts[0]) : `${actLabel(acts[0])}–${actLabel(acts[acts.length - 1]).replace("Act ", "")}`}
                {existingRecords > 0 ? ", alongside your existing records" : ""}. Each shows its beat guide until you fill it in.
              </p>
              <label style={{ display: "flex", alignItems: "flex-start", gap: "8px", margin: "0 0 10px", fontFamily: "var(--font-inter)", fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1.5, cursor: "pointer" }}>
                <input type="checkbox" checked={withChapters} onChange={(e) => setWithChapters(e.target.checked)} style={{ marginTop: "2px" }} />
                <span>
                  Also add them to the manuscript as {chapters} chapters{scenes ? ` and ${scenes} scenes` : ""}, after any you have, with each beat guide shown while you write.
                </span>
              </label>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "12px", flexWrap: "wrap" }}>
                {error && (
                  <span role="alert" style={{ flex: "1 1 240px", fontFamily: "var(--font-inter)", fontSize: "12px", color: "#ef4444", lineHeight: 1.5 }}>{error}</span>
                )}
                <button
                  onClick={() => void apply()}
                  disabled={applying}
                  className="btn-gold"
                  style={{ padding: "8px 16px", fontSize: "13px", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                  {applying && <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} />}
                  {recordsAddedFor === selected.id ? (withChapters ? "Add the chapters" : "Done") : "Use this template"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
