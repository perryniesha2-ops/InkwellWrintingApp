import { createServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { OUTLINE_COLUMNS, outlineMigrationMessage } from "@/lib/outlineRecords";

type RouteParams = { params: Promise<{ id: string }> };

const MAX_RECORDS = 200;

const toSnake = (str: string) => str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** A record's settable fields (camelCase in), as columns. */
function columns(body: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    const column = toSnake(key);
    if (OUTLINE_COLUMNS.includes(column)) fields[column] = value === "" ? null : value;
  }
  return {
    ...fields,
    title: typeof fields.title === "string" && fields.title.trim() ? fields.title : "New Record",
    type: fields.type ?? "chapter",
    order_index: fields.order_index ?? 0,
  };
}

/** The Story Bible's outline records, in the order they were added: { records }. */
export async function GET(_req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const { data, error } = await supabase.from("outline_sections").select("*").eq("bible_id", bibleId).order("order_index");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ records: data ?? [] });
}

/**
 * Add an outline record. Body: its fields in camelCase (title, status, act,
 * content, …); returns the row. Or add several (from an outline template):
 * { records: [...] }; returns { records } in the order sent.
 */
export async function POST(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const owner = { bible_id: bibleId, user_id: user.id };

  if ("records" in body) {
    const list = body.records;
    if (!Array.isArray(list) || list.length === 0 || list.length > MAX_RECORDS) {
      return NextResponse.json({ error: `Send between 1 and ${MAX_RECORDS} records.` }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("outline_sections")
      .insert((list as Record<string, unknown>[]).map((r) => ({ ...columns(r), ...owner })))
      .select();
    if (error) return NextResponse.json({ error: outlineMigrationMessage(error) ?? error.message }, { status: 500 });
    return NextResponse.json({ records: data ?? [] });
  }

  const { data: section, error } = await supabase
    .from("outline_sections")
    .insert({ ...columns(body), ...owner })
    .select()
    .single();

  if (error) return NextResponse.json({ error: outlineMigrationMessage(error) ?? error.message }, { status: 500 });
  return NextResponse.json(section);
}

/** Delete several outline records. Body: { ids }; returns { deleted }, the ids actually deleted. */
export async function DELETE(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const body = (await req.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string").slice(0, 1000) : [];
  if (!ids.length) return NextResponse.json({ error: "Choose at least one record to delete." }, { status: 400 });

  const { data: deleted, error } = await supabase
    .from("outline_sections")
    .delete()
    .eq("bible_id", bibleId)
    .in("id", ids)
    .select("id");
  if (error) {
    const denied = error.code === "42501";
    return NextResponse.json(
      { error: denied ? "You don't have permission to change this outline." : error.message },
      { status: denied ? 403 : 500 },
    );
  }
  return NextResponse.json({ deleted: (deleted ?? []).map((r) => r.id as string) });
}
