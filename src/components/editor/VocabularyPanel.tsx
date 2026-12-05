"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, Info, Library, Search, X } from "lucide-react";
import type { Editor } from "@tiptap/react";
import {
  categoryFor,
  fitToSelection,
  GUIDE_CATEGORIES,
  GUIDE_TIPS,
  GUIDE_WORD_COUNT,
  searchGuide,
  type GuideCategory,
  type GuideEntry,
} from "@/lib/vocabularyGuide";
import { replaceTarget, selectionTarget, textBefore } from "@/components/editor/wordTarget";

interface VocabularyPanelProps {
  editor: Editor | null;
  isOpen: boolean;
  onClose: () => void;
}

const ALL = "all";
/** Tells screen reader users what Enter does on a word. */
const HINT_ID = "vocabulary-guide-key-hint";

const sectionLabel: CSSProperties = {
  fontSize: "10px",
  fontFamily: "var(--font-inter)",
  fontWeight: 600,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  color: "var(--text-dim)",
};

const iconButton: CSSProperties = {
  color: "var(--text-muted)",
  background: "none",
  border: "1px solid transparent",
  cursor: "pointer",
  display: "flex",
  padding: "4px",
};

function EntryRow({
  entry,
  active,
  replacing,
  preview,
  onSelect,
  onChoose,
}: {
  entry: GuideEntry;
  active: boolean;
  /** The selected text a double-click would replace, if any. */
  replacing: string | null;
  /** What would go in its place ("glanced" for "looked"). */
  preview: string;
  onSelect: () => void;
  onChoose: () => void;
}) {
  const word = entry.word.toLowerCase();
  const action = replacing ? `Replace “${replacing}” with “${preview}”` : `Copy “${word}”`;
  return (
    <li style={{ listStyle: "none", marginBottom: "2px" }}>
      <div
        role="button"
        tabIndex={0}
        aria-label={`${entry.word}: ${entry.meaning}. ${entry.example}`}
        aria-describedby={HINT_ID}
        title={`Double-click to ${action.charAt(0).toLowerCase()}${action.slice(1)}`}
        // The clicks of a double-click don't toggle the row.
        onClick={(e) => {
          if (e.detail <= 1) onSelect();
        }}
        onDoubleClick={onChoose}
        // A double-click shouldn't also select the text in the row.
        onMouseDown={(e) => {
          if (e.detail > 1) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onChoose();
          } else if (e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        style={{
          padding: "7px 10px",
          cursor: "pointer",
          outlineOffset: "-2px",
          borderLeft: `2px solid ${active ? "var(--gold-primary)" : "transparent"}`,
          background: active ? "var(--gold-subtle)" : "transparent",
          transition: "background 0.12s",
        }}
        onMouseEnter={(e) => {
          if (!active) (e.currentTarget as HTMLElement).style.background = "var(--bg-elevated)";
        }}
        onMouseLeave={(e) => {
          if (!active) (e.currentTarget as HTMLElement).style.background = "transparent";
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: "8px" }}>
          <span style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "13.5px", color: active ? "var(--gold-primary)" : "var(--text-primary)" }}>
            {entry.word}
          </span>
          <span style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>{entry.meaning}</span>
        </div>
        <p style={{ margin: "2px 0 0", fontSize: "12px", fontStyle: "italic", color: "var(--text-secondary)", lineHeight: 1.5 }}>
          {entry.example}
        </p>
      </div>
      {active && (
        <div style={{ padding: "0 10px 8px 12px", background: "var(--gold-subtle)", borderLeft: "2px solid var(--gold-primary)" }}>
          <button
            onClick={onChoose}
            style={{
              display: "inline-flex", alignItems: "center", gap: "5px", maxWidth: "100%", padding: "4px 9px",
              fontSize: "11px", fontFamily: "var(--font-inter)", fontWeight: 600, cursor: "pointer",
              background: "var(--bg-surface)", border: "1px solid var(--gold-border)", color: "var(--gold-primary)",
              overflowWrap: "anywhere", textAlign: "left",
            }}>
            {action}
            <ArrowRight style={{ width: "10px", height: "10px", flexShrink: 0 }} />
          </button>
        </div>
      )}
    </li>
  );
}

