"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Plus, Search, X } from "lucide-react";
import { ACTS, actLabel, STATUSES, statusOf, type LinkKind, type RecordStatus } from "@/lib/outlineRecords";

/** An outline record (a row of outline_sections, camelCase). */
export interface OutlineSection {
  id: string;
  title: string;
  type?: string | null;
  orderIndex?: number | null;
  /** "What happens". */
  content?: string | null;
  povCharacter?: string | null;
  timeline?: string | null;
  location?: string | null;
  openingHook?: string | null;
  closingBeat?: string | null;
  keyEvents?: string | null;
  purpose?: string | null;
  /** "Scene goal, conflict, and notes". */
  conflict?: string | null;
  stakes?: string | null;
  secretsRevealed?: string | null;
  emotionalStart?: string | null;
  emotionalEnd?: string | null;
  readerFeels?: string | null;
  pacing?: string | null;
  themes?: string | null;
  foreshadowing?: string | null;
  callbacks?: string | null;
  craftNotes?: string | null;
  status?: string | null;
  act?: number | null;
  chapterNumber?: number | null;
  sceneNumber?: number | null;
  factionId?: string | null;
  relatedKind?: string | null;
  relatedId?: string | null;
  storyImpact?: string | null;
}

/** A record being edited: a new one has no id yet. */
export type RecordDraft = Omit<OutlineSection, "id"> & { id?: string };

/** A Story Bible record an outline record can link to. */
export interface LinkTarget {
  kind: LinkKind;
  id: string;
  name: string;
  /** What it is, for "Linked · Faction": Character, a world entry's category, Timeline, Note. */
  label: string;
}

const LINK_GROUPS: { kind: LinkKind; label: string }[] = [
  { kind: "character", label: "Characters" },
  { kind: "world", label: "World" },
  { kind: "timeline", label: "Timeline" },
  { kind: "note", label: "Notes" },
];

const last = Number.MAX_SAFE_INTEGER;
/** Story order within an act: chapter, then scene, then the order they were added. */
const byPlace = (a: OutlineSection, b: OutlineSection) =>
  (a.chapterNumber ?? last) - (b.chapterNumber ?? last) ||
  (a.sceneNumber ?? last) - (b.sceneNumber ?? last) ||
  (a.orderIndex ?? 0) - (b.orderIndex ?? 0);

/** Records grouped by act, in story order; records without an act come last. */
export function groupByAct(records: OutlineSection[]): { act: number | null; label: string; records: OutlineSection[] }[] {
  const acts = [...new Set(records.map((r) => r.act ?? null))].sort((a, b) => (a ?? last) - (b ?? last));
  return acts.map((act) => ({
    act,
    label: act === null ? "Not placed in an act" : actLabel(act),
    records: records.filter((r) => (r.act ?? null) === act).sort(byPlace),
  }));
}

/** "Chapter 3 · Scene 2", or "" without either. */
export const placeLabel = (r: OutlineSection) =>
  [r.chapterNumber != null && `Chapter ${r.chapterNumber}`, r.sceneNumber != null && `Scene ${r.sceneNumber}`].filter(Boolean).join(" · ");

const STATUS_TONES: Record<RecordStatus, React.CSSProperties> = {
  canon: { color: "#8cc59a", borderColor: "rgba(140,197,154,0.45)", background: "rgba(140,197,154,0.08)" },
  tentative: { color: "var(--gold-primary)", borderColor: "var(--gold-border)", background: "var(--gold-subtle)" },
  retired: { color: "var(--text-dim)", borderColor: "var(--border-color)", background: "transparent" },
};

const chip: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", padding: "3px 10px", borderRadius: "999px",
  border: "1px solid var(--border-color)", color: "var(--text-secondary)", background: "transparent",
  fontSize: "11.5px", fontFamily: "var(--font-inter)", lineHeight: 1.4, whiteSpace: "nowrap",
};

const control: React.CSSProperties = {
  width: "100%", padding: "8px 10px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)",
  color: "var(--text-primary)", fontSize: "13px", fontFamily: "var(--font-inter)", outline: "none", boxSizing: "border-box",
};

/** One-line inputs and selects: a set height, since Safari ignores padding on selects. */
const single: React.CSSProperties = { ...control, height: "36px", padding: "0 10px" };

