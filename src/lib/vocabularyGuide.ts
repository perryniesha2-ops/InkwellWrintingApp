/**
 * The Vocabulary Guide: a descriptive-writing reference for revision. Writers
 * find the everyday word they used (look, hold, walk, put, sit) and choose a
 * more specific one. The words themselves are in vocabularyGuideData.ts.
 */

import { inflect, lemmaCandidates } from "@/lib/inflect";
import { matchCase } from "@/lib/thesaurus";
import { GUIDE_CATEGORIES } from "@/lib/vocabularyGuideData";

export interface GuideEntry {
  /** The word or phrase, in its base form: "Glance", "Crack open". */
  word: string;
  /** What it means: "Look briefly". */
  meaning: string;
  /** It in a sentence: "I glance at the clock." */
  example: string;
}

export interface GuideCategory {
  id: string;
  /** "Look / See / Watch" */
  title: string;
  /** Short name for the category buttons: "Look". */
  label: string;
  /** Everyday words that lead to this category in a search or from a selected word. */
  everyday: string[];
  /** Describing words (scuffed, frayed), which are never put into a verb's tense. */
  adjectives?: boolean;
  /** What to notice before choosing a word. */
  cue: string;
  /** A plain sentence and a more specific version of it. */
  before: string;
  after: string;
  entries: GuideEntry[];
}

export { GUIDE_CATEGORIES };

export const GUIDE_WORD_COUNT = GUIDE_CATEGORIES.reduce((n, c) => n + c.entries.length, 0);

export interface GuideTip {
  title: string;
  intro?: string;
  /** Steps or points; a label is shown in bold before its text. */
  items?: { label?: string; text: string }[];
  ordered?: boolean;
  outro?: string;
}

/** How to use the guide, shown under the panel's "How to use" button. */
export const GUIDE_TIPS: GuideTip[] = [
  {
    title: "How to use it",
    ordered: true,
    items: [
      { text: "Draft normally. Do not stop every time you write a simple verb." },
      { text: "During revision, search for a cluster of general actions: I walk, I look, I pick up, I put, I sit. A cluster is a place to inspect, not proof of a flaw." },
      { text: "Choose one action that matters to the moment. Ask a concrete question: how fast, how firmly, which part of the body, what resistance, what sensation?" },
      { text: "Find a word or phrase that matches the actual movement. If none fits better, keep the original." },
      { text: "If the verb is already precise but the passage feels thin, consider a physical property, a consequence or a character-specific observation." },
    ],
  },
  {
    title: "When to add description",
    items: [
      { label: "A new location", text: "choose one distinctive object or sensation." },
      { label: "A meaningful touch", text: "consider pressure or warmth." },
      { label: "An injury", text: "consider which movement hurts and how." },
      { label: "A threat", text: "notice a relevant sound, movement or change." },
      { label: "A quiet routine", text: "choose a detail that reveals personality." },
      { label: "A rapid exchange or transition", text: "leave it simple unless a detail improves clarity or effect." },
    ],
    outro: "Do not replace every occurrence of a common verb. Plain words are necessary; the aim is to have choices when a more specific image would matter.",
  },
  {
    title: "Building a description",
    intro: "Start with: I put on my boots.",
    items: [
      { label: "Movement", text: "I tug on my boots." },
      { label: "Physical property", text: "I work my feet into the stiff leather boots." },
      { label: "Physical experience", text: "Bending to lace my boots makes my chest ache." },
      { label: "Character response", text: "Bending to lace my boots turns out to be a terrible idea. At this rate, it'll be spring before I get out of this house." },
    ],
    outro: "These are alternatives, not required stages. Choose the version that serves the moment.",
  },
  {
    title: "Change the sentence subject",
    items: [
      { label: "I walk through the snow", text: "Snow crunches beneath my boots." },
      { label: "I sit on the couch", text: "The cushions sink beneath my weight." },
      { label: "I open the curtains", text: "Morning light spills across the bed." },
    ],
    outro: "Only use a consequence that actually happens.",
  },
  {
    title: "POV practice: same object, different attention",
    items: [
      { label: "Sanai", text: "The tabletop is so smooth I can't resist running my palm over it. A table like this would cost a fortune." },
      { label: "Cole", text: "I run my palm over the walnut, checking for a rough spot I might have missed." },
    ],
    outro: "Both can appreciate beauty and notice practical details. Their different experiences influence what attracts their attention; they are not rigid rules.",
  },
  {
    title: "Five-minute retrieval practice",
    intro: "Choose three words. Cover their names and recall each from its physical meaning. Write a new first-person present-tense sentence for each without copying the example. Return to the words the following day. Then try one in a real scene if the movement fits. Keep a personal list of words you actually use.",
  },
  {
    title: "A useful test",
    intro: "Does the new detail change what the reader can perceive, understand or experience? If not, the simpler wording may be preferable.",
  },
];

