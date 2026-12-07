-- Characters as records, like the outline's: each has a canon status, a
-- faction, and its impact on the story.
--   status        canon (established), tentative, or retired (hidden from the
--                 board unless shown). Existing characters are established.
--   faction_id    the world entry (category "faction") the character belongs to
--   story_impact  what the character changes or sets in motion
-- The table's existing row level security covers the new columns.

alter table public.characters
  add column if not exists status text not null default 'canon',
  add column if not exists faction_id text,
  add column if not exists story_impact text;

alter table public.characters
  drop constraint if exists characters_status_check;
alter table public.characters
  add constraint characters_status_check
  check (status in ('canon', 'tentative', 'retired'));
