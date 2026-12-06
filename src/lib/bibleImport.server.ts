import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { ENTRY_FIELD_LIMITS, MAX_DOC_IMPORT, MAX_ENTRY_DOC_CHARS, type EntryKind } from "@/lib/documentImport";

/** Where each kind of entry lives, and the migration that adds its document columns. */
const TABLES: Record<EntryKind, {
  table: "world_entries" | "characters";
  name: string;
  summary: string;
  noun: string;
  migration: string;
}> = {
  world: { table: "world_entries", name: "title", summary: "one_line", noun: "world entries", migration: "20261206000000_world_entry_documents.sql" },
  character: { table: "characters", name: "name", summary: "role", noun: "characters", migration: "20261206010000_character_documents.sql" },
};

/** The message for a database that doesn't have the document columns yet. */
export function missingDocumentColumns(kind: EntryKind): string {
  const { noun, migration } = TABLES[kind];
  return `The database needs an update before documents can be added to ${noun}. Run the migration supabase/migrations/${migration}, then try again.`;
}

/** Whether an error is a missing document column (a migration that hasn't been run). */
export function isMissingDocumentColumn(error: { code?: string; message: string }): boolean {
  return (error.code === "PGRST204" || error.code === "42703") && /document_/.test(error.message);
}

/** A database error as a response, with a clear message for the usual causes. */
function failure(kind: EntryKind, error: { code?: string; message: string }) {
  if (error.code === "42501") {
    return NextResponse.json({ error: "You don't have permission to change this Story Bible." }, { status: 403 });
  }
  if (error.code === "PGRST204" || error.code === "42703") {
    return NextResponse.json({ error: missingDocumentColumns(kind) }, { status: 500 });
  }
  return NextResponse.json({ error: error.message }, { status: 500 });
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/**
 * Add world entries or characters from a document the author uploaded, or
 * put a document on existing ones. Body: { entries: DocImportItem[] }. An
 * item with an entryId updates that entry: its document is replaced and an
 * empty summary (one-line summary, or role) filled in; its name and other
 * fields are kept. Returns { entries } with the saved rows in the order sent.
 */
export async function importDocuments(kind: EntryKind, req: Request, bibleId: string) {
  const { table, name, summary, noun } = TABLES[kind];
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { entries?: unknown };
  const items = body.entries;
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_DOC_IMPORT) {
    return NextResponse.json({ error: `Send between 1 and ${MAX_DOC_IMPORT} ${noun}.` }, { status: 400 });
  }

  const clean = (items as Record<string, unknown>[]).map((item) => ({
    entryId: typeof item.entryId === "string" && item.entryId ? item.entryId : null,
    name: text(item.name, ENTRY_FIELD_LIMITS.name),
    category: text(item.category, ENTRY_FIELD_LIMITS.category) || "location",
    summary: text(item.summary, ENTRY_FIELD_LIMITS.summary),
    documentHtml: typeof item.documentHtml === "string" ? item.documentHtml : "",
    documentName: text(item.documentName, ENTRY_FIELD_LIMITS.documentName),
  }));
  if (clean.some((c) => !c.documentHtml.trim() || c.documentHtml.length > MAX_ENTRY_DOC_CHARS)) {
    return NextResponse.json({ error: "Each one needs a document, and no document can be longer than about 250,000 words." }, { status: 400 });
  }
  if (clean.some((c) => !c.entryId && !c.name)) {
    return NextResponse.json({ error: `Every new ${kind === "world" ? "entry" : "character"} needs a name.` }, { status: 400 });
  }

  // Updates: only entries in this Story Bible.
  const updateIds = [...new Set(clean.flatMap((c) => (c.entryId ? [c.entryId] : [])))];
  const currentSummary = new Map<string, string>();
  if (updateIds.length) {
    const { data, error } = await supabase.from(table).select(`id, ${summary}`).eq("bible_id", bibleId).in("id", updateIds);
    if (error) return failure(kind, error);
    for (const row of (data ?? []) as unknown as Record<string, string | null>[]) currentSummary.set(row.id!, row[summary] ?? "");
    if (currentSummary.size !== updateIds.length) {
      return NextResponse.json({ error: `One of the ${noun} you chose to update has been deleted. Reload the Story Bible and try again.` }, { status: 409 });
    }
  }

  const saved = new Map<number, unknown>();

  const creates = clean.flatMap((c, i) => (c.entryId ? [] : [{ c, i }]));
  if (creates.length) {
    const { data, error } = await supabase
      .from(table)
      .insert(creates.map(({ c }) => ({
        bible_id: bibleId,
        user_id: user.id,
        [name]: c.name,
        ...(kind === "world" ? { category: c.category } : {}),
        [summary]: c.summary || null,
        document_html: c.documentHtml,
        document_name: c.documentName || null,
      })))
      .select();
    if (error) return failure(kind, error);
    (data ?? []).forEach((row, n) => saved.set(creates[n].i, row));
  }

  for (const [i, c] of clean.entries()) {
    if (!c.entryId) continue;
    const { data, error } = await supabase
      .from(table)
      .update({
        document_html: c.documentHtml,
        document_name: c.documentName || null,
        ...(currentSummary.get(c.entryId)?.trim() || !c.summary ? {} : { [summary]: c.summary }),
      })
      .eq("id", c.entryId)
      .eq("bible_id", bibleId)
      .select()
      .single();
    if (error) return failure(kind, error);
    saved.set(i, data);
  }

  return NextResponse.json({ entries: clean.map((_, i) => saved.get(i)).filter(Boolean) });
}