const norm = (s: string) => s.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ").trim();

/**
 * A word or phrase and its possible base forms, the phrase's first word
 * changed: "picked up" -> picked up, pick up; "looks" -> looks, look.
 */
function forms(text: string): string[] {
  const t = norm(text);
  const [first, ...rest] = t.split(" ");
  const tail = rest.length ? ` ${rest.join(" ")}` : "";
  return [t, ...lemmaCandidates(first).map((l) => l.base + tail)];
}

/**
 * The category for a word selected in the manuscript: the one for its everyday
 * word ("walked" -> Walk), or else the one that lists it ("glared" -> Look).
 * A phrase is tried whole first ("put on" is Clothing), then by its first
 * word ("looked at" is Look).
 */
export function categoryFor(text: string): GuideCategory | null {
  const whole = forms(text);
  const firstWords = [...new Set(whole.map((f) => f.split(" ")[0]))];
  const tests = [
    (c: GuideCategory, form: string) => c.everyday.includes(form),
    (c: GuideCategory, form: string) => c.entries.some((e) => norm(e.word) === form),
  ];
  for (const list of [whole, firstWords]) {
    for (const test of tests) {
      for (const form of list) {
        const hit = GUIDE_CATEGORIES.find((c) => test(c, form));
        if (hit) return hit;
      }
    }
  }
  return null;
}

export interface GuideSection {
  category: GuideCategory;
  entries: GuideEntry[];
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The guide's words filtered by a search. An everyday word brings up its
 * whole category, listed first ("walked" shows all of Walk / Run / Move);
 * anything else matches the start of a word in an entry, its meaning or its
 * example ("door" finds Peek, Ease, Nudge, Slam…).
 */
export function searchGuide(query: string, categories: GuideCategory[] = GUIDE_CATEGORIES): GuideSection[] {
  const q = norm(query);
  if (!q) return categories.map((category) => ({ category, entries: category.entries }));
  const variants = forms(q);
  const starts = variants.map((v) => new RegExp(`(^|[^\\p{L}])${escapeRegex(v)}`, "iu"));
  const matches = (e: GuideEntry) => starts.some((re) => re.test(e.word) || re.test(e.meaning) || re.test(e.example));

  const whole: GuideSection[] = [];
  const some: GuideSection[] = [];
  for (const category of categories) {
    if (variants.some((v) => category.everyday.includes(v))) {
      whole.push({ category, entries: category.entries });
    } else {
      const entries = category.entries.filter(matches);
      if (entries.length) some.push({ category, entries });
    }
  }
  return [...whole, ...some];
}

/** Words written in the present ("lay the bag down") that also look like a past form. */
const BASE_TOO = new Set(["lay", "bound", "found", "ground", "wound"]);

/** have/be before a past form makes it a participle: "had stared" -> "had stridden", not "had strode". */
const HAVE_OR_BE =
  /(?:(?:^|[^\p{L}'])(?:has|have|had|having|hasn't|haven't|hadn't|was|were|wasn't|weren't|been|being|be|is|isn't|are|aren't|am|get|gets|got|gotten|getting)|\p{L}(?:'ve|'d|'s|'re|'m))(?:\s+(?:\p{L}+ly|not|never|just|already|also|still|ever|since|all))?$/iu;

/**
 * A guide word put in the place of selected text: in the selected word's form
 * ("looked" -> glanced, "looking" -> glancing, "had looked" -> had stridden)
 * and its capitals. `before` is the text just before the selection.
 */
export function fitToSelection(entry: GuideEntry, category: GuideCategory, selected: string, before = ""): string {
  let word = entry.word.toLowerCase();
  if (!category.adjectives) {
    const first = norm(selected).split(" ")[0];
    let form = BASE_TOO.has(first) ? undefined : lemmaCandidates(first)[0]?.form;
    if (HAVE_OR_BE.test(norm(before))) {
      // "had walked", and "was hurt" / "had put", whose participle is the same as the base.
      if (form === "past" || (!form && inflect(first, "participle") === first)) form = "participle";
    }
    if (form) word = inflect(word, form);
  }
  return matchCase(selected.trim(), word);
}
