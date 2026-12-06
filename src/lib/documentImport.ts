/**
 * World entries from a Word document: a whole document as one entry, or one
 * entry per section ("01 Veyrath", "02 Calder", …), each keeping its
 * formatting (headings, tables, lists). Browser only (uses DOMParser).
 */

import { countWords, outlineText } from "@/lib/outlineDocs";

/** The most HTML one world entry's document can hold (matches the database check). */
export const MAX_WORLD_DOC_CHARS = 2_000_000;
/** The most entries one document can add or update. */
export const MAX_WORLD_IMPORT = 100;
export const WORLD_FIELD_LIMITS = { title: 200, category: 60, oneLine: 500, documentName: 255 };

/** One section of a document, as sent to be saved: a new entry, or an update to `entryId`. */
export interface WorldImportItem {
  entryId?: string;
  title: string;
  category: string;
  oneLine: string;
  documentHtml: string;
  documentName: string;
}

export interface WorldDoc {
  /** The document as HTML, tidied: header rows marked, bold-line headings made headings. */
  html: string;
  /** The paragraph in Word's Title style, if any. */
  title: string;
  fileName: string;
  /** The heading levels it could be split at, and how many headings each has. */
  levels: { level: number; count: number; example: string }[];
}

export interface WorldSection {
  /** The heading without its numbering: "01  Veyrath" -> "Veyrath". */
  title: string;
  /** An italic line just under the heading ("The Scientific Citadel"), used as the one-line summary. */
  subtitle: string;
  /** The section without its heading and subtitle line. */
  html: string;
  words: number;
  /** Text before the document's first heading. */
  preamble: boolean;
}

const HEADING = /^H([1-6])$/;

/** Every bit of text in `el` is inside one of `tags` (and there is some text). */
function allWithin(el: Element, tags: string[]): boolean {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let any = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    any = true;
    let inside = false;
    for (let p = node.parentElement; p && p !== el; p = p.parentElement) {
      if (tags.includes(p.tagName)) {
        inside = true;
        break;
      }
    }
    if (!inside) return false;
  }
  return any;
}

const textOf = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
const fileBase = (name: string) => name.replace(/\.docx$/i, "").trim() || "Untitled";

/** "01  Veyrath", "1. Veyrath", "No. 3 – Calder" -> the name alone. */
export function cleanTitle(heading: string): string {
  const text = heading.replace(/\s+/g, " ").trim();
  const name = text.replace(/^(?:no\.?\s*)?\d{1,3}(?:\s*[.):\-–—]\s*|\s+)(?=\S)/i, "").trim();
  return (name || text).slice(0, 200);
}

/**
 * Tidy converted HTML: a first table row that's all bold becomes a header
 * row, and in a document with no headings at all, short bold lines become
 * headings (Word users often bold a line instead of using a heading style).
 */
export function prepareWorldDoc(html: string, title: string, fileName: string): WorldDoc {
  const doc = new DOMParser().parseFromString(html, "text/html");

  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.querySelector("th")) continue;
    const first = table.rows[0];
    if (!first || first.cells.length < 2 || !Array.from(first.cells).every((c) => allWithin(c, ["STRONG", "B"]))) continue;
    const head = doc.createElement("tr");
    for (const cell of Array.from(first.cells)) {
      const th = doc.createElement("th");
      for (const attr of ["colspan", "rowspan"]) {
        const v = cell.getAttribute(attr);
        if (v) th.setAttribute(attr, v);
      }
      th.append(...Array.from(cell.childNodes));
      head.append(th);
    }
    const thead = doc.createElement("thead");
    thead.append(head);
    first.remove();
    table.prepend(thead);
  }

  const body = doc.body;
  if (!body.querySelector("h1, h2, h3, h4, h5, h6")) {
    for (const p of Array.from(body.children)) {
      const text = textOf(p);
      if (p.tagName === "P" && text.length <= 80 && !/[.,;:]$/.test(text) && allWithin(p, ["STRONG", "B"])) {
        const h = doc.createElement("h2");
        h.textContent = text;
        p.replaceWith(h);
      }
    }
  }

  const counts = new Map<number, { count: number; example: string }>();
  for (const el of Array.from(body.children)) {
    const m = HEADING.exec(el.tagName);
    if (!m || !textOf(el)) continue;
    const level = Number(m[1]);
    const seen = counts.get(level);
    counts.set(level, { count: (seen?.count ?? 0) + 1, example: seen?.example ?? textOf(el) });
  }
  const levels = [...counts.entries()]
    .filter(([level]) => level <= 4)
    .sort(([a], [b]) => a - b)
    .map(([level, { count, example }]) => ({ level, count, example }));

  return { html: body.innerHTML, title, fileName, levels };
}

