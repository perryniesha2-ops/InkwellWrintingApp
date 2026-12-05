/** The word selected in the editor, for the Thesaurus and Vocabulary Guide to replace. */

import type { Editor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";

/** Stands in for images and other non-text nodes, one character each. */
const OBJECT = String.fromCharCode(0xfffc);

export interface WordTarget {
  from: number;
  to: number;
  text: string;
}

/**
 * The selected word or short phrase (up to four words, within one paragraph),
 * without the spaces, quotes or punctuation around it that a double-click or
 * drag can pick up.
 */
export function selectionTarget(editor: Editor): WordTarget | null {
  const { from, to, empty, $from, $to } = editor.state.selection;
  if (empty || !$from.sameParent($to) || !$from.parent.isTextblock) return null;
  const raw = editor.state.doc.textBetween(from, to, "\n", OBJECT);
  const lead = /^[^\p{L}\p{N}]*/u.exec(raw)![0].length;
  if (lead === raw.length) return null;
  const trail = /[^\p{L}\p{N}]*$/u.exec(raw)![0].length;
  const text = raw.slice(lead, raw.length - trail);
  if (text.includes(OBJECT) || text.split(/\s+/).length > 4) return null;
  return { from: from + lead, to: to - trail, text };
}

/** The paragraph's text just before the target (up to `chars` characters). */
export function textBefore(editor: Editor, target: WordTarget, chars = 40): string {
  const start = editor.state.doc.resolve(target.from).start();
  return editor.state.doc.textBetween(Math.max(start, target.from - chars), target.from, " ", OBJECT);
}

/**
 * Put `text` in place of the target, keeping formatting that covers the whole
 * word (italics, comments), and leave it selected so another choice can
 * replace it in turn.
 */
export function replaceTarget(editor: Editor, target: WordTarget, text: string) {
  const { from, to } = target;
  const tr = editor.state.tr.insertText(text, from, to);
  tr.setSelection(TextSelection.create(tr.doc, from, from + text.length));
  editor.view.dispatch(tr);
  editor.view.focus();
}
