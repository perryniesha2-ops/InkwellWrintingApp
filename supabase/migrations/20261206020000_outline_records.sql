-- Outline records: each outline section gets a canon status, an act, chapter
-- and scene numbers, a faction, a link to another Story Bible record, and its
-- story impact.
--   status          canon | tentative | retired (retired records are hidden by
--                   default and left out of plot checks)
--   act             1 = Act I, 2 = Act II, …
--   faction_id      a world entry (category "faction")
--   related_kind    character | world | timeline | note
--   related_id      that record's id
--   story_impact    what this changes for the rest of the story
-- "What happens" is the existing content column and "Scene goal, conflict, and
-- notes" the existing conflict column. The ids are stored as text, without
-- foreign keys, so a deleted faction or record just shows as unlinked.
-- The table's existing row level security covers the new columns.

alter table public.outline_sections
  add column if not exists status text not null default 'tentative',
  add column if not exists act smallint,
  add column if not exists chapter_number integer,
  add column if not exists scene_number integer,
  add column if not exists faction_id text,
  add column if not exists related_kind text,
  add column if not exists related_id text,
  add column if not exists story_impact text;

alter table public.outline_sections drop constraint if exists outline_sections_status_check;
alter table public.outline_sections
  add constraint outline_sections_status_check check (status in ('canon', 'tentative', 'retired'));

alter table public.outline_sections drop constraint if exists outline_sections_act_check;
alter table public.outline_sections
  add constraint outline_sections_act_check check (act is null or act between 1 and 10);

alter table public.outline_sections drop constraint if exists outline_sections_numbers_check;
alter table public.outline_sections
  add constraint outline_sections_numbers_check
  check ((chapter_number is null or chapter_number >= 0) and (scene_number is null or scene_number >= 0));

alter table public.outline_sections drop constraint if exists outline_sections_related_check;
alter table public.outline_sections
  add constraint outline_sections_related_check
  check (
    (related_kind is null and related_id is null)
    or (related_kind in ('character', 'world', 'timeline', 'note') and related_id is not null)
  );