/**
 * Where to split a document into entries by default: at its top heading level
 * when that has two or more headings ("01 Veyrath", "02 Calder"). When there's
 * one top heading (the document's name, or a single society's), split at the
 * next level only if those headings look like entries: numbered, or with
 * headings of their own beneath them. Null: keep it as one entry.
 */
export function defaultSplitLevel(doc: WorldDoc): number | null {
  const [top, next] = doc.levels;
  if (!top) return null;
  if (top.count >= 2 || !next || next.count < 2) return top.level;
  const parsed = new DOMParser().parseFromString(doc.html, "text/html");
  const numbered = Array.from(parsed.body.children)
    .filter((el) => el.tagName === `H${next.level}`)
    .filter((el) => cleanTitle(textOf(el)) !== textOf(el)).length;
  const deeper = new RegExp(`<h[${next.level + 1}-6]\\b`, "i");
  const nested = splitWorldDoc(doc, next.level).filter((s) => !s.preamble && deeper.test(s.html)).length;
  return numbered >= 2 || nested >= 2 ? next.level : top.level;
}

/** A short italic line (or Word "Subtitle") at the top of a section. */
function isSubtitle(el: Element | undefined): el is Element {
  if (!el || el.tagName !== "P") return false;
  const text = textOf(el);
  return text.length > 0 && text.length <= 120 && !/[.!?]\s+\S/.test(text) && allWithin(el, ["EM", "I"]);
}

/**
 * The document as entries: one per heading at `level` (with text before the
 * first heading as a "preamble" entry), or the whole document as one entry
 * when `level` is null.
 */
export function splitWorldDoc(doc: WorldDoc, level: number | null): WorldSection[] {
  const parsed = new DOMParser().parseFromString(doc.html, "text/html");
  const fallback = doc.title || fileBase(doc.fileName);
  type Draft = { title: string; blocks: Element[]; preamble: boolean };
  const drafts: Draft[] = [{ title: fallback, blocks: [], preamble: level !== null }];

  for (const el of Array.from(parsed.body.children)) {
    if (level !== null && el.tagName === `H${level}` && textOf(el)) {
      drafts.push({ title: cleanTitle(textOf(el)), blocks: [], preamble: false });
    } else {
      drafts[drafts.length - 1].blocks.push(el);
    }
  }

  // A heading at the very top names the whole document (one entry) or its introduction.
  const [top] = drafts[0].blocks;
  if (top && HEADING.test(top.tagName) && textOf(top) && !doc.title) {
    drafts[0].title = cleanTitle(textOf(top));
    drafts[0].blocks.shift();
  }

  const out: WorldSection[] = [];
  for (const d of drafts) {
    const blocks = [...d.blocks];
    const subtitle = isSubtitle(blocks[0]) ? textOf(blocks.shift()!) : "";
    const html = blocks.map((b) => b.outerHTML).join("");
    const words = countWords(outlineText(html));
    if (d.preamble && !words) continue;
    out.push({ title: d.title, subtitle, html, words, preamble: d.preamble });
  }
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * The part of a document for one entry (replacing that entry's document): the
 * section with the entry's name, or else the whole document.
 */
export function sectionFor(doc: WorldDoc, entryTitle: string): WorldSection {
  const level = defaultSplitLevel(doc);
  const sections = splitWorldDoc(doc, level).filter((s) => !s.preamble);
  if (sections.length === 1) return sections[0];
  return sections.find((s) => norm(s.title) === norm(entryTitle)) ?? splitWorldDoc(doc, null)[0];
}

/** An existing entry with the same name, for an imported section to update instead of duplicating. */
export function matchingEntry<T extends { id: string; title: string }>(entries: T[], title: string): T | undefined {
  return entries.find((e) => norm(e.title) === norm(title));
}
