"use client";

import { useId, useMemo, useRef, useState } from "react";
import { NotebookPen, Plus, Search } from "lucide-react";
import { STATUSES, statusOf, type RecordStatus } from "@/lib/outlineRecords";
import { normalizeAnswers, overallProgress, type QuestionnaireAnswers } from "@/lib/characterQuestionnaire";
import EntryDocumentCard, { type EntryDocumentPatch } from "@/components/bible/EntryDocumentCard";
import {
  button, cardLabel, cardStyle, cardText, cardTitle, chip, DetailSection, FormField, goldButton, groupHeading, linkButton,
  RecordDialog, single, StatusChip, textarea,
} from "./RecordDialog";

/** A character (a row of characters, camelCase). */
export interface Character {
  id: string;
  name: string;
  nickname?: string | null;
  role?: string | null;
  age?: string | null;
  gender?: string | null;
  occupation?: string | null;
  /** The summary shown on the character's card. */
  description?: string | null;
  status?: string | null;
  factionId?: string | null;
  storyImpact?: string | null;
  heightBuild?: string | null;
  hair?: string | null;
  eyes?: string | null;
  skinTone?: string | null;
  distinguishingFeatures?: string | null;
  style?: string | null;
  firstImpression?: string | null;
  traits?: string[] | null;
  loveLanguage?: string | null;
  greatestStrength?: string | null;
  fatalFlaw?: string | null;
  fears?: string | null;
  secrets?: string | null;
  underPressure?: string | null;
  speechPatterns?: string | null;
  backstory?: string | null;
  familySituation?: string | null;
  definingMoment?: string | null;
  education?: string | null;
  greatestRegret?: string | null;
  externalGoal?: string | null;
  internalNeed?: string | null;
  relationshipToMc?: string | null;
  characterArc?: string | null;
  characterSecrets?: string | null;
  attachmentStyle?: string | null;
  howTheyLove?: string | null;
  relationshipSabotage?: string | null;
  partnerTraits?: string | null;
  emotionalWound?: string | null;
  notes?: string | null;
  color?: string | null;
  questionnaire?: QuestionnaireAnswers | null;
  documentHtml?: string | null;
  documentName?: string | null;
}

/**
 * A character being edited in the dialog: a new one has no id yet. The
 * document and questionnaire are saved on their own, so they aren't part of it.
 */
export type CharacterDraft = Omit<Character, "id" | "documentHtml" | "documentName" | "questionnaire"> & { id?: string };

/** A character's canon status. Characters from before statuses existed are established. */
export const characterStatus = (status: string | null | undefined): RecordStatus =>
  status == null || status === "" ? "canon" : statusOf(status);

const blank = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

/** The draft's fields that differ from `current` (an empty value and no value count as the same). */
export function changedFields(draft: CharacterDraft, current: Partial<Character>): Partial<CharacterDraft> {
  const changed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(draft)) {
    if (key === "id") continue;
    const before = current[key as keyof Character];
    if (blank(value) && blank(before)) continue;
    if (JSON.stringify(value) !== JSON.stringify(before)) changed[key] = value;
  }
  return changed as Partial<CharacterDraft>;
}

type FieldKey = Exclude<keyof CharacterDraft, "id">;