function Tips({ onBack }: { onBack: () => void }) {
  return (
    <div style={{ padding: "14px 16px 24px" }}>
      <button onClick={onBack} style={{ ...iconButton, gap: "5px", alignItems: "center", padding: "2px 0", marginBottom: "12px", fontSize: "11px", fontFamily: "var(--font-inter)", fontWeight: 600 }}>
        <ArrowLeft style={{ width: "12px", height: "12px" }} /> Back to the words
      </button>
      <p style={{ margin: "0 0 18px", fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: 1.6 }}>
        Search for the ordinary word you already use (look, hold, walk, put, sit), or browse by the physical
        experience you want to describe.
      </p>
      {GUIDE_TIPS.map((tip) => {
        const List = tip.ordered ? "ol" : "ul";
        return (
          <section key={tip.title} style={{ marginBottom: "18px" }}>
            <h3 style={{ ...sectionLabel, margin: "0 0 6px" }}>{tip.title}</h3>
            {tip.intro && <p style={{ margin: "0 0 6px", fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: 1.6 }}>{tip.intro}</p>}
            {tip.items && (
              <List style={{ margin: "0 0 6px", paddingLeft: "18px", fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: 1.6, listStyle: tip.ordered ? "decimal" : "disc" }}>
                {tip.items.map((item) => (
                  <li key={item.text} style={{ marginBottom: "3px" }}>
                    {item.label && <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>{item.label}: </strong>}
                    {item.text}
                  </li>
                ))}
              </List>
            )}
            {tip.outro && <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.6 }}>{tip.outro}</p>}
          </section>
        );
      })}
    </div>
  );
}

