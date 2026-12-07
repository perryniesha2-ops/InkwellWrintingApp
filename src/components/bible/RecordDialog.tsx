"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, X } from "lucide-react";
import { STATUSES, statusOf, type RecordStatus } from "@/lib/outlineRecords";

/**
 * The pieces shared by the Story Bible's record boards (Outline, Characters):
 * card and form styles, the status chip, and the record dialog.
 */

export const chip: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", padding: "3px 10px", borderRadius: "999px",
  border: "1px solid var(--border-color)", color: "var(--text-secondary)", background: "transparent",
  fontSize: "11.5px", fontFamily: "var(--font-inter)", lineHeight: 1.4, whiteSpace: "nowrap",
};

export const control: React.CSSProperties = {
  width: "100%", padding: "8px 10px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)",
  color: "var(--text-primary)", fontSize: "13px", fontFamily: "var(--font-inter)", outline: "none", boxSizing: "border-box",
};

/** One-line inputs and selects: a set height, since Safari ignores padding on selects. */
export const single: React.CSSProperties = { ...control, height: "36px", padding: "0 10px" };

export const textarea: React.CSSProperties = { ...control, resize: "vertical", lineHeight: 1.6 };

export const button: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "8px 14px",
  background: "var(--bg-elevated)", border: "1px solid var(--border-color)", color: "var(--text-primary)",
  cursor: "pointer", fontSize: "12.5px", fontFamily: "var(--font-inter)", fontWeight: 600,
};

export const goldButton: React.CSSProperties = { ...button, background: "var(--gold-primary)", borderColor: "var(--gold-primary)", color: "var(--bg-primary)" };

export const linkButton: React.CSSProperties = {
  padding: 0, background: "none", border: "none", color: "var(--gold-primary)", cursor: "pointer", font: "inherit", textDecoration: "underline",
};

/** A record card on a board; retired records are dimmed. */
export const cardStyle = (retired: boolean): React.CSSProperties => ({
  padding: "18px 22px 20px", marginBottom: "12px", background: "var(--bg-surface)",
  border: "1px solid var(--border-color)", borderRadius: "10px", opacity: retired ? 0.6 : 1,
});

export const cardTitle = (retired: boolean): React.CSSProperties => ({
  fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "1.65rem", lineHeight: 1.2, color: "var(--text-primary)",
  margin: "0 0 8px", textDecoration: retired ? "line-through" : "none",
});

/** A group heading on a board ("Act I", a faction). */
export const groupHeading: React.CSSProperties = {
  fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "2.1rem", color: "var(--text-primary)", margin: "1.6rem 0 0.8rem", lineHeight: 1.1,
};

/** Text on a card, cut off after `lines` lines. */
export const cardText = (lines: number): React.CSSProperties => ({
  margin: 0, fontSize: "14px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)", lineHeight: 1.65, whiteSpace: "pre-wrap",
  display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden",
});

/** A small heading on a card ("Story impact"). */
export const cardLabel: React.CSSProperties = {
  margin: "14px 0 3px", fontSize: "13px", fontFamily: "var(--font-inter)", fontWeight: 700, color: "var(--text-primary)",
};

/** A canon status's colours: text, border, background. */
export const STATUS_TONES: Record<RecordStatus, React.CSSProperties> = {
  canon: { color: "#8cc59a", borderColor: "rgba(140,197,154,0.45)", background: "rgba(140,197,154,0.08)" },
  tentative: { color: "var(--gold-primary)", borderColor: "var(--gold-border)", background: "var(--gold-subtle)" },
  retired: { color: "var(--text-dim)", borderColor: "var(--border-color)", background: "transparent" },
};

export function StatusChip({ status }: { status: string | null | undefined }) {
  const s = statusOf(status);
  return <span style={{ ...chip, ...STATUS_TONES[s] }}>{STATUSES.find((x) => x.id === s)!.label}</span>;
}

const labelText: React.CSSProperties = { display: "block", marginBottom: "5px", fontSize: "12.5px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)" };

/** A labelled control in a record form; `id` is the control's id. */
export function FormField({ id, label, hint, wide = false, children }: { id: string; label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div style={wide ? { gridColumn: "1 / -1" } : undefined}>
      <label htmlFor={id} style={labelText}>{label}</label>
      {children}
      {hint && <span style={{ display: "block", marginTop: "4px", fontSize: "11px", fontFamily: "var(--font-inter)", color: "var(--text-dim)", lineHeight: 1.5 }}>{hint}</span>}
    </div>
  );
}

