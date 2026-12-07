"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, ChevronUp, ExternalLink, Lightbulb } from "lucide-react";
import { useCollapsibleGroups } from "@/hooks/useCollapsibleGroups";
import {
  groupByAct, placeLabel, recordsForChapter, STATUSES, statusOf, type OutlineSection,
} from "@/lib/outlineRecords";
import { STATUS_TONES } from "@/components/bible/RecordDialog";

const font: React.CSSProperties = { fontFamily: "var(--font-inter)" };
const tag: React.CSSProperties = {
  ...font, display: "inline-flex", alignItems: "center", padding: "1px 7px", borderRadius: "999px", border: "1px solid var(--border-color)",
  fontSize: "10.5px", lineHeight: 1.5, color: "var(--text-muted)", whiteSpace: "nowrap",
};
const text: React.CSSProperties = { ...font, margin: 0, fontSize: "12px", lineHeight: 1.6, color: "var(--text-secondary)", whiteSpace: "pre-wrap", overflowWrap: "anywhere" };
const smallLink: React.CSSProperties = {
  ...font, padding: 0, background: "none", border: "none", cursor: "pointer", fontSize: "11px", color: "var(--gold-primary)", textDecoration: "underline",
};
const fieldLabel: React.CSSProperties = { ...font, margin: "10px 0 2px", fontSize: "10.5px", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-dim)" };

/**
 * The Story Bible's outline records, by act, in the editor's Outline panel.
 * Acts start collapsed, except the one with the chapter being written, whose
 * records are marked and scrolled to; acts opened or closed by hand stay that
 * way. A record opens to show all its fields.
 */
