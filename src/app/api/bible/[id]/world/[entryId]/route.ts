import { createServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteParams = { params: Promise<{ id: string; entryId: string }> };

export async function PATCH(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { entryId } = await params;
  const body = await req.json();
 const {
  id, bibleId, userId, createdAt,
  bible_id, user_id, created_at,
  ...rest
} = body;

const toSnake = (str: string) =>
  str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

const updateData: Record<string, unknown> = {};
for (const [key, value] of Object.entries(rest)) {
  updateData[toSnake(key)] = value;
}

const { data: entry, error } = await supabase
  .from("world_entries")
  .update(updateData)
  .eq("id", entryId)
  .select()
  .single();

  if (error) {
    // The document columns come from a migration that may not have been run yet.
    const missingColumn = (error.code === "PGRST204" || error.code === "42703") && /document_/.test(error.message);
    return NextResponse.json(
      { error: missingColumn
          ? "The database needs an update before documents can be added to world entries. Run the migration supabase/migrations/20261206000000_world_entry_documents.sql, then try again."
          : error.message },
      { status: 500 },
    );
  }
  return NextResponse.json(entry);
}

export async function DELETE(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { entryId } = await params;
  const { error } = await supabase.from("world_entries").delete().eq("id", entryId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}