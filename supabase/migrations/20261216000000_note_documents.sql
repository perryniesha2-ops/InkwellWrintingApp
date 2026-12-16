-- Documents attached to notes (PDFs, Word files, spreadsheets, text files).
-- Listed in bible_notes.attachments next to image clippings, with
-- "kind": "file" (see src/lib/notes.ts). Unlike images they go in a private
-- bucket and are opened through short-lived signed links, since research
-- documents are often not meant to be public.
--
-- Files live under <user id>/notes/<note id>/…, the same layout as images.
-- Anyone who can view the note's Story Bible can read them; anyone who can
-- edit it can add them (into their own folder); people delete only their own.

insert into storage.buckets (id, name, public, file_size_limit)
values ('note-documents', 'note-documents', false, 26214400) -- 25 MB
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "note_documents_select" on storage.objects;
create policy "note_documents_select" on storage.objects
  for select using (
    bucket_id = 'note-documents'
    and exists (
      select 1 from public.bible_notes n
      where n.id::text = (storage.foldername(name))[3]
        and public.can_view_bible(n.bible_id::text)
    )
  );

drop policy if exists "note_documents_insert" on storage.objects;
create policy "note_documents_insert" on storage.objects
  for insert with check (
    bucket_id = 'note-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] = 'notes'
    and exists (
      select 1 from public.bible_notes n
      where n.id::text = (storage.foldername(name))[3]
        and public.can_edit_bible(n.bible_id::text)
    )
  );

drop policy if exists "note_documents_delete" on storage.objects;
create policy "note_documents_delete" on storage.objects
  for delete using (
    bucket_id = 'note-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
