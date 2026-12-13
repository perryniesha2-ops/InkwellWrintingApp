"use client";

import { useState } from "react";
import { CheckSquare, Loader2, Trash2 } from "lucide-react";

interface TimelineSelectBarProps {
  total: number;
  selecting: boolean;
  selectedCount: number;
  onStart: () => void;
  onDone: () => void;
  onSelectAll: (all: boolean) => void;
  /** Delete the selected events. Throws an Error with a message to show. */
  onDelete: () => Promise<void>;
  /** What's being selected, singular: "event" (the default) or "record". */
  noun?: string;
}

const small: React.CSSProperties = { fontSize: "11px", fontFamily: "var(--font-inter)" };
const textButton: React.CSSProperties = {
  ...small, display: "inline-flex", alignItems: "center", gap: "5px", padding: "3px 6px",
  background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontWeight: 600,
};

/** Above the timeline list: "Select", then select all, delete the selected events, or finish. */
export default function TimelineSelectBar({
  total, selecting, selectedCount, onStart, onDone, onSelectAll, onDelete, noun = "event",
}: TimelineSelectBarProps) {
  const plural = (n: number) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!selecting) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "2px 10px 6px 16px" }}>
        <span style={{ ...small, color: "var(--text-dim)" }}>{plural(total)}</span>
        <button onClick={onStart} title={`Choose ${noun}s to delete several at once`} style={textButton}>
          <CheckSquare style={{ width: "12px", height: "12px" }} /> Select
        </button>
      </div>
    );
  }

  const remove = async () => {
    setDeleting(true);
    setError(null);
    try {
      await onDelete();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      // Closed either way: after an error, show it and let them choose again.
      setConfirming(false);
      setDeleting(false);
    }
  };

  const all = selectedCount === total;
  return (
    <div style={{ padding: "2px 10px 8px 16px", borderBottom: "1px solid var(--border-color)", marginBottom: "4px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <label style={{ ...small, display: "flex", alignItems: "center", gap: "6px", color: "var(--text-secondary)", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={all}
            ref={(el) => {
              if (el) el.indeterminate = selectedCount > 0 && !all;
            }}
            onChange={(e) => {
              setConfirming(false);
              onSelectAll(e.target.checked);
            }}
            aria-label={`Select all ${noun}s`}
          />
          {selectedCount ? `${selectedCount} of ${total} selected` : "Select all"}
        </label>
        <button onClick={() => { setConfirming(false); setError(null); onDone(); }} style={textButton}>Done</button>
      </div>

      {selectedCount === 0 ? (
        <p style={{ ...small, color: "var(--text-dim)", margin: "6px 0 0" }}>
          Click {noun}s to select them. Shift-click selects a range.
        </p>
      ) : confirming ? (
        <div role="alertdialog" aria-label="Confirm delete" style={{ marginTop: "8px", padding: "8px 10px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>
          <p style={{ ...small, color: "var(--text-primary)", margin: "0 0 8px", lineHeight: 1.5 }}>
            Delete {all ? `all ${plural(selectedCount)}` : plural(selectedCount)}? This can&apos;t be undone.
          </p>
          <div style={{ display: "flex", gap: "6px" }}>
            <button
              onClick={() => void remove()}
              disabled={deleting}
              style={{ ...textButton, padding: "5px 10px", background: "#dc2626", color: "#fff" }}>
              {deleting && <Loader2 className="animate-spin" style={{ width: "11px", height: "11px" }} />}
              Delete {plural(selectedCount)}
            </button>
            <button onClick={() => setConfirming(false)} disabled={deleting} style={{ ...textButton, padding: "5px 10px", border: "1px solid var(--border-color)" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => { setConfirming(true); setError(null); }}
          style={{ ...textButton, marginTop: "8px", width: "100%", justifyContent: "center", padding: "6px", border: "1px solid rgba(239,68,68,0.4)", color: "#ef4444" }}>
          <Trash2 style={{ width: "12px", height: "12px" }} /> Delete {plural(selectedCount)}
        </button>
      )}
      {error && <p role="alert" style={{ ...small, color: "#ef4444", margin: "6px 0 0" }}>{error}</p>}
    </div>
  );
}
