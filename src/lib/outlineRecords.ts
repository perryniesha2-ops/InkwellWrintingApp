/**
 * Outline records: the Story Bible's outline as scenes and beats, each with a
 * canon status, an act, chapter and scene numbers, a faction and a link to
 * another Story Bible record. Stored in outline_sections.
 */

export type RecordStatus = "canon" | "tentative" | "retired";

/** Canon statuses, for outline records and characters. "canon" is shown as Established. */
export const STATUSES: { id: RecordStatus; label: string; hint: string }[] = [
  { id: "canon", label: "Established", hint: "Settled: this is part of the story" },
  { id: "tentative", label: "Tentative", hint: "Planned, but its details or placement may change" },
  { id: "retired", label: "Retired", hint: "No longer part of the story; hidden unless you show retired records" },
];

export const statusOf = (status: string | null | undefined): RecordStatus =>
  status === "canon" || status === "retired" ? status : "tentative";

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
/** The acts offered in the form; a record from an import can hold up to Act X. */
export const ACTS = [1, 2, 3, 4, 5];
export const actLabel = (act: number) => `Act ${ROMAN[act] ?? act}`;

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
  /** The beat guide, for a record made from an outline template. */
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

/** The editor's Outline panel selection for the outline records (rather than an uploaded outline). */
export const OUTLINE_RECORDS = "records";

export type LinkKind = "character" | "world" | "timeline" | "note";
export const LINK_KINDS: LinkKind[] = ["character", "world", "timeline", "note"];

/** Columns a record can set (snake_case), for the outline API routes. */
export const OUTLINE_COLUMNS = [
  "title", "type", "order_index", "content", "pov_character", "timeline", "location",
  "opening_hook", "closing_beat", "key_events", "purpose", "conflict", "stakes", "secrets_revealed",
  "emotional_start", "emotional_end", "reader_feels", "pacing", "themes", "foreshadowing", "callbacks", "craft_notes",
  "status", "act", "chapter_number", "scene_number", "faction_id", "related_kind", "related_id", "story_impact",
];

/** The columns added by the outline records migration. */
const NEW_COLUMNS = /\b(status|act|chapter_number|scene_number|faction_id|related_kind|related_id|story_impact)\b/;

/** The message for a database that doesn't have the outline record columns yet, or null for other errors. */
export function outlineMigrationMessage(error: { code?: string; message: string }): string | null {
  const missing = (error.code === "PGRST204" || error.code === "42703") && NEW_COLUMNS.test(error.message);
  return missing
    ? "The database needs an update before outline records can be saved. Run the migration supabase/migrations/20261206020000_outline_records.sql, then try again."
    : null;
}

/** Character columns a request can't set. */
const CHARACTER_FIXED = new Set(["id", "bible_id", "user_id", "created_at", "updated_at"]);

/** A character's settable fields (camelCase or snake_case in), as columns. */
export function characterColumns(body: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    const column = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
    if (!CHARACTER_FIXED.has(column)) fields[column] = value;
  }
  return fields;
}

/** The message for a database that doesn't have the character record columns yet, or null for other errors. */
export function characterMigrationMessage(error: { code?: string; message: string }): string | null {
  const missing = (error.code === "PGRST204" || error.code === "42703") && /\b(status|faction_id|story_impact)\b/.test(error.message);
  return missing
    ? "The database needs an update before characters can have a faction, canon status or story impact. Run the migration supabase/migrations/20261206030000_character_records.sql, then try again."
    : null;
}

/** A database row (snake_case) as an outline record (camelCase). */
export function outlineRecordFromRow(row: Record<string, unknown>): OutlineSection {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()), value]),
  ) as unknown as OutlineSection;
}

const normalTitle = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * The records for a chapter or scene, by its title: records with the same
 * title (a template's beats), or in its chapter when the title starts
 * "Chapter 3" or "Ch 3".
 */
export function recordsForChapter(records: OutlineSection[], chapterTitle: string): OutlineSection[] {
  const title = normalTitle(chapterTitle);
  if (!title) return [];
  const numbered = /^ch(?:apter)?\.?\s*(\d+)\b/i.exec(title);
  const number = numbered ? Number(numbered[1]) : null;
  return records.filter((r) =>
    (r.title && normalTitle(r.title) === title) ||
    (number !== null && r.chapterNumber === number));
}