/** A collapsible group of fields in a record form, with how many are filled in. */
export function DetailSection({ title, filled = 0, defaultOpen = false, children }: {
  title: string;
  filled?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ gridColumn: "1 / -1", border: "1px solid var(--border-color)" }}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        style={{ ...button, width: "100%", justifyContent: "space-between", border: "none", background: "var(--bg-elevated)", color: "var(--text-muted)", fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase" }}>
        <span>{title}{filled > 0 && <span style={{ marginLeft: "8px", letterSpacing: 0, textTransform: "none", color: "var(--gold-primary)" }}>{filled} filled in</span>}</span>
        {open ? <ChevronUp style={{ width: "13px", height: "13px" }} /> : <ChevronDown style={{ width: "13px", height: "13px" }} />}
      </button>
      {open && <div style={{ padding: "14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 14px" }}>{children}</div>}
    </div>
  );
}

const message = (err: unknown) =>
  err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : (err as Error).message;

/**
 * A record (an outline record, a character) in a dialog: its form, then Save
 * record, and Retire record (or, once retired, Restore and Delete). Closing
 * with unsaved changes asks first. Each action closes the dialog when it
 * succeeds and shows its error when it doesn't.
 */
export function RecordDialog({
  heading, isNew, retired, dirty, retireHint, initialFocus, onClose, onSave, onRetire, onRestore, onDelete, children,
}: {
  heading: string;
  isNew: boolean;
  /** Whether the record was retired when the dialog opened. */
  retired: boolean;
  dirty: boolean;
  retireHint: string;
  /** The field to focus when the dialog opens. */
  initialFocus: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onSave: () => Promise<void>;
  onRetire: () => Promise<void>;
  onRestore: () => Promise<void>;
  onDelete: () => Promise<void>;
  /** The form's fields, laid out in two columns. */
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState<null | "save" | "retire" | "restore" | "delete">(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const headingId = useId();

  const close = () => {
    if (busy) return;
    if (dirty && !window.confirm("Discard your changes to this record?")) return;
    onClose();
  };

  // Focus the first field on open, and give focus back to what opened the dialog on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    initialFocus.current?.focus();
    return () => opener?.focus?.();
  }, [initialFocus]);

  const keyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
    if (e.key !== "Tab" || !panel.current) return;
    // Keep Tab within the dialog.
    const focusable = Array.from(panel.current.querySelectorAll<HTMLElement>("input, select, textarea, button, summary"))
      .filter((el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null);
    const [first, end] = [focusable[0], focusable[focusable.length - 1]];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      end?.focus();
    } else if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault();
      first?.focus();
    }
  };

  const run = async (what: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
      onClose();
    } catch (err) {
      setError(message(err));
      setBusy(null);
    }
  };
  const spin = <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} />;
  const rounded = { ...button, borderRadius: "8px" };

  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
      style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        onKeyDown={keyDown}
        style={{
          width: "100%", maxWidth: "720px", maxHeight: "100%", display: "flex", flexDirection: "column",
          background: "var(--bg-surface)", border: "1px solid var(--gold-border)", borderRadius: "14px", boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
        }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "16px 22px 12px", borderBottom: "1px solid var(--border-color)" }}>
          <h2 id={headingId} style={{ flex: 1, margin: 0, fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "1.6rem", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {heading}
          </h2>
          <button onClick={close} aria-label="Close" style={{ ...button, padding: "6px", background: "transparent", border: "none", color: "var(--text-muted)" }}>
            <X style={{ width: "16px", height: "16px" }} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 16px", alignContent: "start" }}>
          {children}
        </div>

        <div style={{ padding: "12px 22px 16px", borderTop: "1px solid var(--border-color)" }}>
          {error && (
            <p role="alert" style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "#ef4444", lineHeight: 1.5 }}>{error}</p>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {!isNew && !retired && (
              <button onClick={() => void run("retire", onRetire)} disabled={!!busy} title={retireHint} style={rounded}>
                {busy === "retire" && spin} Retire record
              </button>
            )}
            {!isNew && retired && !confirmDelete && (
              <>
                <button onClick={() => void run("restore", onRestore)} disabled={!!busy} style={rounded}>
                  {busy === "restore" && spin} Restore record
                </button>
                <button onClick={() => setConfirmDelete(true)} disabled={!!busy} style={{ ...rounded, color: "#ef4444", borderColor: "rgba(239,68,68,0.4)", background: "transparent" }}>
                  Delete
                </button>
              </>
            )}
            {confirmDelete && (
              <span role="alertdialog" aria-label="Delete record" style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)" }}>
                Delete this record for good?
                <button onClick={() => void run("delete", onDelete)} disabled={!!busy} style={{ ...rounded, background: "#dc2626", borderColor: "#dc2626", color: "#fff" }}>
                  {busy === "delete" && spin} Delete
                </button>
                <button onClick={() => setConfirmDelete(false)} disabled={!!busy} style={rounded}>Keep</button>
              </span>
            )}
            <span style={{ flex: 1 }} />
            <button onClick={close} disabled={!!busy} style={{ ...rounded, background: "transparent", color: "var(--text-muted)" }}>Cancel</button>
            <button onClick={() => void run("save", onSave)} disabled={!!busy} style={{ ...goldButton, borderRadius: "8px" }}>
              {busy === "save" && spin} Save record
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
