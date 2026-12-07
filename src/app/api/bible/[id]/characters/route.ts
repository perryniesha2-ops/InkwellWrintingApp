import { createServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { characterColumns, characterMigrationMessage } from "@/lib/outlineRecords";

type RouteParams = { params: Promise<{ id: string }> };

/** Add a character. Body: its fields in camelCase (name, role, factionId, …); returns the row. */
export async function POST(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const fields = characterColumns(body);
  const name = typeof fields.name === "string" && fields.name.trim() ? fields.name.trim() : "New Character";

  const { data: char, error } = await supabase
    .from("characters")
    .insert({ ...fields, name, bible_id: bibleId, user_id: user.id })
    .select()
    .single();

  if (error) return NextResponse.json({ error: characterMigrationMessage(error) ?? error.message }, { status: 500 });
  return NextResponse.json(char);
}
