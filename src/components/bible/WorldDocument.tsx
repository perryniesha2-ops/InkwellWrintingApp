"use client";

import { useMemo } from "react";
import { sanitizeOutlineHtml } from "@/lib/outlineDocs";

const STYLES = `
.world-doc { color: var(--text-secondary); font-family: var(--font-inter); line-height: 1.65; overflow-wrap: anywhere; }
.world-doc > :first-child { margin-top: 0; }
.world-doc h1, .world-doc h2, .world-doc h3, .world-doc h4, .world-doc h5, .world-doc h6 {
  font-family: var(--font-dm-sans); letter-spacing: -0.01em; line-height: 1.3; margin: 1.5em 0 0.55em;
}
.world-doc h1, .world-doc h2, .world-doc h3 { color: var(--gold-primary); }
.world-doc h4, .world-doc h5, .world-doc h6 { color: var(--text-primary); }
.world-doc h1 { font-size: 1.3em; font-weight: 800; }
.world-doc h2 { font-size: 1.15em; font-weight: 700; }
.world-doc h3 { font-size: 1.03em; font-weight: 700; }
.world-doc h4, .world-doc h5, .world-doc h6 { font-size: 1em; font-weight: 600; }
.world-doc p { margin: 0 0 0.7em; }
.world-doc strong, .world-doc b { color: var(--text-primary); }
.world-doc ul, .world-doc ol { margin: 0 0 0.8em; padding-left: 1.4em; }
.world-doc ul { list-style: disc; }
.world-doc ol { list-style: decimal; }
.world-doc li { margin: 0.15em 0; }
.world-doc li > p { margin: 0; }
.world-doc blockquote { margin: 0 0 0.8em; padding-left: 0.9em; border-left: 2px solid var(--gold-border); color: var(--text-muted); }
.world-doc hr { border: none; border-top: 1px solid var(--border-color); margin: 1.2em 0; }
.world-doc a { color: var(--gold-primary); }
.world-doc .world-doc-table { overflow-x: auto; margin: 0.5em 0 1.2em; }
.world-doc table { width: 100%; border-collapse: collapse; font-size: 0.94em; }
.world-doc th { text-align: left; vertical-align: bottom; padding: 7px 12px; background: var(--bg-elevated); color: var(--text-primary); font-weight: 600; border-bottom: 1px solid var(--gold-border); }
.world-doc td { vertical-align: top; padding: 7px 12px; border-bottom: 1px solid var(--border-color); }
.world-doc tbody tr:nth-child(even) td { background: color-mix(in srgb, var(--bg-elevated) 55%, transparent); }
/* Whole words in cells: a table too wide for its space scrolls instead. */
.world-doc td, .world-doc th { overflow-wrap: break-word; }
.world-doc td > p, .world-doc th > p { margin: 0; }
.world-doc td > p + p, .world-doc th > p + p { margin-top: 0.35em; }
.world-doc.compact th, .world-doc.compact td { padding: 5px 8px; min-width: 4.5em; }
`;

/** Wrap each table so a wide one scrolls sideways instead of squeezing. */
function wrapTables(html: string): string {
  if (typeof DOMParser === "undefined" || !html.includes("<table")) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    const wrap = doc.createElement("div");
    wrap.className = "world-doc-table";
    table.replaceWith(wrap);
    wrap.append(table);
  }
  return doc.body.innerHTML;
}

/**
 * A world entry's uploaded document, as written: headings, tables, lists. The
 * stored HTML is sanitized here before it's shown.
 */
export default function WorldDocument({ html, subtitle, compact = false }: {
  html: string;
  /** The entry's one-line summary, shown in italics at the top. */
  subtitle?: string | null;
  /** Smaller type for the editor's side panel. */
  compact?: boolean;
}) {
  const safe = useMemo(() => wrapTables(sanitizeOutlineHtml(html)), [html]);
  return (
    <>
      <style>{STYLES}</style>
      {subtitle?.trim() && (
        <p style={{ margin: "0 0 0.9em", fontFamily: "var(--font-dm-sans)", fontStyle: "italic", fontSize: compact ? "14px" : "17px", color: "var(--gold-primary)" }}>
          {subtitle}
        </p>
      )}
      <div
        className={`world-doc${compact ? " compact" : ""}`}
        style={{ fontSize: compact ? "12.5px" : "14.5px" }}
        dangerouslySetInnerHTML={{ __html: safe }}
      />
    </>
  );
}
