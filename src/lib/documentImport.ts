/**
 * Story Bible entries (characters, world entries) from a Word document: the
 * whole document as one entry, one entry per section ("01 Veyrath", "02
 * Calder", …), or one per row of an index table ("Species | Category |
 * Primary role"). Each entry keeps its part of the document as written
 * (headings, tables, lists). Browser only (uses DOMParser).
 */

import { countWords, outlineText } from "@/lib/outlineDocs";

export type EntryKind = "world" | "character";

/** The most HTML one entry's document can hold (matches the database checks). */
export const MAX_ENTRY_DOC_CHARS = 2_000_000;
/** The most entries one document can add or update. */
export const MAX_DOC_IMPORT = 100;
export const ENTRY_FIELD_LIMITS = { name: 200, category: 60, summary: 500, documentName: 255 };

/** One entry, as sent to be saved: a new one, or an update to `entryId`. */
export interface DocImportItem {
  entryId?: string;
  name: string;
  /** World entries only. */
  category?: string;
  /** A world entry's one-line summary, or a character's role. */
  summary: string;
  documentHtml: string;
  documentName: string;
}

/** A table listing entries: "Species | Category | Primary role", one row each. */
export interface IndexTable {
  /** The heading above the table ("Species index"), or its first column's header. */
  label: string;
  rows: { name: string; details: [label: string, value: string][] }[];
}

export interface SourceDoc {
  /** The document as HTML, tidied: header rows marked, bold-line headings made headings. */
  html: string;
  /** The paragraph in Word's Title style, if any. */
  title: string;
  fileName: string;
  /** The heading levels it could be split at, and how many headings each has. */
  levels: { level: number; count: number; example: string }[];
  indexes: IndexTable[];
}

export interface DocSection {
  /** The heading without its numbering: "01  Veyrath" -> "Veyrath". */
  name: string;
  /** An italic line under the heading ("The Scientific Citadel"), or the entry's row in an index table. */
  summary: string;
  /** The entry's part of the document, without its heading and subtitle line. */
  html: string;
  words: number;
  /** Text before the document's first heading. */
  preamble: boolean;
  /** A section that is an index of the other entries (it starts unticked). */
  isIndex: boolean;
}

/** How to split a document into entries. */
export type Split = { by: "heading"; level: number } | { by: "rows"; table: number } | { by: "whole" };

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
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** "01  Veyrath", "1. Veyrath", "No. 3 – Calder" -> the name alone. */
export function cleanTitle(heading: string): string {
  const text = heading.replace(/\s+/g, " ").trim();
  const name = text.replace(/^(?:no\.?\s*)?\d{1,3}(?:\s*[.):\-–—]\s*|\s+)(?=\S)/i, "").trim();
  return (name || text).slice(0, ENTRY_FIELD_LIMITS.name);
}

