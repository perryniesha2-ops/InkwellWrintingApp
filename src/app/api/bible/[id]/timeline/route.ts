import { createServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const body = await req.json();

  const { data: event, error } = await supabase
    .from("timeline_events")
    .insert({
      bible_id: bibleId,
      user_id: user.id,
      order_index: body.orderIndex ?? 0,
      time_label: body.timeLabel ?? "Day 1",
      title: body.title ?? "New Event",
      description: body.description ?? "",
      characters: body.characters ?? [],
      location: body.location ?? "",
      chapter_ref: body.chapterRef ?? "",
      type: body.type ?? "event",
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(event);
}

/**
 * Delete several events at once. Body: { ids: string[] }. The remaining
 * events are renumbered so their order stays 0, 1, 2, …
 */
export async function DELETE(req: Request, { params }: RouteParams) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: bibleId } = await params;
  const body = (await req.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string").slice(0, 1000) : [];
  if (!ids.length) return NextResponse.json({ error: "Choose at least one event to delete." }, { status: 400 });

  const { data: deleted, error } = await supabase
    .from("timeline_events")
    .delete()
    .eq("bible_id", bibleId)
    .in("id", ids)
    .select("id");
  if (error) {
    const denied = error.code === "42501";
    return NextResponse.json(
      { error: denied ? "You don't have permission to change this timeline." : error.message },
      { status: denied ? 403 : 500 },
    );
  }

  // Close the gaps the deleted events left.
  const { data: rest } = await supabase
    .from("timeline_events")
    .select("id, order_index")
    .eq("bible_id", bibleId)
    .order("order_index");
  await Promise.all(
    (rest ?? []).map((e, i) =>
      e.order_index === i ? null : supabase.from("timeline_events").update({ order_index: i }).eq("id", e.id),
    ),
  );

  return NextResponse.json({ deleted: (deleted ?? []).map((d) => d.id as string) });
}
