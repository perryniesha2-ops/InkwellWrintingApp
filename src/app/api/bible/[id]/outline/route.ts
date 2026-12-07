import { createServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { OUTLINE_COLUMNS, outlineMigrationMessage } from "@/lib/outlineRecords";

type RouteParams = { params: Promise<{ id: string }> };

const toSnake = (str: string) => str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** Add an outline record. Body: its fields in camelCase (title, status, act, content, …). */
export async function POST(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    const column = toSnake(key);
    if (OUTLINE_COLUMNS.includes(column)) fields[column] = value === "" ? null : value;
  }

  const { data: section, error } = await supabase
    .from("outline_sections")
    .insert({
      ...fields,
      bible_id: bibleId,
      user_id: user.id,
      title: typeof fields.title === "string" && fields.title.trim() ? fields.title : "New Record",
      type: fields.type ?? "chapter",
      order_index: fields.order_index ?? 0,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: outlineMigrationMessage(error) ?? error.message }, { status: 500 });
  return NextResponse.json(section);
}