/** The Descriptive Writing Reference Guide: browse or search words by category, double-click one to put it in the manuscript. */
export default function VocabularyPanel({ editor, isOpen, onClose }: VocabularyPanelProps) {
  const [categoryId, setCategoryId] = useState(ALL);
  const [query, setQuery] = useState("");
  const [showTips, setShowTips] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  /** The selected text in the manuscript and the words just before it. */
  const [target, setTarget] = useState<{ text: string; before: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const flash = (text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2500);
  };

  // Follow the selection in the editor. Every transaction, not just
  // "selectionUpdate": that doesn't fire when the selected text changes.
  useEffect(() => {
    if (!editor || !isOpen) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      const t = selectionTarget(editor);
      const next = t ? { text: t.text, before: textBefore(editor, t) } : null;
      setTarget((prev) => (prev?.text === next?.text && prev?.before === next?.before ? prev : next));
    };
    const onTransaction = () => {
      clearTimeout(timer);
      timer = setTimeout(check, 150);
    };
    editor.on("transaction", onTransaction);
    timer = setTimeout(check, 0);
    return () => {
      clearTimeout(timer);
      editor.off("transaction", onTransaction);
    };
  }, [editor, isOpen]);

  const sections = useMemo(
    () => searchGuide(query, categoryId === ALL ? GUIDE_CATEGORIES : GUIDE_CATEGORIES.filter((c) => c.id === categoryId)),
    [query, categoryId],
  );
  const category = GUIDE_CATEGORIES.find((c) => c.id === categoryId) ?? null;
  const canReplace = !!target && !!editor?.isEditable;
  const suggested = target ? categoryFor(target.text) : null;

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [categoryId, query, showTips]);

  const pickCategory = (id: string) => {
    setCategoryId(id);
    setActiveKey(null);
    setShowTips(false);
  };

  const copy = (word: string) => {
    if (!navigator.clipboard) {
      flash("Select a word in your manuscript to replace it");
      return;
    }
    navigator.clipboard.writeText(word).then(
      () => flash(`✓ Copied “${word}”`),
      () => flash(`Couldn't copy “${word}”`),
    );
  };

  /** Replace the selected text with the word, in its tense and capitals, or copy the word. */
  const choose = (cat: GuideCategory, entry: GuideEntry) => {
    const t = editor?.isEditable ? selectionTarget(editor) : null;
    if (!editor || !t) {
      copy(entry.word.toLowerCase());
      return;
    }
    const before = textBefore(editor, t);
    const insert = fitToSelection(entry, cat, t.text, before);
    setTarget({ text: insert, before });
    replaceTarget(editor, t, insert);
    flash(`✓ Replaced “${t.text}” with “${insert}”`);
  };

  const shown = sections.reduce((n, s) => n + s.entries.length, 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, x: 320 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 320 }}
          transition={{ type: "spring", damping: 28, stiffness: 280 }}
          role="complementary"
          aria-label="Vocabulary Guide"
          style={{
            position: "fixed", right: 0, top: "48px", bottom: 0, width: "320px",
            display: "flex", flexDirection: "column", zIndex: 40,
            background: "var(--bg-surface)", borderLeft: "1px solid var(--border-color)", fontFamily: "var(--font-inter)",
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 12px 0 16px", height: "48px", flexShrink: 0, borderBottom: "1px solid var(--border-color)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Library style={{ width: "14px", height: "14px", color: "var(--gold-primary)" }} />
              <span style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "13px", color: "var(--text-primary)", letterSpacing: "-0.01em" }}>
                Vocabulary Guide
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "2px" }}>
              <button
                onClick={() => setShowTips((s) => !s)}
                aria-pressed={showTips}
                title="How to use this guide"
                aria-label="How to use this guide"
                style={{
                  ...iconButton,
                  color: showTips ? "var(--gold-primary)" : "var(--text-muted)",
                  background: showTips ? "var(--gold-subtle)" : "none",
                  borderColor: showTips ? "var(--gold-border)" : "transparent",
                }}>
                <Info style={{ width: "14px", height: "14px" }} />
              </button>
              <button onClick={onClose} title="Close" aria-label="Close vocabulary guide" style={iconButton}>
                <X style={{ width: "14px", height: "14px" }} />
              </button>
            </div>
          </div>

          {!showTips && (
            <div style={{ padding: "12px 16px 10px", borderBottom: "1px solid var(--border-color)", flexShrink: 0 }}>
              {/* Search */}
              <div style={{ position: "relative", marginBottom: "10px" }}>
                <Search style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", width: "13px", height: "13px", color: "var(--text-dim)" }} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveKey(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && query) {
                      e.preventDefault();
                      setQuery("");
                    }
                  }}
                  placeholder="A word you used: look, walk, sit…"
                  aria-label="Search the vocabulary guide"
                  maxLength={60}
                  style={{
                    width: "100%", padding: "8px 30px 8px 32px", background: "var(--bg-elevated)",
                    border: "1px solid var(--border-color)", color: "var(--text-primary)", fontSize: "13px",
                    fontFamily: "var(--font-inter)", outline: "none",
                  }}
                  onFocus={(e) => { e.target.style.borderColor = "var(--gold-primary)"; }}
                  onBlur={(e) => { e.target.style.borderColor = "var(--border-color)"; }}
                />
                {query && (
                  <button
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    title="Clear search"
                    style={{ ...iconButton, position: "absolute", right: "4px", top: "50%", transform: "translateY(-50%)", color: "var(--text-dim)" }}>
                    <X style={{ width: "12px", height: "12px" }} />
                  </button>
                )}
              </div>

              {/* Categories */}
              <div role="group" aria-label="Categories" style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                {[{ id: ALL, label: "All", title: `All ${GUIDE_WORD_COUNT} words` }, ...GUIDE_CATEGORIES].map((c) => {
                  const on = c.id === categoryId;
                  return (
                    <button
                      key={c.id}
                      onClick={() => pickCategory(c.id)}
                      aria-pressed={on}
                      title={c.title}
                      style={{
                        padding: "3px 8px", fontSize: "11px", fontFamily: "var(--font-inter)", fontWeight: on ? 600 : 500,
                        cursor: "pointer", transition: "all 0.12s",
                        background: on ? "var(--gold-subtle)" : "var(--bg-elevated)",
                        border: `1px solid ${on ? "var(--gold-border)" : "var(--border-color)"}`,
                        color: on ? "var(--gold-primary)" : "var(--text-secondary)",
                      }}>
                      {c.label}
                    </button>
                  );
                })}
              </div>

              {/* What a double-click does */}
              <p style={{ margin: "10px 0 0", fontSize: "11px", color: "var(--text-muted)", lineHeight: 1.5, overflowWrap: "anywhere" }}>
                {canReplace ? (
                  <>Double-click a word to replace <strong style={{ color: "var(--text-primary)" }}>“{target!.text}”</strong>.</>
                ) : editor?.isEditable === false ? (
                  "Double-click a word to copy it."
                ) : (
                  "Select a word in your manuscript, then double-click a word here to replace it."
                )}
              </p>
              {suggested && suggested.id !== categoryId && (
                <button
                  onClick={() => {
                    pickCategory(suggested.id);
                    setQuery("");
                  }}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: "5px", marginTop: "6px", padding: "3px 8px",
                    fontSize: "11px", fontFamily: "var(--font-inter)", fontWeight: 600, cursor: "pointer",
                    background: "none", border: "1px dashed var(--gold-border)", color: "var(--gold-primary)", textAlign: "left",
                  }}>
                  Words for “{target!.text}”: {suggested.title}
                  <ArrowRight style={{ width: "10px", height: "10px" }} />
                </button>
              )}
            </div>
          )}

          {/* Content */}
          <div ref={listRef} style={{ flex: 1, overflowY: "auto", position: "relative" }}>
            {notice && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                role="status"
                style={{
                  position: "sticky", top: 0, zIndex: 2, margin: "8px 12px 0", padding: "8px 12px",
                  background: "var(--gold-subtle)", border: "1px solid var(--gold-border)",
                  fontSize: "12px", color: "var(--gold-primary)", backdropFilter: "blur(6px)", overflowWrap: "anywhere",
                }}>
                {notice}
              </motion.div>
            )}

            {showTips ? (
              <Tips onBack={() => setShowTips(false)} />
            ) : shown === 0 ? (
              <div style={{ padding: "2.5rem 1.25rem", textAlign: "center" }}>
                <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: "0 0 10px", overflowWrap: "anywhere" }}>
                  No words match “{query.trim()}”{category ? ` in ${category.title}` : ""}.
                </p>
                {category && (
                  <button
                    onClick={() => pickCategory(ALL)}
                    style={{ padding: "5px 12px", fontSize: "12px", fontFamily: "var(--font-inter)", fontWeight: 600, cursor: "pointer", background: "none", border: "1px solid var(--border-color)", color: "var(--text-secondary)" }}>
                    Search all categories
                  </button>
                )}
              </div>
            ) : (
              <>
                <span id={HINT_ID} style={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
                  {canReplace ? `Press Enter to replace “${target!.text}” with this word.` : "Press Enter to copy this word."}
                </span>
                {query.trim() && (
                  <p style={{ ...sectionLabel, margin: "12px 16px 0" }}>
                    {shown} {shown === 1 ? "word" : "words"}
                  </p>
                )}
                {sections.map(({ category: cat, entries }) => (
                  <section key={cat.id} aria-label={cat.title} style={{ paddingBottom: "10px" }}>
                    <div
                      style={{
                        position: "sticky", top: 0, zIndex: 1, background: "var(--bg-surface)",
                        display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px",
                        padding: "12px 16px 6px",
                      }}>
                      <h3 style={{ margin: 0, fontFamily: "var(--font-dm-sans)", fontWeight: 800, fontSize: "13px", letterSpacing: "-0.01em", color: "var(--text-primary)" }}>
                        {cat.title}
                      </h3>
                      <span style={{ fontSize: "10.5px", color: "var(--text-dim)", flexShrink: 0 }}>
                        {entries.length} {entries.length === 1 ? "word" : "words"}
                      </span>
                    </div>
                    {!query.trim() && (
                      <div style={{ padding: "0 16px 8px" }}>
                        <p style={{ margin: "0 0 8px", fontSize: "11.5px", color: "var(--text-muted)", lineHeight: 1.55 }}>{cat.cue}</p>
                        <div style={{ padding: "7px 10px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)", fontSize: "11.5px", lineHeight: 1.55 }}>
                          <span style={{ color: "var(--text-dim)" }}>{cat.before}</span>
                          <span aria-label="becomes" style={{ color: "var(--gold-primary)", margin: "0 6px" }}>→</span>
                          <span style={{ color: "var(--text-primary)" }}>{cat.after}</span>
                        </div>
                      </div>
                    )}
                    <ul style={{ margin: 0, padding: "0 6px" }}>
                      {entries.map((entry) => {
                        const key = `${cat.id}:${entry.word}`;
                        return (
                          <EntryRow
                            key={key}
                            entry={entry}
                            active={activeKey === key}
                            replacing={canReplace ? target!.text : null}
                            preview={canReplace ? fitToSelection(entry, cat, target!.text, target!.before) : entry.word.toLowerCase()}
                            onSelect={() => setActiveKey((k) => (k === key ? null : key))}
                            onChoose={() => {
                              setActiveKey(key);
                              choose(cat, entry);
                            }}
                          />
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
