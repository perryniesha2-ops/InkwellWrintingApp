/**
 * Turning an uploaded outline into outline records: one record per chapter,
 * for outlines written as chapter headings ("Chapter 1 · Sanai",
 * "Chapter 3: The Storm", "Prologue") under act headings ("Act One: …",
 * "Midpoint: …"), with the chapter's beats as the paragraphs or list items
 * under each heading ("Open. …", "Press. …").
 */

import type { DocBlock } from "@/lib/timelineImport";
import { titleFrom } from "@/lib/timelineImport";

export interface ImportedRecord {
  title: string;
  act: number | null;
  chapterNumber: number | null;
  povCharacter: string;
  /** The chapter's beats, one per line: "What happens". */
  content: string;
}

export interface RecordImportParse {
  records: ImportedRecord[];
  /** Headings after the last chapter whose text was left out ("Open questions and continuity notes"). */
  skipped: string[];
}

/** The bulk outline route takes at most this many records at once. */
export const MAX_IMPORT_RECORDS = 200;

const WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
const ROMAN = ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

/** "3", "three" or "III" as a number (up to 20, or X for roman numerals). */
function numberFrom(raw: string): number | null {
  const s = raw.toLowerCase();
  if (/^\d{1,3}$/.test(s)) return Number(s);
  const word = WORDS.indexOf(s);
  if (word > 0) return word;
  const roman = ROMAN.indexOf(s);
  return roman > 0 ? roman : null;
}

// "Chapter 1 · Sanai", "Ch. 12: The Storm", "Chapter Three – Callum"
const CHAPTER = /^(?:chapter|ch\.?)\s+(\d{1,3}|[a-z]+)\b\s*(?:[·•|:.,–—-]\s*)?(.*)$/i;
const UNNUMBERED = /^(prologue|epilogue|interlude)\b\s*(?:[·•|:.,–—-]\s*)?(.*)$/i;
// "Act One: Invisible no more", "Act Two, first half: Hunted", "ACT III"
const ACT = /^act\s+(\d{1,2}|[a-z]+)\b/i;

const SEPARATOR = /\s*(?:[·•|:]|\s[–—-]\s)\s*/;

interface ChapterHeading {
  number: number | null;
  pov: string;
  title: string;
}

/** A chapter heading's number, point of view and title, or null if the line isn't one. */
function chapterHeading(text: string, characters: string[]): ChapterHeading | null {
  if (text.length > 120) return null;
  let number: number | null = null;
  let rest: string;
  let title = "";
  const numbered = CHAPTER.exec(text);
  if (numbered) {
    number = numberFrom(numbered[1]);
    if (number === null) return null;
    rest = numbered[2];
  } else {
    const named = UNNUMBERED.exec(text);
    if (!named) return null;
    title = named[1][0].toUpperCase() + named[1].slice(1).toLowerCase();
    rest = named[2];
  }

  // "Sanai", "Sanai · The Body" or "The Storm": a part naming a character is the point of view.
  const parts = rest.split(SEPARATOR).map((p) => p.trim()).filter(Boolean);
  const known = (part: string) =>
    characters.some((c) => {
      const name = c.trim().toLowerCase();
      const p = part.toLowerCase();
      return name && (p === name || p === name.split(/\s+/)[0]);
    });
  let pov = parts.find(known) ?? "";
  // No Story Bible match: "Chapter 1 · Sanai" (one or two words after a dot) is still a point of view.
  if (!pov && parts.length === 1 && /^[^:–—-]*[·•|]/.test(text) && parts[0].split(/\s+/).length <= 2) pov = parts[0];
  const titled = parts.filter((p) => p !== pov).join(" · ");
  return { number, pov, title: [title, titled].filter(Boolean).join(": ") };
}

/** A beat's label ("Open." or "Press:"), so a title can be made from the text after it. */
const BEAT_LABEL = /^[A-Z][\p{L}']*(?: [\p{L}']+)?[.:]\s+(?=\S)/u;

/** A short title from a chapter's first beat ("A call to Mom on the way to the shift"). */
function titleFromBeats(lines: string[]): string {
  const first = lines.find((l) => l.trim()) ?? "";
  const label = BEAT_LABEL.exec(first);
  // Not "Mr. Merrick…" or "Dr. Lee…": those start the sentence.
  let body = label && !/^(mr|mrs|ms|dr|st|mt|jr|sr)[.]/i.test(first) ? first.slice(label[0].length) : first;
  // "A call to Mom on the way to the shift: the smooth lie…" -> the part before the colon.
  const colon = body.indexOf(": ");
  if (colon >= 15 && colon <= 80) body = body.slice(0, colon);
  const title = titleFrom(body);
  // Not cut inside brackets: "the smooth lie ('I ate" -> "the smooth lie".
  const open = title.lastIndexOf("(");
  return open > 15 && !title.slice(open).includes(")") ? title.slice(0, open).trim() : title;
}

/**
 * The chapters in an outline's blocks (from docBlocks), as records. Empty when
 * the outline has no chapter headings. Text before the first chapter and
 * after a later non-chapter heading at the chapters' level (or above) is left
 * out.
 */
export function parseOutlineRecords(blocks: DocBlock[], characters: string[] = []): RecordImportParse {
  const records: ImportedRecord[] = [];
  const skipped: string[] = [];
  let act: number | null = null;
  let current: { heading: ChapterHeading; lines: string[] } | null = null;
  let chapterLevel: number | null = null;

  const finish = () => {
    if (!current) return;
    const { heading, lines } = current;
    const content = lines.join("\n").trim();
    const fallback = heading.number !== null ? `Chapter ${heading.number}` : "Untitled chapter";
    records.push({
      title: (heading.title || (content ? titleFromBeats(lines) : "") || fallback).slice(0, 300),
      act,
      chapterNumber: heading.number,
      povCharacter: heading.pov,
      content,
    });
    current = null;
  };

  for (const block of blocks) {
    if (block.kind === "table") {
      if (current) current.lines.push(...block.rows.map((r) => r.filter(Boolean).join(" · ")).filter(Boolean));
      continue;
    }
    const text = block.text.trim();
    const level = block.kind === "heading" ? block.level : null;
    // A heading, or a short line all in bold typed without a heading style.
    const headingLike = level !== null || (block.kind === "text" && !block.listItem && block.bold && text.length <= 120);

    // A plain paragraph is a chapter heading only when it's short and isn't a sentence ("Chapter 7 depends on it.").
    const plainHeading = block.kind === "text" && !block.listItem && text.length <= 80 && !/[.!?]["”’)]*$/.test(text);
    const chapter = headingLike || plainHeading ? chapterHeading(text, characters) : null;
    if (chapter) {
      finish();
      skipped.length = 0;
      if (level !== null && chapterLevel === null) chapterLevel = level;
      current = { heading: chapter, lines: [] };
      continue;
    }

    const actMatch = headingLike ? ACT.exec(text) : null;
    const actNumber = actMatch ? numberFrom(actMatch[1]) : null;
    if (actNumber !== null) {
      finish();
      act = actNumber;
      continue;
    }

    // Another heading at the chapters' level or above ("Midpoint: …", "Open questions…") ends the chapter.
    const endsChapter = headingLike && (level === null ? !current : chapterLevel === null || level <= chapterLevel);
    if (endsChapter) {
      finish();
      if (records.length) skipped.push(text);
      continue;
    }

    if (current) current.lines.push(text);
  }
  finish();

  // Only what comes after the last chapter counts as left out ("Midpoint: …" between chapters has no text of its own).
  return { records: records.slice(0, MAX_IMPORT_RECORDS), skipped };
}
