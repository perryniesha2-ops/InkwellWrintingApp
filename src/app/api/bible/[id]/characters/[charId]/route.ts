import { createServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { isMissingDocumentColumn, missingDocumentColumns } from "@/lib/bibleImport.server";
import { characterColumns, characterMigrationMessage } from "@/lib/outlineRecords";

type RouteParams = { params: Promise<{ id: string; charId: string }> };

export async function PATCH(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { charId } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const { data: char, error } = await supabase
    .from("characters")
    .update(characterColumns(body))
    .eq("id", charId)
    .select()
    .single();

  if (error) {
    // Newer columns come from migrations that may not have been run yet.
    const message = characterMigrationMessage(error) ?? (isMissingDocumentColumn(error) ? missingDocumentColumns("character") : error.message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
  return NextResponse.json(char);
}

export async function DELETE(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { charId } = await params;

  const { error } = await supabase.from("characters").delete().eq("id", charId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}