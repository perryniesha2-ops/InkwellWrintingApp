/**
 * The Story Bible's outline records as a Word document (browser only): a
 * heading for each act, a heading for each record ("Chapter 3 · Sanai · The
 * Storm") and its "What happens" as paragraphs. The layout is the one
 * parseOutlineRecords reads, so an exported outline can be uploaded again.
 */

import { groupByAct, statusOf, type OutlineSection } from "@/lib/outlineRecords";

/** The records' act groups, in story order, as the export lays them out. Retired records are left out. */
export function outlineExportGroups(records: OutlineSection[]) {
  const groups = groupByAct(records.filter((r) => statusOf(r.status) !== "retired"));
  // Records without an act go first: after an act heading, an uploaded copy
  // would put them in that act.
  return [...groups.filter((g) => g.act === null), ...groups.filter((g) => g.act !== null)];
}

/**
 * "Chapter 3, Scene 2 · Sanai · The Storm", "Chapter 7: Loose idea" (no point
 * of view), or the title alone for a record without a chapter.
 */
export function recordHeading(r: OutlineSection): string {
  const title = r.title.trim();
  if (r.chapterNumber == null) return title || "Untitled record";
  const place = `Chapter ${r.chapterNumber}${r.sceneNumber != null ? `, Scene ${r.sceneNumber}` : ""}`;
  // A template's "Chapter 3" title would only repeat the place.
  const sameAsPlace = new RegExp(`^ch(?:apter)?\\.?\\s*${r.chapterNumber}\\b\\W*$`, "i").test(title);
  const pov = r.povCharacter?.trim();
  const rest = sameAsPlace ? "" : title;
  // "Chapter 7 · Loose idea" would read back with "Loose idea" as the point of view: a colon marks a title.
  if (!pov) return rest ? `${place}: ${rest}` : place;
  return [place, pov, rest].filter(Boolean).join(" · ");
}

const fileName = (storyTitle: string) =>
  `${(storyTitle.trim() || "story").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "story"}-outline.docx`;

/** Build the outline document and download it. Resolves to the number of records exported. */
export async function downloadOutlineDocx(records: OutlineSection[], storyTitle: string): Promise<number> {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const groups = outlineExportGroups(records);
  const count = groups.reduce((n, g) => n + g.records.length, 0);
  if (!count) throw new Error("There are no outline records to export.");

  const children = [new Paragraph({ text: `${storyTitle.trim() || "Outline"}: Outline`, heading: HeadingLevel.TITLE })];
  for (const group of groups) {
    children.push(new Paragraph({ text: group.label, heading: HeadingLevel.HEADING_1 }));
    for (const r of group.records) {
      children.push(new Paragraph({ text: recordHeading(r), heading: HeadingLevel.HEADING_2 }));
      const lines = (r.content ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      for (const line of lines) children.push(new Paragraph({ children: [new TextRun(line)], spacing: { after: 120 } }));
    }
  }

  const doc = new Document({
    title: `${storyTitle} outline`,
    styles: { default: { document: { run: { font: "Georgia", size: 22 } } } },
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName(storyTitle);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return count;
}
