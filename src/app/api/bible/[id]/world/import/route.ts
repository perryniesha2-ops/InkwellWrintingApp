import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { MAX_WORLD_DOC_CHARS, MAX_WORLD_IMPORT, WORLD_FIELD_LIMITS } from "@/lib/worldImport";

type RouteParams = { params: Promise<{ id: string }> };

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** A database error as a response, with a clear message for the usual causes. */
function failure(error: { code?: string; message: string }) {
  if (error.code === "42501") {
    return NextResponse.json({ error: "You don't have permission to change this Story Bible." }, { status: 403 });
  }
  if (error.code === "PGRST204" || error.code === "42703") {
    return NextResponse.json(
      { error: "The database needs an update before documents can be added to world entries. Run the migration supabase/migrations/20261206000000_world_entry_documents.sql, then try again." },
      { status: 500 },
    );
  }
  return NextResponse.json({ error: error.message }, { status: 500 });
}

/**
 * Add world entries from a document the author uploaded, or put a document
 * on existing entries. Body: { entries: WorldImportItem[] }. An item with an
 * entryId updates that entry: its document is replaced and an empty one-line
 * summary filled in; its name, category and other fields are kept. Returns
 * the saved rows in the order they were sent.
 */
export async function POST(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const body = (await req.json().catch(() => ({}))) as { entries?: unknown };
  const items = body.entries;
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_WORLD_IMPORT) {
    return NextResponse.json({ error: `Send between 1 and ${MAX_WORLD_IMPORT} entries.` }, { status: 400 });
  }

  const clean = (items as Record<string, unknown>[]).map((item) => ({
    entryId: typeof item.entryId === "string" && item.entryId ? item.entryId : null,
    title: text(item.title, WORLD_FIELD_LIMITS.title),
    category: text(item.category, WORLD_FIELD_LIMITS.category) || "location",
    oneLine: text(item.oneLine, WORLD_FIELD_LIMITS.oneLine),
    documentHtml: typeof item.documentHtml === "string" ? item.documentHtml : "",
    documentName: text(item.documentName, WORLD_FIELD_LIMITS.documentName),
  }));
  if (clean.some((c) => !c.documentHtml.trim() || c.documentHtml.length > MAX_WORLD_DOC_CHARS)) {
    return NextResponse.json({ error: "Each entry needs a document, and no document can be longer than about 250,000 words." }, { status: 400 });
  }
  if (clean.some((c) => !c.entryId && !c.title)) {
    return NextResponse.json({ error: "Every new entry needs a name." }, { status: 400 });
  }

  // Updates: only entries in this Story Bible.
  const updateIds = [...new Set(clean.flatMap((c) => (c.entryId ? [c.entryId] : [])))];
  const current = new Map<string, { one_line: string | null }>();
  if (updateIds.length) {
    const { data, error } = await supabase.from("world_entries").select("id, one_line").eq("bible_id", bibleId).in("id", updateIds);
    if (error) return failure(error);
    for (const row of data ?? []) current.set(row.id, row);
    if (current.size !== updateIds.length) {
      return NextResponse.json({ error: "An entry you chose to update has been deleted. Reload the Story Bible and try again." }, { status: 409 });
    }
  }

  const saved = new Map<number, unknown>();

  const creates = clean.flatMap((c, i) => (c.entryId ? [] : [{ c, i }]));
  if (creates.length) {
    const { data, error } = await supabase
      .from("world_entries")
      .insert(creates.map(({ c }) => ({
        bible_id: bibleId,
        user_id: user.id,
        title: c.title,
        category: c.category,
        one_line: c.oneLine || null,
        document_html: c.documentHtml,
        document_name: c.documentName || null,
      })))
      .select();
    if (error) return failure(error);
    (data ?? []).forEach((row, n) => saved.set(creates[n].i, row));
  }

  for (const [i, c] of clean.entries()) {
    if (!c.entryId) continue;
    const { data, error } = await supabase
      .from("world_entries")
      .update({
        document_html: c.documentHtml,
        document_name: c.documentName || null,
        ...(current.get(c.entryId)?.one_line?.trim() || !c.oneLine ? {} : { one_line: c.oneLine }),
      })
      .eq("id", c.entryId)
      .eq("bible_id", bibleId)
      .select()
      .single();
    if (error) return failure(error);
    saved.set(i, data);
  }

  return NextResponse.json({ entries: clean.map((_, i) => saved.get(i)).filter(Boolean) });
}
