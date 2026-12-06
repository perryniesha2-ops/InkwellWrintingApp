-- A world entry can hold a document uploaded from Word (a society's profile,
-- a magic system, a place), kept as written: headings, tables and lists.
--   document_html   the converted HTML (sanitized again whenever it's shown)
--   document_name   the uploaded file's name
-- The table's existing row level security covers the new columns.

alter table public.world_entries
  add column if not exists document_html text,
  add column if not exists document_name text;

alter table public.world_entries
  drop constraint if exists world_entries_document_html_length;
alter table public.world_entries
  add constraint world_entries_document_html_length
  check (document_html is null or char_length(document_html) <= 2000000);
