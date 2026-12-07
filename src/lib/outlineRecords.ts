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