/** The detail fields, in collapsible groups below the main ones. */
const SECTIONS: { title: string; open?: boolean; fields: { key: FieldKey; label: string; long?: boolean; hint?: string }[] }[] = [
  {
    title: "Identity",
    fields: [
      { key: "nickname", label: "Nickname" },
      { key: "gender", label: "Gender" },
      { key: "occupation", label: "Occupation" },
    ],
  },
  {
    title: "Appearance",
    open: true,
    fields: [
      { key: "heightBuild", label: "Height and build" },
      { key: "hair", label: "Hair" },
      { key: "eyes", label: "Eyes" },
      { key: "skinTone", label: "Skin tone" },
      { key: "distinguishingFeatures", label: "Distinguishing features", long: true },
      { key: "style", label: "Style and fashion", long: true },
      { key: "firstImpression", label: "First impression", long: true },
    ],
  },
  {
    title: "Personality",
    fields: [
      { key: "traits", label: "Core traits", hint: "Separate them with commas" },
      { key: "loveLanguage", label: "Love language" },
      { key: "greatestStrength", label: "Greatest strength", long: true },
      { key: "fatalFlaw", label: "Fatal flaw", long: true },
      { key: "fears", label: "Fears", long: true },
      { key: "secrets", label: "Secrets", long: true },
      { key: "underPressure", label: "Under pressure", long: true },
      { key: "speechPatterns", label: "Speech patterns", long: true },
    ],
  },
  {
    title: "Background",
    fields: [
      { key: "backstory", label: "Backstory", long: true },
      { key: "familySituation", label: "Family situation", long: true },
      { key: "definingMoment", label: "Defining moment", long: true },
      { key: "education", label: "Education" },
      { key: "greatestRegret", label: "Greatest regret", long: true },
    ],
  },
  {
    title: "Story role",
    fields: [
      { key: "externalGoal", label: "External goal", long: true },
      { key: "internalNeed", label: "Internal need", long: true },
      { key: "relationshipToMc", label: "Relationship to the main character", long: true },
      { key: "characterArc", label: "Character arc", long: true },
      { key: "notes", label: "Notes", long: true },
    ],
  },
  {
    title: "Romance",
    fields: [
      { key: "attachmentStyle", label: "Attachment style" },
      { key: "howTheyLove", label: "How they love", long: true },
      { key: "relationshipSabotage", label: "How they sabotage relationships", long: true },
      { key: "partnerTraits", label: "What they need in a partner", long: true },
      { key: "emotionalWound", label: "Emotional wound", long: true },
    ],
  },
];

// ── Board ───────────────────────────────────────────────

/**
 * The cast as record cards, grouped by faction, with search and filters.
 * "Open record" edits a character in a dialog.
 */
