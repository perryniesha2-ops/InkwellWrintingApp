-- A character can hold a document uploaded from Word (a profile, a species
-- sheet, a row of a cast list), kept as written: headings, tables and lists.
--   document_html   the converted HTML (sanitized again whenever it's shown)
--   document_name   the uploaded file's name
-- The table's existing row level security covers the new columns.

alter table public.characters
  add column if not exists document_html text,
  add column if not exists document_name text;

alter table public.characters
  drop constraint if exists characters_document_html_length;
alter table public.characters
  add constraint characters_document_html_length
  check (document_html is null or char_length(document_html) <= 2000000);