/** A first column headed like a list of entries. */
const NAME_COLUMN = /^(names?|characters?|cast|species|creatures?|races?|peoples?|persons?|members?|factions?|places?|locations?|citadels?|societ(y|ies)|entr(y|ies)|items?|who)$/i;
/** A heading over a table of entries. */
const INDEX_HEADING = /\b(index|roster|cast( list)?|directory|overview|at a glance|who'?s who|list of)\b/i;

/** Tables that list entries one per row, with a header row and short, unique names in the first column. */
function findIndexes(body: HTMLElement): IndexTable[] {
  const out: IndexTable[] = [];
  const children = Array.from(body.children);
  for (const [i, table] of children.entries()) {
    if (!(table instanceof HTMLTableElement) || !table.tHead?.rows[0]) continue;
    const header = Array.from(table.tHead.rows[0].cells).map(textOf);
    const rows = Array.from(table.tBodies).flatMap((b) => Array.from(b.rows));
    if (header.length < 2 || rows.length < 2 || rows.some((r) => r.cells.length !== header.length)) continue;
    const before = children[i - 1];
    const heading = before && HEADING.test(before.tagName) ? textOf(before) : "";
    if (!NAME_COLUMN.test(header[0]) && !INDEX_HEADING.test(heading)) continue;
    const names = rows.map((r) => cleanTitle(textOf(r.cells[0])));
    if (names.some((n) => !n || n.length > 60 || n.split(" ").length > 6)) continue;
    if (new Set(names.map(norm)).size !== names.length) continue;
    out.push({
      label: heading || header[0],
      rows: rows.map((r, n) => ({
        name: names[n],
        details: header.slice(1).map((h, c): [string, string] => [h, textOf(r.cells[c + 1])]).filter(([, v]) => v),
      })),
    });
  }
  return out;
}

/**
 * Tidy converted HTML: a first table row that's all bold becomes a header
 * row, and in a document with no headings at all, short bold lines become
 * headings (Word users often bold a line instead of using a heading style).
 */
export function prepareDoc(html: string, title: string, fileName: string): SourceDoc {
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

  return { html: body.innerHTML, title, fileName, levels, indexes: findIndexes(body) };
}

/** A short italic line (or Word "Subtitle") at the top of a section. */
function isSubtitle(el: Element | undefined): el is Element {
  if (!el || el.tagName !== "P") return false;
  const text = textOf(el);
  return text.length > 0 && text.length <= 120 && !/[.!?]\s+\S/.test(text) && allWithin(el, ["EM", "I"]);
}

/** Blocks as a section: the subtitle line taken off the top. */
function toSection(name: string, blocks: Element[], preamble: boolean): DocSection {
  const rest = [...blocks];
  const summary = isSubtitle(rest[0]) ? textOf(rest.shift()!) : "";
  const html = rest.map((b) => b.outerHTML).join("");
  return { name, summary, html, words: countWords(outlineText(html)), preamble, isIndex: false };
}

/** One entry per heading at `level`, with text before the first heading as a "preamble" entry. */
function byHeading(doc: SourceDoc, level: number | null): DocSection[] {
  const parsed = new DOMParser().parseFromString(doc.html, "text/html");
  type Draft = { name: string; blocks: Element[]; preamble: boolean };
  const drafts: Draft[] = [{ name: doc.title || fileBase(doc.fileName), blocks: [], preamble: level !== null }];

  for (const el of Array.from(parsed.body.children)) {
    if (level !== null && el.tagName === `H${level}` && textOf(el)) {
      drafts.push({ name: cleanTitle(textOf(el)), blocks: [], preamble: false });
    } else {
      drafts[drafts.length - 1].blocks.push(el);
    }
  }

  // A heading at the very top names the whole document (one entry) or its introduction.
  const [top] = drafts[0].blocks;
  if (top && HEADING.test(top.tagName) && textOf(top) && !doc.title) {
    drafts[0].name = cleanTitle(textOf(top));
    drafts[0].blocks.shift();
  }

  return drafts.map((d) => toSection(d.name, d.blocks, d.preamble)).filter((s) => !s.preamble || s.words > 0);
}

/** The section under a heading (at any level) with this name: up to the next heading as high or higher. */
function namedSection(doc: SourceDoc, name: string): DocSection | null {
  const parsed = new DOMParser().parseFromString(doc.html, "text/html");
  const children = Array.from(parsed.body.children);
  const at = children.findIndex((el) => HEADING.test(el.tagName) && norm(cleanTitle(textOf(el))) === norm(name));
  if (at < 0) return null;
  const level = Number(HEADING.exec(children[at].tagName)![1]);
  const blocks: Element[] = [];
  for (const el of children.slice(at + 1)) {
    const m = HEADING.exec(el.tagName);
    if (m && Number(m[1]) <= level) break;
    blocks.push(el);
  }
  const section = toSection(cleanTitle(textOf(children[at])), blocks, false);
  return section.html || section.summary ? section : null;
}

/** An index row as an entry: its own section of the document if it has one, else the row's details. */
function rowSection(doc: SourceDoc, row: IndexTable["rows"][number]): DocSection {
  const summary = row.details.map(([, v]) => v).join(" · ").slice(0, ENTRY_FIELD_LIMITS.summary);
  const own = namedSection(doc, row.name);
  if (own) return { ...own, name: row.name, summary: own.summary || summary };
  const html = row.details.map(([k, v]) => `<p><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</p>`).join("");
  return { name: row.name, summary, html, words: countWords(outlineText(html)), preamble: false, isIndex: false };
}

/** The document split into entries. */
export function splitDoc(doc: SourceDoc, split: Split): DocSection[] {
  if (split.by === "rows") return (doc.indexes[split.table]?.rows ?? []).map((row) => rowSection(doc, row));
  const sections = byHeading(doc, split.by === "heading" ? split.level : null);
  if (split.by === "whole") return sections;

  // Fill summaries from an index table, and leave the index itself out by default.
  const rows = new Map(doc.indexes.flatMap((t) => t.rows).map((r) => [norm(r.name), r]));
  const names = new Set(sections.map((s) => norm(s.name)));
  const indexKeys = doc.indexes.map((t) => t.rows.map((r) => norm(r.name)).join("|"));
  /** Index tables in some HTML: tables whose first column lists exactly an index's names. */
  const indexesIn = (html: string) => {
    if (!indexKeys.length || !html.includes("<table")) return [];
    const parsed = new DOMParser().parseFromString(html, "text/html");
    return Array.from(parsed.querySelectorAll("table")).flatMap((table) => {
      const key = Array.from(table.tBodies)
        .flatMap((b) => Array.from(b.rows))
        .map((r) => (r.cells[0] ? norm(cleanTitle(textOf(r.cells[0]))) : ""))
        .join("|");
      const at = indexKeys.indexOf(key);
      return at >= 0 ? [doc.indexes[at]] : [];
    });
  };
  return sections.map((s) => {
    const row = rows.get(norm(s.name));
    const summary = s.summary || (row ? row.details.map(([, v]) => v).join(" · ").slice(0, ENTRY_FIELD_LIMITS.summary) : "");
    const isIndex = indexesIn(s.html).some(
      (t) => t.rows.filter((r) => names.has(norm(r.name)) && norm(r.name) !== norm(s.name)).length >= 2,
    );
    return { ...s, summary, isIndex };
  });
}

/**
 * Where to split a document into heading sections by default: at its top
 * level when that has two or more headings ("01 Veyrath", "02 Calder"). When
 * there's one top heading (the document's name, or a single entry's), split at
 * the next level only if those headings look like entries: numbered, or with
 * headings of their own beneath them.
 */
function defaultHeadingLevel(doc: SourceDoc): number | null {
  const [top, next] = doc.levels;
  if (!top) return null;
  if (top.count >= 2 || !next || next.count < 2) return top.level;
  const parsed = new DOMParser().parseFromString(doc.html, "text/html");
  const numbered = Array.from(parsed.body.children)
    .filter((el) => el.tagName === `H${next.level}`)
    .filter((el) => cleanTitle(textOf(el)) !== textOf(el)).length;
  const deeper = new RegExp(`<h[${next.level + 1}-6]\\b`, "i");
  const nested = byHeading(doc, next.level).filter((s) => !s.preamble && deeper.test(s.html)).length;
  return numbered >= 2 || nested >= 2 ? next.level : top.level;
}

/**
 * The default split: by heading sections, unless the document has an index
 * table (a list of species, a cast list) that lists its sections and maybe
 * more, or is mostly an index table; then one entry per row (a row with a
 * section of its own gets that section).
 */
export function defaultSplit(doc: SourceDoc): Split {
  const level = defaultHeadingLevel(doc);
  const byHeadings: Split = level === null ? { by: "whole" } : { by: "heading", level };
  const [index] = doc.indexes;
  if (!index) return byHeadings;
  const byRows: Split = { by: "rows", table: 0 };
  const sections = splitDoc(doc, byHeadings);
  const entries = sections.filter((s) => !s.preamble && !s.isIndex);
  if (sections.some((s) => s.isIndex)) return index.rows.length >= entries.length ? byRows : byHeadings;
  if (entries.length > 1) return byHeadings;
  // One entry by headings: split by rows only if the table is a good part of the
  // document (an index with an introduction), not a small table within a profile.
  const tableWords = countWords(index.rows.map((r) => [r.name, ...r.details.map(([, v]) => v)].join(" ")).join(" "));
  return tableWords * 3 >= countWords(outlineText(doc.html)) ? byRows : byHeadings;
}

/** The ways to split a document, with labels and how many entries each gives. `noun` names an entry. */
export function splitOptions(doc: SourceDoc, noun = "entry"): { split: Split; label: string; count: number }[] {
  const short = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);
  return [
    ...doc.indexes.slice(0, 2).map((t, table) => ({
      split: { by: "rows", table } as Split,
      label: `One ${noun} per row of “${short(t.label)}”`,
      count: t.rows.length,
    })),
    ...doc.levels.map((l) => {
      // Not counting an introduction or an index, which start unticked.
      const entries = splitDoc(doc, { by: "heading", level: l.level }).filter((s) => !s.preamble && !s.isIndex);
      return {
        split: { by: "heading", level: l.level } as Split,
        label: `At each heading like “${short(entries[0]?.name ?? l.example)}”`,
        count: entries.length,
      };
    }),
    { split: { by: "whole" }, label: `Keep it as one ${noun}`, count: 1 },
  ];
}

export const sameSplit = (a: Split, b: Split) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The part of a document for one entry (attaching or replacing its
 * document): the section with the entry's name, its row in an index table,
 * the document's only section, or else the whole document.
 */
export function sectionFor(doc: SourceDoc, entryName: string): DocSection {
  const own = namedSection(doc, entryName);
  if (own) return own;
  const row = doc.indexes.flatMap((t) => t.rows).find((r) => norm(r.name) === norm(entryName));
  if (row) return rowSection(doc, row);
  const split = defaultSplit(doc);
  const sections = split.by === "heading" ? splitDoc(doc, split).filter((s) => !s.preamble && !s.isIndex) : [];
  return sections.length === 1 ? sections[0] : splitDoc(doc, { by: "whole" })[0];
}

/** An existing entry with the same name, for an imported section to update instead of duplicating. */
export function matchingEntry<T extends { id: string; name: string }>(entries: T[], name: string): T | undefined {
  return entries.find((e) => norm(e.name) === norm(name));
}
