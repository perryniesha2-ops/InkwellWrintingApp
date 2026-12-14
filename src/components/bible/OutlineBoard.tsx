"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Download, LayoutList, Lightbulb, Loader2, Plus, Search } from "lucide-react";
import { useCollapsibleGroups } from "@/hooks/useCollapsibleGroups";
import SelectBar from "./TimelineSelectBar";
import { downloadOutlineDocx } from "@/lib/export/outlineDocx";
import { ACTS, actLabel, groupByAct, placeLabel, STATUSES, statusOf, type LinkKind, type OutlineSection, type RecordStatus } from "@/lib/outlineRecords";
import {
  button, cardLabel, cardStyle, cardText, cardTitle, chip, DetailSection, FormField, goldButton, groupHeading, linkButton,
  RecordDialog as RecordDialogShell, single, StatusChip, textarea,
} from "./RecordDialog";

export { groupByAct, placeLabel, type OutlineSection };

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

// ── Board ───────────────────────────────────────────────

/**
 * The outline as record cards grouped by act, with search and filters. Acts
 * collapse (and stay as left on this device); searching or picking an act
 * shows everything that matches. "Open record" edits a record in a dialog.
 */
export default function OutlineBoard({
  records, factions, links, characterNames, openId, onOpen, onSave, onDelete, onDeleteMany, onOpenLink, onOpenTemplates, storageKey, storyTitle,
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
  /** Delete several records; resolves to the ids deleted. Throws an Error with a message to show. */
  onDeleteMany: (ids: string[]) => Promise<string[]>;
  onOpenLink: (kind: LinkKind, id: string) => void;
  /** Show the outline templates. */
  onOpenTemplates: () => void;
  /** Where to remember which acts are collapsed (one per book). */
  storageKey: string;
  /** The book's title, for the exported outline. */
  storyTitle: string;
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
  const actGroups = useCollapsibleGroups(storageKey);
  const actKey = (a: number | null) => String(a ?? "none");
  // While searching or showing one act, everything that matches is shown.
  const allShown = words.length > 0 || act !== "all";
  const isOpen = (a: number | null) => allShown || actGroups.isOpen(actKey(a), true);
  const allOpen = groups.every((g) => isOpen(g.act));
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

  // Export every record (all but retired ones) as a Word document, whatever the filters show.
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportable = records.filter((r) => statusOf(r.status) !== "retired").length;
  const exportOutline = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await downloadOutlineDocx(records, storyTitle);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "The outline couldn't be exported.");
    } finally {
      setExporting(false);
    }
  };

  const select: React.CSSProperties = { ...single, width: "auto", minWidth: "150px", cursor: "pointer" };

  // Selecting records to delete several at once. Only records the filters
  // show count: a record hidden by a filter is never deleted with the rest.
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const lastSelected = useRef<string | null>(null);
  const ordered = groups.flatMap((g) => g.records);
  const selectedShown = ordered.filter((r) => selectedIds.has(r.id));

  const toggleSelected = (id: string, range: boolean) => {
    const next = new Set(selectedIds);
    const from = lastSelected.current ? ordered.findIndex((r) => r.id === lastSelected.current) : -1;
    const to = ordered.findIndex((r) => r.id === id);
    if (range && from >= 0 && to >= 0) {
      const add = !selectedIds.has(id);
      for (let k = Math.min(from, to); k <= Math.max(from, to); k++) {
        if (add) next.add(ordered[k].id);
        else next.delete(ordered[k].id);
      }
    } else if (next.has(id)) next.delete(id);
    else next.add(id);
    lastSelected.current = id;
    setSelectedIds(next);
  };

  const stopSelecting = () => {
    setSelecting(false);
    setSelectedIds(new Set());
    lastSelected.current = null;
  };

  const deleteSelected = async () => {
    const ids = selectedShown.map((r) => r.id);
    const deleted = new Set(await onDeleteMany(ids));
    if (deleted.size < ids.length) {
      setSelectedIds(new Set(ids.filter((id) => !deleted.has(id))));
      throw new Error(`${ids.length - deleted.size} of the records couldn't be deleted. You may not have permission to change them.`);
    }
    stopSelecting();
  };

  return (
    <div style={{ maxWidth: "980px", margin: "0 auto", padding: "2rem 2rem 3rem" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "12px", marginBottom: "1rem" }}>
        <h2 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.03em", color: "var(--text-primary)", margin: 0, flex: 1 }}>
          Outline
          <span style={{ marginLeft: "10px", fontSize: "13px", fontWeight: 500, letterSpacing: 0, color: "var(--text-dim)" }}>
            {records.length} {records.length === 1 ? "record" : "records"}
          </span>
        </h2>
        {exportable > 0 && (
          <button
            onClick={exportOutline}
            disabled={exporting}
            title={`Download all ${exportable} ${exportable === 1 ? "record" : "records"} as a Word document (retired records are left out)`}
            style={{ ...button, opacity: exporting ? 0.6 : 1 }}>
            {exporting
              ? <Loader2 className="animate-spin" style={{ width: "13px", height: "13px" }} />
              : <Download style={{ width: "13px", height: "13px", color: "var(--gold-primary)" }} />}
            Export
          </button>
        )}
        <button onClick={onOpenTemplates} title="Start from a story structure: Three Act, Save the Cat!, the Hero's Journey…" style={button}>
          <LayoutList style={{ width: "13px", height: "13px", color: "var(--gold-primary)" }} /> Templates
        </button>
        <button onClick={() => onOpen("new")} style={goldButton}>
          <Plus style={{ width: "13px", height: "13px" }} /> New record
        </button>
      </div>
      {exportError && (
        <p role="alert" style={{ margin: "0 0 0.75rem", fontSize: "12px", fontFamily: "var(--font-inter)", color: "#ef4444" }}>
          {exportError}
        </p>
      )}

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
      {shown.length > 0 && (
        <div style={{ margin: "0 -10px 0.5rem -16px" }}>
          <SelectBar
            noun="record"
            total={shown.length}
            selecting={selecting}
            selectedCount={selectedShown.length}
            onStart={() => setSelecting(true)}
            onDone={stopSelecting}
            onSelectAll={(all) => setSelectedIds(all ? new Set(shown.map((r) => r.id)) : new Set())}
            onDelete={deleteSelected}
          />
        </div>
      )}
      {(retiredHidden > 0 || (groups.length > 1 && !allShown)) && (
        <div style={{ display: "flex", alignItems: "baseline", gap: "12px", margin: "0 0 0.5rem", fontSize: "11.5px", fontFamily: "var(--font-inter)", color: "var(--text-dim)" }}>
          {retiredHidden > 0 && (
            <p style={{ margin: 0 }}>
              {retiredHidden} retired {retiredHidden === 1 ? "record is" : "records are"} hidden.{" "}
              <button onClick={() => setStatus("all")} style={linkButton}>
                Show {retiredHidden === 1 ? "it" : "them"}
              </button>
            </p>
          )}
          {groups.length > 1 && !allShown && (
            <button onClick={() => actGroups.setOpen(groups.map((g) => actKey(g.act)), !allOpen)} style={{ ...linkButton, marginLeft: "auto" }}>
              {allOpen ? "Collapse all acts" : "Expand all acts"}
            </button>
          )}
        </div>
      )}

      {records.length === 0 && (
        <div style={{ padding: "3rem 1rem", textAlign: "center", fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", lineHeight: 1.7 }}>
          <p style={{ margin: "0 0 14px" }}>
            No outline records yet. Add one for each scene or story beat (what happens, its act, chapter and scene, and its impact on the story), start from a story structure, or upload an outline from Word.
          </p>
          <button onClick={onOpenTemplates} style={button}>
            <LayoutList style={{ width: "13px", height: "13px", color: "var(--gold-primary)" }} /> Browse outline templates
          </button>
        </div>
      )}
      {records.length > 0 && shown.length === 0 && (
        <div style={{ padding: "2.5rem 1rem", textAlign: "center", fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)" }}>
          No records match.{" "}
          {filtered && (
            <button
              onClick={() => { setQuery(""); setFaction("all"); setStatus("active"); setAct("all"); }}
              style={linkButton}>
              Clear the search and filters
            </button>
          )}
        </div>
      )}

      {groups.map((g) => {
        const expanded = isOpen(g.act);
        const Chevron = expanded ? ChevronDown : ChevronRight;
        return (
        <section key={actKey(g.act)} aria-label={g.label}>
          <h3 style={groupHeading}>
            <button
              onClick={() => actGroups.setOpen([actKey(g.act)], !expanded)}
              aria-expanded={expanded}
              disabled={allShown}
              title={allShown ? undefined : expanded ? `Collapse ${g.label}` : `Expand ${g.label}`}
              style={{ display: "flex", alignItems: "center", gap: "10px", width: "100%", padding: 0, background: "none", border: "none", font: "inherit", color: "inherit", textAlign: "left", cursor: allShown ? "default" : "pointer" }}>
              <Chevron aria-hidden style={{ width: "20px", height: "20px", flexShrink: 0, color: "var(--text-dim)", opacity: allShown ? 0.4 : 1 }} />
              <span>{g.label}</span>
              <span style={{ fontFamily: "var(--font-inter)", fontWeight: 400, fontSize: "13px", color: "var(--text-dim)", alignSelf: "flex-end", marginBottom: "6px" }}>
                {g.records.length} {g.records.length === 1 ? "record" : "records"}
              </span>
            </button>
          </h3>
          {expanded && g.records.map((r) => (
            <RecordCard
              key={r.id}
              record={r}
              faction={r.factionId ? factionName.get(r.factionId) : undefined}
              link={linkFor(r)}
              onOpen={() => onOpen(r.id)}
              onOpenLink={onOpenLink}
              selecting={selecting}
              selected={selectedIds.has(r.id)}
              onToggle={(range) => toggleSelected(r.id, range)}
            />
          ))}
        </section>
        );
      })}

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

function RecordCard({ record: r, faction, link, onOpen, onOpenLink, selecting, selected, onToggle }: {
  record: OutlineSection;
  faction?: string;
  link?: LinkTarget;
  onOpen: () => void;
  onOpenLink: (kind: LinkKind, id: string) => void;
  selecting: boolean;
  selected: boolean;
  /** Select or unselect it; with range, everything since the last one clicked. */
  onToggle: (range: boolean) => void;
}) {
  const retired = statusOf(r.status) === "retired";
  const place = placeLabel(r);
  const title = r.title || "Untitled record";
  return (
    <article
      aria-label={title}
      onClick={selecting ? (e) => onToggle(e.shiftKey) : undefined}
      style={{
        ...cardStyle(retired),
        ...(selecting && {
          cursor: "pointer",
          userSelect: "none",
          outline: selected ? "2px solid var(--gold-primary)" : undefined,
          outlineOffset: "-2px",
          background: selected ? "var(--gold-subtle)" : cardStyle(retired).background,
        }),
      }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px", marginBottom: "10px" }}>
        {selecting && (
          <button
            role="checkbox"
            aria-checked={selected}
            aria-label={`Select “${title}”`}
            onClick={(e) => { e.stopPropagation(); onToggle(e.shiftKey); }}
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center", width: "16px", height: "16px", padding: 0, marginRight: "4px", cursor: "pointer",
              border: `1px solid ${selected ? "var(--gold-primary)" : "var(--border-color)"}`,
              background: selected ? "var(--gold-primary)" : "var(--bg-primary)",
            }}>
            {selected && <Check style={{ width: "11px", height: "11px", color: "var(--bg-primary)" }} />}
          </button>
        )}
        <StatusChip status={r.status} />
        {faction && <span style={chip}>{faction}</span>}
        {r.act != null && <span style={chip}>{actLabel(r.act)}</span>}
        {place && <span style={chip}>{place}</span>}
        {r.povCharacter?.trim() && <span style={chip}>POV · {r.povCharacter.trim()}</span>}
      </div>
      <h4 style={cardTitle(retired)}>{title}</h4>
      {r.content?.trim() ? (
        <p style={cardText(4)}>{r.content.trim()}</p>
      ) : r.purpose?.trim() && (
        <BeatGuide guidance={r.purpose.trim()} />
      )}
      {r.storyImpact?.trim() && (
        <>
          <p style={cardLabel}>Story impact</p>
          <p style={cardText(3)}>{r.storyImpact.trim()}</p>
        </>
      )}
      {link && !selecting && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", marginTop: "16px" }}>
          <span style={chip}>Linked · {link.label}</span>
          <button onClick={() => onOpenLink(link.kind, link.id)} title={`Go to “${link.name}”`} style={{ ...button, borderRadius: "8px" }}>
            {link.name}
          </button>
        </div>
      )}
      {!selecting && (
        <button onClick={onOpen} style={{ ...button, borderRadius: "8px", marginTop: link ? "12px" : "16px" }}>Open record</button>
      )}
    </article>
  );
}

/** A template beat's guidance: what the beat should do, as a question to answer. */
function BeatGuide({ guidance }: { guidance: string }) {
  return (
    <div style={{ display: "flex", gap: "9px", padding: "9px 12px", background: "var(--gold-subtle)", borderLeft: "2px solid var(--gold-border)" }}>
      <Lightbulb aria-hidden style={{ width: "13px", height: "13px", color: "var(--gold-primary)", flexShrink: 0, marginTop: "3px" }} />
      <p style={{ margin: 0, fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-secondary)", lineHeight: 1.55 }}>
        <span style={{ fontSize: "10.5px", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--gold-primary)", marginRight: "6px" }}>Beat guide</span>
        {guidance}
      </p>
    </div>
  );
}

// ── Record dialog ───────────────────────────────────────

/** The older, more detailed outline fields, kept under "More details". */
const MORE: { key: keyof OutlineSection; label: string; long?: boolean }[] = [
  { key: "purpose", label: "Beat guide", long: true },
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
  // Not counting the type, which every record has, or the beat guide, shown above the form.
  const filledMore = MORE.filter((m) => m.key !== "type" && m.key !== "purpose" && String(initial[m.key] ?? "").trim()).length;
  const titleInput = useRef<HTMLInputElement>(null);
  const uid = useId();

  const status = statusOf(draft.status);
  const set = (patch: Partial<RecordDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const save = (patch: Partial<RecordDraft> = {}) => onSave({ ...draft, ...patch, title: draft.title?.trim() || "Untitled record" });

  const number = (value: string) => (value === "" ? null : Math.max(0, Math.floor(Number(value))));
  const linkValue = draft.relatedKind && draft.relatedId ? `${draft.relatedKind}:${draft.relatedId}` : "";
  const linkMissing = linkValue && !links.some((l) => `${l.kind}:${l.id}` === linkValue);
  const factionMissing = draft.factionId && !factions.some((f) => f.id === draft.factionId);
  const acts = [...new Set([...ACTS, ...(draft.act != null ? [draft.act] : [])])].sort((a, b) => a - b);

  return (
    <RecordDialogShell
      heading={initial.id ? initial.title || "Untitled record" : "New record"}
      isNew={!initial.id}
      retired={initial.status === "retired"}
      dirty={JSON.stringify(draft) !== JSON.stringify(initial)}
      retireHint="Hide it from the outline without deleting it"
      initialFocus={titleInput}
      onClose={onClose}
      onSave={() => save()}
      onRetire={() => save({ status: "retired" })}
      onRestore={() => save({ status: "tentative" })}
      onDelete={() => onDelete(initial.id!)}>
      {draft.purpose?.trim() && (
        <div style={{ gridColumn: "1 / -1" }}>
          <BeatGuide guidance={draft.purpose.trim()} />
        </div>
      )}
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
        <textarea id={`${uid}-content`} value={draft.content ?? ""} onChange={(e) => set({ content: e.target.value })} rows={3} style={textarea} />
      </FormField>
      <FormField id={`${uid}-conflict`} label="Scene goal, conflict, and notes" wide>
        <textarea id={`${uid}-conflict`} value={draft.conflict ?? ""} onChange={(e) => set({ conflict: e.target.value })} rows={3} style={textarea} />
      </FormField>
      <FormField id={`${uid}-impact`} label="Story impact" wide>
        <textarea id={`${uid}-impact`} value={draft.storyImpact ?? ""} onChange={(e) => set({ storyImpact: e.target.value })} rows={3} placeholder="What this changes or sets in motion" style={textarea} />
      </FormField>

      <DetailSection title="More details" filled={filledMore}>
        {MORE.map((m) => (
          <FormField key={m.key} id={`${uid}-${m.key}`} label={m.label} wide={m.long}>
            {m.long ? (
              <textarea id={`${uid}-${m.key}`} value={String(draft[m.key] ?? "")} onChange={(e) => set({ [m.key]: e.target.value })} rows={2} style={textarea} />
            ) : (
              <input id={`${uid}-${m.key}`} value={String(draft[m.key] ?? "")} onChange={(e) => set({ [m.key]: e.target.value })} style={single} />
            )}
          </FormField>
        ))}
      </DetailSection>
    </RecordDialogShell>
  );
}
