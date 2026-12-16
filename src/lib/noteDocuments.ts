/**
 * Documents attached to notes: opening them and reading their text. They're
 * in a private bucket (see supabase/migrations/20261216000000_note_documents.sql),
 * so every read goes through the signed-in person's access. Browser only.
 */

import { createClient } from "@/lib/supabase/client";
import { readDocxHtml } from "@/lib/outlineDocs";
import { fileExtension, type NoteAttachment } from "@/lib/notes";

export const DOCUMENTS_BUCKET = "note-documents";
const SIGNED_URL_SECONDS = 60 * 5;

/** Extensions whose text can be shown on the page. */
const PLAIN_TEXT = ["txt", "md", "csv"];
export const canShowText = (a: NoteAttachment) => fileExtension(a.name) === "docx" || PLAIN_TEXT.includes(fileExtension(a.name));

/** A document's contents: Word files as HTML (unsanitized), others as plain text. */
export type DocumentText = { html: string } | { text: string };

/** Throws an Error with a message to show. */
export async function readNoteDocumentText(a: Pick<NoteAttachment, "path" | "name">): Promise<DocumentText> {
  const { data, error } = await createClient().storage.from(DOCUMENTS_BUCKET).download(a.path);
  if (error || !data) throw new Error(`${a.name} couldn't be loaded.`);
  const ext = fileExtension(a.name);
  if (ext === "docx") return { html: (await readDocxHtml(new File([data], a.name, { type: data.type }))).html };
  if (PLAIN_TEXT.includes(ext)) {
    const text = (await data.text()).trim();
    if (!text) throw new Error("That document looks empty.");
    return { text };
  }
  throw new Error(`The text of .${ext} files can't be shown here.`);
}

/**
 * Types a browser shows in a tab. Others (Word, spreadsheets…) would just
 * download, leaving the new tab blank, so they're downloaded instead.
 */
const VIEWABLE = ["pdf", "txt", "md", "csv"];
export const canOpenInBrowser = (a: Pick<NoteAttachment, "name">) => VIEWABLE.includes(fileExtension(a.name));

/** Save a document under its original name, without opening or navigating any tab. */
async function downloadNoteDocument(a: NoteAttachment): Promise<string | null> {
  const { data, error } = await createClient().storage.from(DOCUMENTS_BUCKET).download(a.path);
  if (error || !data) return `${a.name} couldn't be downloaded.`;
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = a.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start saving before letting the file go.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return null;
}

/**
 * Open a document in a new tab (types the browser can show), or download it
 * under its original name. Call straight from a click: the tab is opened
 * first so popup blockers allow it, then pointed at a short-lived signed
 * link. Resolves to an error message, or null.
 */
export async function openNoteDocument(a: NoteAttachment, mode: "open" | "download" = "open"): Promise<string | null> {
  if (mode === "download" || !canOpenInBrowser(a)) return downloadNoteDocument(a);
  const tab = window.open("", "_blank");
  if (!tab) return "Your browser blocked the new tab. Allow pop-ups for this site, or use Download.";
  const { data, error } = await createClient().storage.from(DOCUMENTS_BUCKET).createSignedUrl(a.path, SIGNED_URL_SECONDS);
  if (error || !data) {
    tab.close();
    return `${a.name} couldn't be opened.`;
  }
  tab.opener = null;
  tab.location.href = data.signedUrl;
  return null;
}