export default function OutlineRecordsView({ records, documentId, chapterTitle, names, readOnly }: {
  records: OutlineSection[];
  documentId: string;
  /** The chapter or scene open in the editor, to mark its records. */
  chapterTitle: string;
  /** Story Bible names by "character:<id>" and "world:<id>", for factions and linked records. */
  names: Map<string, string>;
  readOnly: boolean;
}) {
  const [showRetired, setShowRetired] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const list = useRef<HTMLDivElement>(null);
  const acts = useCollapsibleGroups(`prosr-outline-acts:editor:${documentId}`);

  const retired = records.filter((r) => statusOf(r.status) === "retired").length;
  const shown = showRetired ? records : records.filter((r) => statusOf(r.status) !== "retired");
  const groups = groupByAct(shown);
  const current = new Set(recordsForChapter(shown, chapterTitle).map((r) => r.id));
  const actKey = (act: number | null) => String(act ?? "none");
  const holdsCurrent = (g: (typeof groups)[number]) => g.records.some((r) => current.has(r.id));
  const isOpen = (g: (typeof groups)[number]) => acts.isOpen(actKey(g.act), holdsCurrent(g));
  const allOpen = groups.every(isOpen);
  const firstCurrent = groups.filter(isOpen).flatMap((g) => g.records).find((r) => current.has(r.id))?.id ?? null;

  // Bring the open chapter's records into view.
  useEffect(() => {
    if (!firstCurrent) return;
    list.current?.querySelector(`[data-record-id="${CSS.escape(firstCurrent)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [firstCurrent]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div ref={list}>
      <p style={{ ...font, margin: "0 0 4px", fontSize: "11px", color: "var(--text-dim)" }}>
        {shown.length} {shown.length === 1 ? "record" : "records"} from the Story Bible
        {current.size > 0 && ` · ${current.size} for this chapter`}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", margin: "0 0 4px" }}>
        {groups.length > 1 && (
          <button onClick={() => acts.setOpen(groups.map((g) => actKey(g.act)), !allOpen)} style={smallLink}>
            {allOpen ? "Collapse all acts" : "Expand all acts"}
          </button>
        )}
        {retired > 0 && (
          <button onClick={() => setShowRetired((s) => !s)} style={smallLink}>
            {showRetired ? "Hide retired records" : `Show ${retired} retired ${retired === 1 ? "record" : "records"}`}
          </button>
        )}
      </div>

      {groups.map((g) => {
        const open = isOpen(g);
        const Chevron = open ? ChevronDown : ChevronRight;
        return (
        <section key={actKey(g.act)} aria-label={g.label}>
          <h3 style={{ margin: "10px 0 6px" }}>
            <button
              onClick={() => acts.setOpen([actKey(g.act)], !open)}
              aria-expanded={open}
              style={{ display: "flex", alignItems: "center", gap: "6px", width: "100%", padding: "2px 0", background: "none", border: "none", cursor: "pointer", textAlign: "left" }}>
              <Chevron aria-hidden style={{ width: "14px", height: "14px", flexShrink: 0, color: "var(--text-dim)" }} />
              <span style={{ fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "1.25rem", lineHeight: 1.2, color: "var(--text-primary)" }}>{g.label}</span>
              <span style={{ ...font, marginLeft: "auto", fontSize: "11px", fontWeight: 400, color: holdsCurrent(g) ? "var(--gold-primary)" : "var(--text-dim)", whiteSpace: "nowrap" }}>
                {holdsCurrent(g) && !open ? "This chapter · " : ""}{g.records.length} {g.records.length === 1 ? "record" : "records"}
              </span>
            </button>
          </h3>
          {open && g.records.map((r) => (
            <RecordCard
              key={r.id}
              record={r}
              isCurrent={current.has(r.id)}
              open={expanded.has(r.id)}
              onToggle={() => toggle(r.id)}
              names={names}
              editHref={readOnly ? null : `/bible/${documentId}?tab=outline&record=${encodeURIComponent(r.id)}`}
            />
          ))}
        </section>
        );
      })}
    </div>
  );
}

function RecordCard({ record: r, isCurrent, open, onToggle, names, editHref }: {
  record: OutlineSection;
  isCurrent: boolean;
  open: boolean;
  onToggle: () => void;
  names: Map<string, string>;
  editHref: string | null;
}) {
  const status = statusOf(r.status);
  const place = placeLabel(r);
  const faction = r.factionId ? names.get(`world:${r.factionId}`) : undefined;
  const related = r.relatedKind && r.relatedId ? names.get(`${r.relatedKind}:${r.relatedId}`) : undefined;
  const content = r.content?.trim();
  const guide = r.purpose?.trim();
  const details: [string, string | null | undefined][] = [
    ["Scene goal, conflict, and notes", r.conflict],
    ["Story impact", r.storyImpact],
    ["Faction", faction],
    ["Related record", related],
    ["Location", r.location],
    ["Timeline", r.timeline],
    ["Stakes", r.stakes],
    ["Key events", r.keyEvents],
    ["Opening hook", r.openingHook],
    ["Closing beat", r.closingBeat],
    ["Secrets revealed", r.secretsRevealed],
    ["What the reader should feel", r.readerFeels],
    ["Foreshadowing", r.foreshadowing],
    ["Craft notes", r.craftNotes],
  ];
  const filled = details.filter(([, v]) => v?.trim());

  return (
    <article
      data-record-id={r.id}
      aria-label={r.title || "Untitled record"}
      style={{
        marginBottom: "8px", padding: "9px 11px 10px", background: isCurrent ? "var(--gold-subtle)" : "transparent",
        border: `1px solid ${isCurrent ? "var(--gold-border)" : "var(--border-color)"}`,
        borderLeft: `2px solid ${isCurrent ? "var(--gold-primary)" : "var(--border-color)"}`,
        opacity: status === "retired" ? 0.6 : 1,
      }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "5px" }}>
        {isCurrent && <span style={{ ...tag, color: "var(--gold-primary)", borderColor: "var(--gold-border)" }}>This chapter</span>}
        <span style={{ ...tag, ...STATUS_TONES[status] }}>{STATUSES.find((s) => s.id === status)!.label}</span>
        {place && <span style={tag}>{place}</span>}
        {r.povCharacter?.trim() && <span style={tag}>POV · {r.povCharacter.trim()}</span>}
      </div>
      <button
        onClick={onToggle}
        aria-expanded={open}
        style={{ display: "flex", alignItems: "flex-start", gap: "6px", width: "100%", padding: 0, background: "none", border: "none", cursor: "pointer", textAlign: "left" }}>
        <span style={{
          flex: 1, minWidth: 0, fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "13px", lineHeight: 1.35, color: "var(--text-primary)",
          overflowWrap: "anywhere", textDecoration: status === "retired" ? "line-through" : "none",
        }}>
          {r.title || "Untitled record"}
        </span>
        {open
          ? <ChevronUp aria-hidden style={{ width: "13px", height: "13px", marginTop: "2px", flexShrink: 0, color: "var(--text-dim)" }} />
          : <ChevronDown aria-hidden style={{ width: "13px", height: "13px", marginTop: "2px", flexShrink: 0, color: "var(--text-dim)" }} />}
      </button>

      {content ? (
        <p style={{ ...text, marginTop: "4px", ...(open ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}>{content}</p>
      ) : guide && (
        <BeatGuide guide={guide} clamp={!open} />
      )}

      {open && (
        <div>
          {content && guide && <div style={{ marginTop: "8px" }}><BeatGuide guide={guide} clamp={false} /></div>}
          {filled.map(([label, value]) => (
            <div key={label}>
              <p style={fieldLabel}>{label}</p>
              <p style={text}>{value!.trim()}</p>
            </div>
          ))}
          {!content && !guide && filled.length === 0 && (
            <p style={{ ...text, marginTop: "6px", color: "var(--text-dim)", fontStyle: "italic" }}>Nothing written for this record yet.</p>
          )}
          {editHref && (
            <a href={editHref} target="_blank" rel="noopener"
              style={{ ...font, display: "inline-flex", alignItems: "center", gap: "5px", marginTop: "10px", fontSize: "11.5px", fontWeight: 600, color: "var(--gold-primary)", textDecoration: "none" }}>
              <ExternalLink aria-hidden style={{ width: "11px", height: "11px" }} /> Edit in Story Bible
            </a>
          )}
        </div>
      )}
    </article>
  );
}

function BeatGuide({ guide, clamp }: { guide: string; clamp: boolean }) {
  return (
    <div style={{ display: "flex", gap: "6px", marginTop: "5px", padding: "6px 8px", background: "var(--gold-subtle)", borderLeft: "2px solid var(--gold-border)" }}>
      <Lightbulb aria-hidden style={{ width: "11px", height: "11px", flexShrink: 0, marginTop: "3px", color: "var(--gold-primary)" }} />
      <p style={{ ...text, fontSize: "11.5px", lineHeight: 1.55, ...(clamp ? { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" } : {}) }}>
        <span style={{ fontSize: "10px", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--gold-primary)", marginRight: "5px" }}>Beat guide</span>
        {guide}
      </p>
    </div>
  );
}