export default function CharacterBoard({
  characters, factions, openId, onOpen, onSave, onDelete, onDocumentChange, onOpenQuestionnaire,
}: {
  characters: Character[];
  /** World entries with the category "faction". */
  factions: { id: string; name: string }[];
  /** The character open in the dialog: an id, "new", or null. */
  openId: string | null;
  onOpen: (id: string | null) => void;
  /** Add or update a character. Throws an Error with a message to show. */
  onSave: (draft: CharacterDraft) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  /** Attach, replace or remove a character's document. Throws an Error with a message to show. */
  onDocumentChange: (id: string, patch: EntryDocumentPatch) => Promise<void>;
  onOpenQuestionnaire: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [faction, setFaction] = useState("all");
  const [status, setStatus] = useState<"active" | "all" | RecordStatus>("active");

  const factionName = useMemo(() => new Map(factions.map((f) => [f.id, f.name])), [factions]);
  const factionOf = (c: Character) => (c.factionId && factionName.has(c.factionId) ? c.factionId : null);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = characters.filter((c) => {
    const s = characterStatus(c.status);
    if (status === "active" ? s === "retired" : status !== "all" && s !== status) return false;
    if (faction === "none" ? factionOf(c) : faction !== "all" && c.factionId !== faction) return false;
    if (!words.length) return true;
    const text = [c.name, c.nickname, c.role, c.occupation, c.description, c.storyImpact, factionOf(c) && factionName.get(c.factionId!)]
      .filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  // By faction, with those in none last; no headings when nobody has a faction.
  const groups = shown.some(factionOf)
    ? [
        ...factions.map((f) => ({ key: f.id, label: f.name, members: shown.filter((c) => factionOf(c) === f.id) })),
        { key: "none", label: "No faction", members: shown.filter((c) => !factionOf(c)) },
      ].filter((g) => g.members.length > 0)
    : [{ key: "all", label: null, members: shown }];
  const retiredHidden = status === "active" ? characters.filter((c) => characterStatus(c.status) === "retired").length : 0;
  const filtered = query || faction !== "all" || status !== "active";

  const open = openId === "new" ? null : characters.find((c) => c.id === openId) ?? null;
  const newDraft: CharacterDraft = {
    name: "",
    status: "canon",
    factionId: faction !== "all" && faction !== "none" ? faction : null,
  };

  const select: React.CSSProperties = { ...single, width: "auto", minWidth: "150px", cursor: "pointer" };

  return (
    <div style={{ maxWidth: "980px", margin: "0 auto", padding: "2rem 2rem 3rem" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "12px", marginBottom: "1rem" }}>
        <h2 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.03em", color: "var(--text-primary)", margin: 0, flex: 1 }}>
          Characters
          <span style={{ marginLeft: "10px", fontSize: "13px", fontWeight: 500, letterSpacing: 0, color: "var(--text-dim)" }}>
            {characters.length} {characters.length === 1 ? "character" : "characters"}
          </span>
        </h2>
        <button onClick={() => onOpen("new")} style={goldButton}>
          <Plus style={{ width: "13px", height: "13px" }} /> New character
        </button>
      </div>

      {characters.length > 0 && (
        <div role="search" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "0.5rem" }}>
          <label style={{ position: "relative", flex: "1 1 240px", minWidth: "200px" }}>
            <Search aria-hidden style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", width: "13px", height: "13px", color: "var(--text-dim)" }} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search characters" aria-label="Search characters" style={{ ...single, paddingLeft: "30px" }} />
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
        </div>
      )}
      {retiredHidden > 0 && (
        <p style={{ margin: "0 0 0.5rem", fontSize: "11.5px", fontFamily: "var(--font-inter)", color: "var(--text-dim)" }}>
          {retiredHidden} retired {retiredHidden === 1 ? "character is" : "characters are"} hidden.{" "}
          <button onClick={() => setStatus("all")} style={linkButton}>Show {retiredHidden === 1 ? "it" : "them"}</button>
        </p>
      )}

      {characters.length === 0 && (
        <div style={{ padding: "3rem 1rem", textAlign: "center", fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", lineHeight: 1.7 }}>
          <p style={{ margin: "0 0 14px" }}>
            No characters yet. Add one with their faction, role, appearance and impact on the story, or upload a Word document (a profile or a cast list) with Upload Document.
          </p>
          <button onClick={() => onOpen("new")} style={button}>
            <Plus style={{ width: "13px", height: "13px", color: "var(--gold-primary)" }} /> Add your first character
          </button>
        </div>
      )}
      {characters.length > 0 && shown.length === 0 && (
        <div style={{ padding: "2.5rem 1rem", textAlign: "center", fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)" }}>
          No characters match.{" "}
          {filtered && (
            <button onClick={() => { setQuery(""); setFaction("all"); setStatus("active"); }} style={linkButton}>
              Clear the search and filters
            </button>
          )}
        </div>
      )}

      {groups.map((g) => (
        <section key={g.key} aria-label={g.label ?? "Characters"} style={g.label ? undefined : { marginTop: "1rem" }}>
          {g.label && <h3 style={groupHeading}>{g.label}</h3>}
          {g.members.map((c) => (
            <CharacterCard
              key={c.id}
              character={c}
              faction={factionOf(c) ? factionName.get(c.factionId!) : undefined}
              onOpen={() => onOpen(c.id)}
            />
          ))}
        </section>
      ))}

      {openId && (openId === "new" || open) && (
        <CharacterDialog
          key={openId}
          character={open}
          factions={factions}
          initial={open ? toDraft(open) : newDraft}
          onClose={() => onOpen(null)}
          onSave={onSave}
          onDelete={onDelete}
          onDocumentChange={onDocumentChange}
          onOpenQuestionnaire={onOpenQuestionnaire}
        />
      )}
    </div>
  );
}

/** A character's editable fields, without the document and questionnaire. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const toDraft = ({ documentHtml, documentName, questionnaire, ...fields }: Character): CharacterDraft => fields;

function Avatar({ character: c, size }: { character: Character; size: number }) {
  return (
    <span
      aria-hidden
      style={{
        width: `${size}px`, height: `${size}px`, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: c.color ?? "var(--bg-elevated)", border: "1px solid var(--border-color)",
        fontSize: `${Math.round(size * 0.4)}px`, fontFamily: "var(--font-dm-sans)", fontWeight: 700, color: "var(--text-primary)",
      }}>
      {(c.name || "?").charAt(0).toUpperCase()}
    </span>
  );
}

function CharacterCard({ character: c, faction, onOpen }: { character: Character; faction?: string; onOpen: () => void }) {
  const status = characterStatus(c.status);
  const retired = status === "retired";
  return (
    <article aria-label={c.name || "Unnamed character"} style={cardStyle(retired)}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "12px" }}>
        <StatusChip status={status} />
        {faction && <span style={chip}>{faction}</span>}
        {c.age?.trim() && <span style={chip}>Age {c.age.trim()}</span>}
        {c.documentHtml && <span style={chip}>Document</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
        <Avatar character={c} size={36} />
        <div style={{ minWidth: 0 }}>
          <h4 style={{ ...cardTitle(retired), margin: 0 }}>{c.name || "Unnamed character"}</h4>
          {c.role?.trim() && (
            <p style={{ margin: "2px 0 0", fontSize: "12.5px", fontFamily: "var(--font-inter)", color: "var(--text-muted)" }}>{c.role.trim()}</p>
          )}
        </div>
      </div>
      {c.description?.trim() && <p style={cardText(4)}>{c.description.trim()}</p>}
      {c.storyImpact?.trim() && (
        <>
          <p style={cardLabel}>Story impact</p>
          <p style={cardText(3)}>{c.storyImpact.trim()}</p>
        </>
      )}
      <button onClick={onOpen} style={{ ...button, borderRadius: "8px", marginTop: "16px" }}>Open record</button>
    </article>
  );
}

// ── Character dialog ────────────────────────────────────

const parseTraits = (text: string) => text.split(",").map((t) => t.trim()).filter(Boolean);

function CharacterDialog({ character, initial, factions, onClose, onSave, onDelete, onDocumentChange, onOpenQuestionnaire }: {
  /** The saved character, or null for a new one. */
  character: Character | null;
  initial: CharacterDraft;
  factions: { id: string; name: string }[];
  onClose: () => void;
  onSave: (draft: CharacterDraft) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDocumentChange: (id: string, patch: EntryDocumentPatch) => Promise<void>;
  onOpenQuestionnaire: (id: string) => void;
}) {
  const [draft, setDraft] = useState<CharacterDraft>(initial);
  // What the draft started from; a document that fills in the role moves it on.
  const [baseline, setBaseline] = useState<CharacterDraft>(initial);
  // The traits as typed (they're saved as a list).
  const [traitsText, setTraitsText] = useState((initial.traits ?? []).join(", "));
  const nameInput = useRef<HTMLInputElement>(null);
  const uid = useId();

  const status = characterStatus(draft.status);
  const set = (patch: Partial<CharacterDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const save = (patch: Partial<CharacterDraft> = {}) => onSave({ ...draft, ...patch, name: draft.name?.trim() || "Unnamed character" });
  const factionMissing = draft.factionId && !factions.some((f) => f.id === draft.factionId);
  const value = (key: FieldKey) => String(draft[key] ?? "");
  const filled = (keys: FieldKey[]) => keys.filter((k) => !blank(draft[k])).length;

  const documentChange = async (patch: EntryDocumentPatch) => {
    await onDocumentChange(character!.id, patch);
    // The document's subtitle line filled in the empty role.
    if (patch.summary) {
      set({ role: patch.summary });
      setBaseline((b) => ({ ...b, role: patch.summary }));
    }
  };

  const progress = character && overallProgress(normalizeAnswers(character.questionnaire));

  return (
    <RecordDialog
      heading={character ? initial.name || "Unnamed character" : "New character"}
      isNew={!character}
      retired={characterStatus(initial.status) === "retired"}
      dirty={Object.keys(changedFields(draft, baseline)).length > 0}
      retireHint="Hide them from the board without deleting them"
      initialFocus={nameInput}
      onClose={onClose}
      onSave={() => save()}
      onRetire={() => save({ status: "retired" })}
      onRestore={() => save({ status: "canon" })}
      onDelete={() => onDelete(character!.id)}>
      <FormField id={`${uid}-name`} label="Name" wide>
        <input id={`${uid}-name`} ref={nameInput} value={draft.name ?? ""} onChange={(e) => set({ name: e.target.value })} style={single} />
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
      <FormField id={`${uid}-role`} label="Role">
        <input id={`${uid}-role`} value={value("role")} onChange={(e) => set({ role: e.target.value })} placeholder="Protagonist, antagonist, mentor…" style={single} />
      </FormField>
      <FormField id={`${uid}-age`} label="Age">
        <input id={`${uid}-age`} value={value("age")} onChange={(e) => set({ age: e.target.value })} style={single} />
      </FormField>
      <FormField id={`${uid}-summary`} label="Summary" wide>
        <textarea id={`${uid}-summary`} value={value("description")} onChange={(e) => set({ description: e.target.value })} rows={3} placeholder="Who they are, their loyalties, what drives them" style={textarea} />
      </FormField>
      <FormField id={`${uid}-impact`} label="Story impact" wide>
        <textarea id={`${uid}-impact`} value={value("storyImpact")} onChange={(e) => set({ storyImpact: e.target.value })} rows={3} placeholder="What they change or set in motion" style={textarea} />
      </FormField>

      {SECTIONS.map((section) => (
        <DetailSection
          key={section.title}
          title={section.title}
          defaultOpen={section.open}
          filled={filled(section.fields.map((f) => f.key))}>
          {section.fields.map((f) => (
            <FormField key={f.key} id={`${uid}-${f.key}`} label={f.label} hint={f.hint} wide={f.long}>
              {f.key === "traits" ? (
                <input
                  id={`${uid}-traits`}
                  value={traitsText}
                  onChange={(e) => { setTraitsText(e.target.value); set({ traits: parseTraits(e.target.value) }); }}
                  style={single}
                />
              ) : f.long ? (
                <textarea id={`${uid}-${f.key}`} value={value(f.key)} onChange={(e) => set({ [f.key]: e.target.value })} rows={2} style={textarea} />
              ) : (
                <input id={`${uid}-${f.key}`} value={value(f.key)} onChange={(e) => set({ [f.key]: e.target.value })} style={single} />
              )}
            </FormField>
          ))}
        </DetailSection>
      ))}

      {character && progress ? (
        <>
          <div style={{ gridColumn: "1 / -1", padding: "12px 14px", border: "1px solid var(--border-color)" }}>
            <p style={{ margin: "0 0 10px", fontSize: "12.5px", fontFamily: "var(--font-inter)", lineHeight: 1.6, color: "var(--text-secondary)" }}>
              <strong style={{ color: "var(--text-primary)" }}>Character questionnaire.</strong>{" "}
              {progress.total} questions about what they want and fear, how they talk and act, their relationships, and how they change.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <button onClick={() => onOpenQuestionnaire(character.id)} style={{ ...button, borderRadius: "8px" }}>
                <NotebookPen style={{ width: "13px", height: "13px", color: "var(--gold-primary)" }} />
                {progress.answered ? "Continue questionnaire" : "Start questionnaire"}
              </button>
              <span style={{ fontSize: "12px", fontFamily: "var(--font-inter)", color: "var(--text-dim)" }}>
                {progress.answered} of {progress.total} answered
              </span>
            </div>
            <div style={{ height: "3px", marginTop: "10px", background: "var(--border-color)" }}>
              <div style={{ height: "100%", width: `${(progress.answered / progress.total) * 100}%`, background: "var(--gold-primary)" }} />
            </div>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <EntryDocumentCard
              entry={{ name: draft.name || character.name, summary: draft.role, documentHtml: character.documentHtml, documentName: character.documentName }}
              subtitle={draft.role}
              hint="Show a Word document (a character profile, a species sheet) for this character, tables and all"
              onChange={documentChange}
            />
          </div>
        </>
      ) : (
        <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: "11.5px", fontFamily: "var(--font-inter)", color: "var(--text-dim)", lineHeight: 1.5 }}>
          Once the character is saved, you can attach a Word document to it and fill in the character questionnaire.
        </p>
      )}
    </RecordDialog>
  );
}