const button: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "8px 14px",
  background: "var(--bg-elevated)", border: "1px solid var(--border-color)", color: "var(--text-primary)",
  cursor: "pointer", fontSize: "12.5px", fontFamily: "var(--font-inter)", fontWeight: 600,
};

const goldButton: React.CSSProperties = { ...button, background: "var(--gold-primary)", borderColor: "var(--gold-primary)", color: "var(--bg-primary)" };

// ── Board ───────────────────────────────────────────────

/**
 * The outline as record cards grouped by act, with search and filters. "Open
 * record" edits a record in a dialog.
 */
export default function OutlineBoard({
  records, factions, links, characterNames, openId, onOpen, onSave, onDelete, onOpenLink,
}: {
  records: OutlineSection[];
  /** World entries with the category "faction". */
  factions: { id: string; name: string }[];
  links: LinkTarget[];
  characterNames: string[];
  /** The record open in the dialog: an id, "new", or null. */
  openId: string | null;
  onOpen: (id: string | null) => void;
  /** Add or update a record. Throws an Error with a message to show. */
  onSave: (draft: RecordDraft) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenLink: (kind: LinkKind, id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [faction, setFaction] = useState("all");
  const [status, setStatus] = useState<"active" | "all" | RecordStatus>("active");
  const [act, setAct] = useState("all");

  const factionName = useMemo(() => new Map(factions.map((f) => [f.id, f.name])), [factions]);
  const linkFor = (r: OutlineSection) => links.find((l) => l.kind === r.relatedKind && l.id === r.relatedId);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = records.filter((r) => {
    const s = statusOf(r.status);
    if (status === "active" ? s === "retired" : status !== "all" && s !== status) return false;
    if (faction === "none" ? r.factionId && factionName.has(r.factionId) : faction !== "all" && r.factionId !== faction) return false;
    if (act === "none" ? r.act != null : act !== "all" && String(r.act) !== act) return false;
    if (!words.length) return true;
    const text = [r.title, r.content, r.conflict, r.storyImpact, r.povCharacter, r.factionId && factionName.get(r.factionId), linkFor(r)?.name]
      .filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const groups = groupByAct(shown);
  const retiredHidden = status === "active" ? records.filter((r) => statusOf(r.status) === "retired").length : 0;
  const filtered = query || faction !== "all" || status !== "active" || act !== "all";
  const acts = [...new Set([...ACTS, ...records.flatMap((r) => (r.act != null ? [r.act] : []))])].sort((a, b) => a - b);

  const open = openId === "new" ? null : records.find((r) => r.id === openId) ?? null;
  const newDraft: RecordDraft = {
    title: "",
    status: "tentative",
    act: act !== "all" && act !== "none" ? Number(act) : null,
    factionId: faction !== "all" && faction !== "none" ? faction : null,
    orderIndex: records.reduce((n, r) => Math.max(n, (r.orderIndex ?? 0) + 1), 0),
  };

  const select: React.CSSProperties = { ...single, width: "auto", minWidth: "150px", cursor: "pointer" };

  return (
    <div style={{ maxWidth: "980px", margin: "0 auto", padding: "2rem 2rem 3rem" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "12px", marginBottom: "1rem" }}>
        <h2 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.03em", color: "var(--text-primary)", margin: 0, flex: 1 }}>
          Outline
          <span style={{ marginLeft: "10px", fontSize: "13px", fontWeight: 500, letterSpacing: 0, color: "var(--text-dim)" }}>
            {records.length} {records.length === 1 ? "record" : "records"}
          </span>
        </h2>
        <button onClick={() => onOpen("new")} style={goldButton}>
          <Plus style={{ width: "13px", height: "13px" }} /> New record
        </button>
      </div>

      {records.length > 0 && (
        <div role="search" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "0.5rem" }}>
          <label style={{ position: "relative", flex: "1 1 240px", minWidth: "200px" }}>
            <Search aria-hidden style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", width: "13px", height: "13px", color: "var(--text-dim)" }} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search records" aria-label="Search records" style={{ ...single, paddingLeft: "30px" }} />
          </label>
          {factions.length > 0 && (
            <select value={faction} onChange={(e) => setFaction(e.target.value)} aria-label="Faction" style={select}>
              <option value="all">All factions</option>
              {factions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              <option value="none">No faction</option>
            </select>
          )}
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status" style={select}>
            <option value="active">Active statuses</option>
            <option value="all">All statuses</option>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select value={act} onChange={(e) => setAct(e.target.value)} aria-label="Act" style={select}>
            <option value="all">All acts</option>
            {acts.map((a) => <option key={a} value={String(a)}>{actLabel(a)}</option>)}
            <option value="none">Not placed in an act</option>
          </select>
        </div>
      )}
      {retiredHidden > 0 && (
        <p style={{ margin: "0 0 0.5rem", fontSize: "11.5px", fontFamily: "var(--font-inter)", color: "var(--text-dim)" }}>
          {retiredHidden} retired {retiredHidden === 1 ? "record is" : "records are"} hidden.{" "}
          <button onClick={() => setStatus("all")} style={{ padding: 0, background: "none", border: "none", color: "var(--gold-primary)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}>
            Show {retiredHidden === 1 ? "it" : "them"}
          </button>
        </p>
      )}

      {records.length === 0 && (
        <div style={{ padding: "3rem 1rem", textAlign: "center", fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", lineHeight: 1.7 }}>
          No outline records yet. Add one for each scene or story beat (what happens, its act, chapter and scene, and its impact on the story), or upload an outline from Word.
        </div>
      )}
      {records.length > 0 && shown.length === 0 && (
        <div style={{ padding: "2.5rem 1rem", textAlign: "center", fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)" }}>
          No records match.{" "}
          {filtered && (
            <button
              onClick={() => { setQuery(""); setFaction("all"); setStatus("active"); setAct("all"); }}
              style={{ padding: 0, background: "none", border: "none", color: "var(--gold-primary)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}>
              Clear the search and filters
            </button>
          )}
        </div>
      )}

      {groups.map((g) => (
        <section key={g.act ?? "none"} aria-label={g.label}>
          <h3 style={{ fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "2.1rem", color: "var(--text-primary)", margin: "1.6rem 0 0.8rem", lineHeight: 1.1 }}>
            {g.label}
          </h3>
          {g.records.map((r) => (
            <RecordCard
              key={r.id}
              record={r}
              faction={r.factionId ? factionName.get(r.factionId) : undefined}
              link={linkFor(r)}
              onOpen={() => onOpen(r.id)}
              onOpenLink={onOpenLink}
            />
          ))}
        </section>
      ))}

      {openId && (openId === "new" || open) && (
        <RecordDialog
          key={openId}
          initial={open ?? newDraft}
          factions={factions}
          links={links}
          characterNames={characterNames}
          onClose={() => onOpen(null)}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}

function RecordCard({ record: r, faction, link, onOpen, onOpenLink }: {
  record: OutlineSection;
  faction?: string;
  link?: LinkTarget;
  onOpen: () => void;
  onOpenLink: (kind: LinkKind, id: string) => void;
}) {
  const status = statusOf(r.status);
  const place = placeLabel(r);
  const text: React.CSSProperties = { margin: 0, fontSize: "14px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)", lineHeight: 1.65, whiteSpace: "pre-wrap" };
  return (
    <article
      aria-label={r.title || "Untitled record"}
      style={{
        padding: "18px 22px 20px", marginBottom: "12px", background: "var(--bg-surface)",
        border: "1px solid var(--border-color)", borderRadius: "10px", opacity: status === "retired" ? 0.6 : 1,
      }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "10px" }}>
        <span style={{ ...chip, ...STATUS_TONES[status] }}>{STATUSES.find((s) => s.id === status)!.label}</span>
        {faction && <span style={chip}>{faction}</span>}
        {r.act != null && <span style={chip}>{actLabel(r.act)}</span>}
        {place && <span style={chip}>{place}</span>}
        {r.povCharacter?.trim() && <span style={chip}>POV · {r.povCharacter.trim()}</span>}
      </div>
      <h4 style={{ fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "1.65rem", lineHeight: 1.2, color: "var(--text-primary)", margin: "0 0 8px", textDecoration: status === "retired" ? "line-through" : "none" }}>
        {r.title || "Untitled record"}
      </h4>
      {r.content?.trim() && (
        <p style={{ ...text, display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{r.content.trim()}</p>
      )}
      {r.storyImpact?.trim() && (
        <>
          <p style={{ margin: "14px 0 3px", fontSize: "13px", fontFamily: "var(--font-inter)", fontWeight: 700, color: "var(--text-primary)" }}>Story impact</p>
          <p style={{ ...text, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{r.storyImpact.trim()}</p>
        </>
      )}
      {link && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", marginTop: "16px" }}>
          <span style={chip}>Linked · {link.label}</span>
          <button onClick={() => onOpenLink(link.kind, link.id)} title={`Go to “${link.name}”`} style={{ ...button, borderRadius: "8px" }}>
            {link.name}
          </button>
        </div>
      )}
      <button onClick={onOpen} style={{ ...button, borderRadius: "8px", marginTop: link ? "12px" : "16px" }}>Open record</button>
    </article>
  );
}

// ── Record dialog ───────────────────────────────────────

/** The older, more detailed outline fields, kept under "More details". */
const MORE: { key: keyof OutlineSection; label: string; long?: boolean }[] = [
  { key: "type", label: "Type" },
  { key: "timeline", label: "Timeline" },
  { key: "location", label: "Location" },
  { key: "pacing", label: "Pacing" },
  { key: "openingHook", label: "Opening hook", long: true },
  { key: "keyEvents", label: "Key events", long: true },
  { key: "stakes", label: "Stakes", long: true },
  { key: "secretsRevealed", label: "Secrets revealed", long: true },
  { key: "closingBeat", label: "Closing beat", long: true },
  { key: "emotionalStart", label: "Character's emotional state (start)", long: true },
  { key: "emotionalEnd", label: "Character's emotional state (end)", long: true },
  { key: "readerFeels", label: "What the reader should feel", long: true },
  { key: "themes", label: "Themes", long: true },
  { key: "foreshadowing", label: "Foreshadowing", long: true },
  { key: "callbacks", label: "Callbacks", long: true },
  { key: "craftNotes", label: "Craft notes", long: true },
];

const labelText: React.CSSProperties = { display: "block", marginBottom: "5px", fontSize: "12.5px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)" };

/** A labelled control in the record form; `id` is the control's id. */
function FormField({ id, label, hint, wide = false, children }: { id: string; label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div style={wide ? { gridColumn: "1 / -1" } : undefined}>
      <label htmlFor={id} style={labelText}>{label}</label>
      {children}
      {hint && <span style={{ display: "block", marginTop: "4px", fontSize: "11px", fontFamily: "var(--font-inter)", color: "var(--text-dim)", lineHeight: 1.5 }}>{hint}</span>}
    </div>
  );
}

function RecordDialog({ initial, factions, links, characterNames, onClose, onSave, onDelete }: {
  initial: RecordDraft;
  factions: { id: string; name: string }[];
  links: LinkTarget[];
  characterNames: string[];
  onClose: () => void;
  onSave: (draft: RecordDraft) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<RecordDraft>(initial);
  const [busy, setBusy] = useState<null | "save" | "retire" | "restore" | "delete">(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const filledMore = MORE.filter((m) => String(initial[m.key] ?? "").trim()).length;
  const [moreOpen, setMoreOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const uid = useId();

  const isNew = !initial.id;
  const status = statusOf(draft.status);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const set = (patch: Partial<RecordDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const close = () => {
    if (busy) return;
    if (dirty && !window.confirm("Discard your changes to this record?")) return;
    onClose();
  };

  // Focus the title on open, and give focus back to what opened the dialog on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    titleInput.current?.focus();
    return () => opener?.focus?.();
  }, []);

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
      setError(err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : (err as Error).message);
      setBusy(null);
    }
  };
  const save = (patch: Partial<RecordDraft> = {}) => onSave({ ...draft, ...patch, title: draft.title?.trim() || "Untitled record" });

  const number = (value: string) => (value === "" ? null : Math.max(0, Math.floor(Number(value))));
  const linkValue = draft.relatedKind && draft.relatedId ? `${draft.relatedKind}:${draft.relatedId}` : "";
  const linkMissing = linkValue && !links.some((l) => `${l.kind}:${l.id}` === linkValue);
  const factionMissing = draft.factionId && !factions.some((f) => f.id === draft.factionId);
  const acts = [...new Set([...ACTS, ...(draft.act != null ? [draft.act] : [])])].sort((a, b) => a - b);
  const spin = <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} />;

  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
      style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="outline-record-heading"
        onKeyDown={keyDown}
        style={{
          width: "100%", maxWidth: "720px", maxHeight: "100%", display: "flex", flexDirection: "column",
          background: "var(--bg-surface)", border: "1px solid var(--gold-border)", borderRadius: "14px", boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
        }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "16px 22px 12px", borderBottom: "1px solid var(--border-color)" }}>
          <h2 id="outline-record-heading" style={{ flex: 1, margin: 0, fontFamily: "var(--font-cormorant)", fontWeight: 700, fontSize: "1.6rem", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {isNew ? "New record" : initial.title || "Untitled record"}
          </h2>
          <button onClick={close} aria-label="Close" style={{ ...button, padding: "6px", background: "transparent", border: "none", color: "var(--text-muted)" }}>
            <X style={{ width: "16px", height: "16px" }} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 16px", alignContent: "start" }}>
          <FormField id={`${uid}-title`} label="Title" wide>
            <input id={`${uid}-title`} ref={titleInput} value={draft.title ?? ""} onChange={(e) => set({ title: e.target.value })} placeholder="What happens, in a few words" style={single} />
          </FormField>
          <FormField
            id={`${uid}-faction`}
            label="Faction"
            hint={factions.length === 0 ? "Add factions in the World tab, with the category “faction”." : undefined}>
            <select id={`${uid}-faction`} value={draft.factionId ?? ""} onChange={(e) => set({ factionId: e.target.value || null })} style={{ ...single, cursor: "pointer" }}>
              <option value="">None</option>
              {factions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              {factionMissing && <option value={draft.factionId!}>(deleted faction)</option>}
            </select>
          </FormField>
          <FormField id={`${uid}-status`} label="Canon status" hint={STATUSES.find((s) => s.id === status)!.hint}>
            <select id={`${uid}-status`} value={status} onChange={(e) => set({ status: e.target.value })} style={{ ...single, cursor: "pointer" }}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </FormField>
          <FormField id={`${uid}-act`} label="Act">
            <select id={`${uid}-act`} value={draft.act ?? ""} onChange={(e) => set({ act: e.target.value ? Number(e.target.value) : null })} style={{ ...single, cursor: "pointer" }}>
              <option value="">Not placed yet</option>
              {acts.map((a) => <option key={a} value={a}>{actLabel(a)}</option>)}
            </select>
          </FormField>
          <FormField id={`${uid}-pov`} label="Point of view">
            <input id={`${uid}-pov`} list={`${uid}-pov-names`} value={draft.povCharacter ?? ""} onChange={(e) => set({ povCharacter: e.target.value })} style={single} />
            <datalist id={`${uid}-pov-names`}>
              {characterNames.map((n) => <option key={n} value={n} />)}
            </datalist>
          </FormField>
          <FormField id={`${uid}-chapter`} label="Chapter number">
            <input id={`${uid}-chapter`} type="number" min={0} step={1} inputMode="numeric" value={draft.chapterNumber ?? ""} onChange={(e) => set({ chapterNumber: number(e.target.value) })} style={single} />
          </FormField>
          <FormField id={`${uid}-scene`} label="Scene number">
            <input id={`${uid}-scene`} type="number" min={0} step={1} inputMode="numeric" value={draft.sceneNumber ?? ""} onChange={(e) => set({ sceneNumber: number(e.target.value) })} style={single} />
          </FormField>
          <FormField id={`${uid}-related`} label="Related record" wide>
            <select
              id={`${uid}-related`}
              value={linkValue}
              onChange={(e) => {
                const [kind, ...id] = e.target.value.split(":");
                set(kind ? { relatedKind: kind, relatedId: id.join(":") } : { relatedKind: null, relatedId: null });
              }}
              style={{ ...single, cursor: "pointer" }}>
              <option value="">None</option>
              {LINK_GROUPS.map((g) => {
                const options = links.filter((l) => l.kind === g.kind);
                return options.length > 0 && (
                  <optgroup key={g.kind} label={g.label}>
                    {options.map((l) => (
                      <option key={l.id} value={`${l.kind}:${l.id}`}>{l.name}{g.kind === "world" ? ` (${l.label})` : ""}</option>
                    ))}
                  </optgroup>
                );
              })}
              {linkMissing && <option value={linkValue}>(deleted record)</option>}
            </select>
          </FormField>
          <FormField id={`${uid}-content`} label="What happens" wide>
            <textarea id={`${uid}-content`} value={draft.content ?? ""} onChange={(e) => set({ content: e.target.value })} rows={3} style={{ ...control, resize: "vertical", lineHeight: 1.6 }} />
          </FormField>
          <FormField id={`${uid}-conflict`} label="Scene goal, conflict, and notes" wide>
            <textarea id={`${uid}-conflict`} value={draft.conflict ?? ""} onChange={(e) => set({ conflict: e.target.value })} rows={3} style={{ ...control, resize: "vertical", lineHeight: 1.6 }} />
          </FormField>
          <FormField id={`${uid}-impact`} label="Story impact" wide>
            <textarea id={`${uid}-impact`} value={draft.storyImpact ?? ""} onChange={(e) => set({ storyImpact: e.target.value })} rows={3} placeholder="What this changes or sets in motion" style={{ ...control, resize: "vertical", lineHeight: 1.6 }} />
          </FormField>

          <div style={{ gridColumn: "1 / -1", border: "1px solid var(--border-color)" }}>
            <button
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              style={{ ...button, width: "100%", justifyContent: "space-between", border: "none", background: "var(--bg-elevated)", color: "var(--text-muted)", fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              <span>More details{filledMore > 0 && <span style={{ marginLeft: "8px", letterSpacing: 0, textTransform: "none", color: "var(--gold-primary)" }}>{filledMore} filled in</span>}</span>
              {moreOpen ? <ChevronUp style={{ width: "13px", height: "13px" }} /> : <ChevronDown style={{ width: "13px", height: "13px" }} />}
            </button>
            {moreOpen && (
              <div style={{ padding: "14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 14px" }}>
                {MORE.map((m) => (
                  <FormField key={m.key} id={`${uid}-${m.key}`} label={m.label} wide={m.long}>
                    {m.long ? (
                      <textarea id={`${uid}-${m.key}`} value={String(draft[m.key] ?? "")} onChange={(e) => set({ [m.key]: e.target.value })} rows={2} style={{ ...control, resize: "vertical", lineHeight: 1.6 }} />
                    ) : (
                      <input id={`${uid}-${m.key}`} value={String(draft[m.key] ?? "")} onChange={(e) => set({ [m.key]: e.target.value })} style={single} />
                    )}
                  </FormField>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: "12px 22px 16px", borderTop: "1px solid var(--border-color)" }}>
          {error && (
            <p role="alert" style={{ margin: "0 0 10px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "#ef4444", lineHeight: 1.5 }}>{error}</p>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {!isNew && initial.status !== "retired" && (
              <button onClick={() => void run("retire", () => save({ status: "retired" }))} disabled={!!busy} title="Hide it from the outline without deleting it" style={{ ...button, borderRadius: "8px" }}>
                {busy === "retire" && spin} Retire record
              </button>
            )}
            {!isNew && initial.status === "retired" && !confirmDelete && (
              <>
                <button onClick={() => void run("restore", () => save({ status: "tentative" }))} disabled={!!busy} style={{ ...button, borderRadius: "8px" }}>
                  {busy === "restore" && spin} Restore record
                </button>
                <button onClick={() => setConfirmDelete(true)} disabled={!!busy} style={{ ...button, borderRadius: "8px", color: "#ef4444", borderColor: "rgba(239,68,68,0.4)", background: "transparent" }}>
                  Delete
                </button>
              </>
            )}
            {confirmDelete && (
              <span role="alertdialog" aria-label="Delete record" style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)" }}>
                Delete this record for good?
                <button onClick={() => void run("delete", () => onDelete(initial.id!))} disabled={!!busy} style={{ ...button, borderRadius: "8px", background: "#dc2626", borderColor: "#dc2626", color: "#fff" }}>
                  {busy === "delete" && spin} Delete
                </button>
                <button onClick={() => setConfirmDelete(false)} disabled={!!busy} style={{ ...button, borderRadius: "8px" }}>Keep</button>
              </span>
            )}
            <span style={{ flex: 1 }} />
            <button onClick={close} disabled={!!busy} style={{ ...button, borderRadius: "8px", background: "transparent", color: "var(--text-muted)" }}>Cancel</button>
            <button onClick={() => void run("save", () => save())} disabled={!!busy} style={{ ...goldButton, borderRadius: "8px" }}>
              {busy === "save" && spin} Save record
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
