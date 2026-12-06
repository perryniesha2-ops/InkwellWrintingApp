"use client";

import { createClient } from "@/lib/supabase/client";
import { useState, useEffect, useRef } from "react";
import { useUser } from "@/hooks/useUser";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Feather,
  ChevronLeft,
  Plus,
  Loader2,
  Save,
  Users,
  BookOpen,
  Globe,
  FileText,
  Trash2,
  ChevronDown,
  ChevronUp,
  X,
  Clock,
  NotebookPen,
  Check,
} from "lucide-react";
import CharacterQuestionnaire, { type SaveStatus } from "@/components/bible/CharacterQuestionnaire";
import { OutlineDocDetail, OutlineDocList, type OutlineNotice } from "@/components/bible/OutlineDocs";
import { useOutlineDocs } from "@/hooks/useOutlineDocs";
import { TimelineImportButton, TimelineImportPreview, type TimelineDraft } from "@/components/bible/TimelineImport";
import TimelineSelectBar from "@/components/bible/TimelineSelectBar";
import { DocumentImportButton, DocumentImportPreview, type DocDraft } from "@/components/bible/DocumentImport";
import EntryDocumentCard, { type EntryDocumentPatch } from "@/components/bible/EntryDocumentCard";
import {
  normalizeAnswers, overallProgress, type QuestionnaireAnswers,
} from "@/lib/characterQuestionnaire";

// ── Types ──────────────────────────────────────────────

interface Character {
  id: string;
  name: string;
  nickname?: string | null;
  role?: string | null;
  age?: string | null;
  gender?: string | null;
  occupation?: string | null;
  heightBuild?: string | null;
  hair?: string | null;
  eyes?: string | null;
  skinTone?: string | null;
  distinguishingFeatures?: string | null;
  style?: string | null;
  firstImpression?: string | null;
  traits?: string[] | null;
  loveLanguage?: string | null;
  greatestStrength?: string | null;
  fatalFlaw?: string | null;
  fears?: string | null;
  secrets?: string | null;
  underPressure?: string | null;
  speechPatterns?: string | null;
  backstory?: string | null;
  familySituation?: string | null;
  definingMoment?: string | null;
  education?: string | null;
  greatestRegret?: string | null;
  externalGoal?: string | null;
  internalNeed?: string | null;
  relationshipToMc?: string | null;
  characterArc?: string | null;
  characterSecrets?: string | null;
  attachmentStyle?: string | null;
  howTheyLove?: string | null;
  relationshipSabotage?: string | null;
  partnerTraits?: string | null;
  emotionalWound?: string | null;
  notes?: string | null;
  color?: string | null;
  questionnaire?: QuestionnaireAnswers | null;
  documentHtml?: string | null;
  documentName?: string | null;
}

interface OutlineSection {
  id: string;
  title: string;
  type?: string | null;
  orderIndex?: number | null;
  content?: string | null;
  povCharacter?: string | null;
  timeline?: string | null;
  location?: string | null;
  openingHook?: string | null;
  closingBeat?: string | null;
  keyEvents?: string | null;
  purpose?: string | null;
  conflict?: string | null;
  stakes?: string | null;
  secretsRevealed?: string | null;
  emotionalStart?: string | null;
  emotionalEnd?: string | null;
  readerFeels?: string | null;
  pacing?: string | null;
  themes?: string | null;
  foreshadowing?: string | null;
  callbacks?: string | null;
  craftNotes?: string | null;
}

interface WorldEntry {
  id: string;
  title: string;
  category?: string | null;
  oneLine?: string | null;
  content?: string | null;
  history?: string | null;
  rules?: string | null;
  exceptions?: string | null;
  whoKnows?: string | null;
  looksLike?: string | null;
  soundsLike?: string | null;
  feelsLike?: string | null;
  atmosphere?: string | null;
  plotRelevance?: string | null;
  connectedCharacters?: string | null;
  firstIntroduced?: string | null;
  significance?: string | null;
  images?: string[] | null;
  /** A document uploaded from Word, as HTML (sanitized whenever it's shown). */
  documentHtml?: string | null;
  documentName?: string | null;
}

interface BibleNote {
  id: string;
  title: string;
  content?: string | null;
}

interface StoryBible {
  id: string;
  documentId: string;
}
interface TimelineEvent {
  id: string;
  orderIndex: number;
  timeLabel: string;
  title: string;
  description?: string | null;
  characters?: string[] | null;
  location?: string | null;
  chapterRef?: string | null;
  type?: string | null;
}

// ── Field components ───────────────────────────────────

/**
 * The API returns database rows (snake_case); this page works in camelCase
 * and the PATCH routes convert back. Without this, multi-word fields such as
 * skin_tone or external_goal never show up after a reload.
 */
function camelize<T>(row: unknown): T {
  if (!row || typeof row !== "object") return row as T;
  return Object.fromEntries(
    Object.entries(row as Record<string, unknown>).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()),
      value,
    ]),
  ) as T;
}

function Field({
  label, value, onChange, multiline = false, placeholder, hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  hint?: string;
}) {
  // Ensure value is never undefined
  const safeValue = value ?? "";

  const base: React.CSSProperties = {
    width: "100%",
    background: "var(--bg-elevated)",
    border: "1px solid var(--border-color)",
    color: "var(--text-primary)",
    padding: "8px 10px",
    fontSize: "13px",
    fontFamily: "var(--font-inter)",
    outline: "none",
    transition: "border-color 0.15s",
    borderRadius: "0",
    boxSizing: "border-box",
  };

  return (
    <div>
      <label style={{ display: "block", fontSize: "10px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-dim)", marginBottom: "4px" }}>
        {label}
      </label>
      {multiline ? (
        <textarea
          value={safeValue}  // ← use safeValue
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          style={{ ...base, resize: "vertical", lineHeight: 1.6 }}
          onFocus={(e) => { e.target.style.borderColor = "var(--gold-primary)"; }}
          onBlur={(e) => { e.target.style.borderColor = "var(--border-color)"; }}
        />
      ) : (
        <input
          type="text"
          value={safeValue}  // ← use safeValue
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={base}
          onFocus={(e) => { e.target.style.borderColor = "var(--gold-primary)"; }}
          onBlur={(e) => { e.target.style.borderColor = "var(--border-color)"; }}
        />
      )}
      {hint && (
        <p style={{ fontSize: "11px", fontFamily: "var(--font-inter)", color: "var(--text-dim)", marginTop: "4px", fontStyle: "italic" }}>
          {hint}
        </p>
      )}
    </div>
  );
}

function Section({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ marginBottom: "1px" }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 16px",
          background: "var(--bg-elevated)",
          border: "none",
          borderBottom: "1px solid var(--border-color)",
          cursor: "pointer",
          transition: "background 0.15s",
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background =
            "var(--bg-overlay)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background =
            "var(--bg-elevated)";
        }}
      >
        <span
          style={{
            fontSize: "11px",
            fontFamily: "var(--font-inter)",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--text-muted)",
          }}
        >
          {title}
        </span>
        {open ? (
          <ChevronUp
            style={{ width: "13px", height: "13px", color: "var(--text-dim)" }}
          />
        ) : (
          <ChevronDown
            style={{ width: "13px", height: "13px", color: "var(--text-dim)" }}
          />
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ overflow: "hidden" }}
          >
            <div
              style={{
                padding: "16px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                background: "var(--bg-surface)",
              }}
            >
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Save / Delete buttons ──────────────────────────────

function ActionBar({
  onSave,
  onDelete,
  saving,
}: {
  onSave: () => void;
  onDelete: () => void;
  saving: boolean;
}) {
  return (
    <div style={{ display: "flex", gap: "8px" }}>
      <button
        onClick={onSave}
        disabled={saving}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "7px 14px",
          background: "var(--gold-primary)",
          color: "var(--bg-primary)",
          border: "none",
          cursor: "pointer",
          fontSize: "12px",
          fontFamily: "var(--font-inter)",
          fontWeight: 600,
          opacity: saving ? 0.6 : 1,
        }}
      >
        {saving ? (
          <Loader2
            style={{ width: "13px", height: "13px" }}
            className="animate-spin"
          />
        ) : (
          <Save style={{ width: "13px", height: "13px" }} />
        )}
        Save
      </button>
      <button
        onClick={onDelete}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "7px 12px",
          background: "transparent",
          border: "1px solid rgba(239,68,68,0.3)",
          color: "#f87171",
          cursor: "pointer",
          fontSize: "12px",
        }}
      >
        <Trash2 style={{ width: "13px", height: "13px" }} />
      </button>
    </div>
  );
}

// ── Main component ─────────────────────────────────────

interface StoryBiblePageProps {
  id: string;
}

export function StoryBiblePage({ id }: StoryBiblePageProps) {
  const { user } = useUser();
  const router = useRouter();

  const [bible, setBible] = useState<StoryBible | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "characters" | "outline" | "world" | "notes" | "timeline"
  >("characters");

  const [characters, setCharacters] = useState<Character[]>([]);
  const [activeCharacter, setActiveCharacter] = useState<Character | null>(
    null,
  );

  const [outlineSections, setOutlineSections] = useState<OutlineSection[]>([]);
  // Outlines uploaded from Word, listed above the chapter cards.
  const outlineDocs = useOutlineDocs(id);
  const [activeOutlineId, setActiveOutlineId] = useState<string | null>(null);
  const [outlineNotice, setOutlineNotice] = useState<OutlineNotice>(null);
  const [activeSection, setActiveSection] = useState<OutlineSection | null>(
    null,
  );

  const [worldEntries, setWorldEntries] = useState<WorldEntry[]>([]);
  const [activeWorld, setActiveWorld] = useState<WorldEntry | null>(null);

  const [notes, setNotes] = useState<BibleNote[]>([]);
  const [activeNote, setActiveNote] = useState<BibleNote | null>(null);
  const [docTitle, setDocTitle] = useState("Your Story");

  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
const [activeEvent, setActiveEvent] = useState<TimelineEvent | null>(null);
  // Events read from an imported document, waiting for review.
  const [timelineDraft, setTimelineDraft] = useState<TimelineDraft | null>(null);
  // Entries read from an uploaded Word document, waiting for review.
  const [worldDraft, setWorldDraft] = useState<DocDraft | null>(null);
  const [characterDraft, setCharacterDraft] = useState<DocDraft | null>(null);
  // Selecting events to delete several at once.
  const [timelineSelecting, setTimelineSelecting] = useState(false);
  const [selectedEventIds, setSelectedEventIds] = useState<Set<string>>(() => new Set());
  const lastSelectedEvent = useRef<number | null>(null);
  // Start at the top of whatever the detail panel shows next: another
  // character or entry, or an upload's review (and what it added).
  const detailPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    detailPanel.current?.scrollTo({ top: 0 });
  }, [activeTab, activeCharacter?.id, activeWorld?.id, characterDraft, worldDraft]);
  // A chapter card, when one is open, takes the detail area.
  const activeOutline = activeSection ? null : outlineDocs.outlines.find((o) => o.id === activeOutlineId) ?? null;


  // Load everything
  useEffect(() => {
    if (!user) return;
    fetch(`/api/bible/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error("Failed");
        return r.json();
      })
      .then(
        (data: {
          bible: StoryBible;
          characters: Character[];
          outline: OutlineSection[];
          world: WorldEntry[];
          notes: BibleNote[];
          docTitle: string;
          timeline?: TimelineEvent[];
        }) => {
          setBible(data.bible);
          setCharacters((data.characters ?? []).map((c) => camelize<Character>(c)));
          setOutlineSections((data.outline ?? []).map((o) => camelize<OutlineSection>(o)));
          setWorldEntries((data.world ?? []).map((w) => camelize<WorldEntry>(w)));
          setNotes((data.notes ?? []).map((n) => camelize<BibleNote>(n)));
          setDocTitle(data.docTitle ?? "Your Story");
          setTimelineEvents((data.timeline ?? []).map((e) => camelize<TimelineEvent>(e)));

          setLoading(false);
        },
      )
      .catch(() => router.push("/dashboard"));
  }, [id, user, router]);

  // ── Characters ──────────────────────────────────────

  const addCharacter = async () => {
    if (!bible) return;
    const res = await fetch(`/api/bible/${bible.id}/characters`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Character" }),
    });
    const char = camelize<Character>(await res.json());
    setCharacters((prev) => [...prev, char]);
    setActiveCharacter(char);
    setCharacterDraft(null);
  };

  const saveCharacter = async (char: Character) => {
    setSaving(true);
    try {
      // The document is saved on its own (see updateCharacterDocument).
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { documentHtml, documentName, ...fields } = char;
      const res = await fetch(`/api/bible/${bible?.id}/characters/${char.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const updated = camelize<Character>(await res.json());
      setCharacters((prev) =>
        prev.map((c) => (c.id === char.id ? updated : c)),
      );
      setActiveCharacter(updated);
    } finally {
      setSaving(false);
    }
  };

  const deleteCharacter = async (charId: string) => {
    if (!confirm("Delete this character?")) return;
    await fetch(`/api/bible/${bible?.id}/characters/${charId}`, {
      method: "DELETE",
    });
    setCharacters((prev) => prev.filter((c) => c.id !== charId));
    setActiveCharacter(null);
  };

  // Attach, replace or remove a character's or world entry's document. Only
  // the document fields (and a filled-in summary: a character's role, an
  // entry's one-line summary) change, so unsaved edits to its other fields
  // are kept. Returns the saved fields; throws an Error with a message to show.
  const saveEntryDocument = async (path: string, patch: EntryDocumentPatch, summaryField: "role" | "oneLine") => {
    const { summary, ...doc } = patch;
    const fields = { ...doc, ...(summary ? { [summaryField]: summary } : {}) };
    const res = await fetch(`/api/bible/${bible?.id}/${path}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok || data.error) throw new Error(data.error ?? "The document couldn't be saved. Please try again.");
    return fields;
  };

  const updateCharacterDocument = async (charId: string, patch: EntryDocumentPatch) => {
    const fields = await saveEntryDocument(`characters/${charId}`, patch, "role");
    const merge = (c: Character) => (c.id === charId ? { ...c, ...fields } : c);
    setCharacters((prev) => prev.map(merge));
    setActiveCharacter((prev) => (prev ? merge(prev) : prev));
  };

  // ── Character questionnaire (autosaves on its own) ──

  const [questionnaireOpen, setQuestionnaireOpen] = useState(false);
  const [questionnaireStatus, setQuestionnaireStatus] = useState<SaveStatus>("saved");
  const questionnairePending = useRef<{
    charId: string; answers: QuestionnaireAnswers; timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const flushQuestionnaire = async () => {
    const pending = questionnairePending.current;
    if (!pending || !bible) return;
    clearTimeout(pending.timer);
    questionnairePending.current = null;
    try {
      const res = await fetch(`/api/bible/${bible.id}/characters/${pending.charId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionnaire: pending.answers }),
      });
      if (!res.ok) throw new Error();
      if (!questionnairePending.current) setQuestionnaireStatus("saved");
    } catch {
      setQuestionnaireStatus("error");
    }
  };
  const flushQuestionnaireRef = useRef(flushQuestionnaire);
  useEffect(() => { flushQuestionnaireRef.current = flushQuestionnaire; });
  // Save anything still pending when leaving the page.
  useEffect(() => () => { void flushQuestionnaireRef.current(); }, []);

  const updateQuestionnaire = (charId: string, answers: QuestionnaireAnswers) => {
    setCharacters((prev) => prev.map((c) => (c.id === charId ? { ...c, questionnaire: answers } : c)));
    setActiveCharacter((prev) => (prev?.id === charId ? { ...prev, questionnaire: answers } : prev));
    setQuestionnaireStatus("saving");
    const pending = questionnairePending.current;
    if (pending && pending.charId !== charId) void flushQuestionnaire();
    if (pending) clearTimeout(pending.timer);
    questionnairePending.current = {
      charId,
      answers,
      timer: setTimeout(() => void flushQuestionnaireRef.current(), 800),
    };
  };

  const closeQuestionnaire = () => {
    void flushQuestionnaire();
    setQuestionnaireOpen(false);
  };

  // ── Outline ─────────────────────────────────────────

  const addSection = async () => {
    if (!bible) return;
    const res = await fetch(`/api/bible/${bible.id}/outline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "New Chapter",
        type: "chapter",
        orderIndex: outlineSections.length,
      }),
    });
    const section = camelize<OutlineSection>(await res.json());
    setOutlineSections((prev) => [...prev, section]);
    setActiveSection(section);
    setActiveOutlineId(null);
  };

 const saveSection = async (section: OutlineSection) => {
    console.log("bible?.id:", bible?.id);
  console.log("section.id:", section.id);
  console.log("URL:", `/api/bible/${bible?.id}/outline/${section.id}`);
  setSaving(true);
  try {
    const res = await fetch(`/api/bible/${bible?.id}/outline/${section.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(section),
    });
    const updated = camelize<OutlineSection>(await res.json());
    setOutlineSections((prev) => prev.map((s) => s.id === section.id ? updated : s));
    setActiveSection(updated);
  } finally { setSaving(false); }
};

  const deleteSection = async (sectionId: string) => {
    if (!confirm("Delete this chapter?")) return;
    await fetch(`/api/bible/${bible?.id}/outline/${sectionId}`, {
      method: "DELETE",
    });
    setOutlineSections((prev) => prev.filter((s) => s.id !== sectionId));
    setActiveSection(null);
  };

  // ── World ────────────────────────────────────────────

  const addWorldEntry = async () => {
    if (!bible) return;
    const res = await fetch(`/api/bible/${bible.id}/world`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New Entry", category: "location" }),
    });
    const entry = camelize<WorldEntry>(await res.json());
    setWorldEntries((prev) => [...prev, entry]);
    setActiveWorld(entry);
    setWorldDraft(null);
  };

  const saveWorldEntry = async (entry: WorldEntry) => {
    setSaving(true);
    try {
      // The document is saved on its own (see updateWorldDocument).
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { documentHtml, documentName, ...fields } = entry;
      const res = await fetch(`/api/bible/${bible?.id}/world/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const updated = camelize<WorldEntry>(await res.json());
      setWorldEntries((prev) =>
        prev.map((w) => (w.id === entry.id ? updated : w)),
      );
      setActiveWorld(updated);
    } finally {
      setSaving(false);
    }
  };

  const updateWorldDocument = async (entryId: string, patch: EntryDocumentPatch) => {
    const fields = await saveEntryDocument(`world/${entryId}`, patch, "oneLine");
    const merge = (w: WorldEntry) => (w.id === entryId ? { ...w, ...fields } : w);
    setWorldEntries((prev) => prev.map(merge));
    setActiveWorld((prev) => (prev ? merge(prev) : prev));
  };

  const deleteWorldEntry = async (entryId: string) => {
    if (!confirm("Delete this entry?")) return;
    await fetch(`/api/bible/${bible?.id}/world/${entryId}`, {
      method: "DELETE",
    });
    setWorldEntries((prev) => prev.filter((w) => w.id !== entryId));
    setActiveWorld(null);
  };

  const handleImageUploadComplete = async (
  files: FileList,
  entry: WorldEntry
) => {
  const supabase = createClient();
  const newUrls: string[] = [];

  for (const file of Array.from(files)) {
    if (!file.type.startsWith("image/")) continue;
    if (file.size > 5 * 1024 * 1024) {
      alert(`${file.name} is too large. Max 5MB.`);
      continue;
    }

    const ext = file.name.split(".").pop();
    const path = `${user?.id}/${entry.id}/${crypto.randomUUID()}.${ext}`;

    const { data, error } = await supabase.storage
      .from("world-images")
      .upload(path, file, { cacheControl: "3600", upsert: false });

    if (error) {
      console.error("Upload error:", error);
      continue;
    }

    const { data: { publicUrl } } = supabase.storage
      .from("world-images")
      .getPublicUrl(data.path);

    newUrls.push(publicUrl);
  }

  if (newUrls.length > 0) {
    const newImages = [...(entry.images ?? []), ...newUrls];
    const updated = { ...entry, images: newImages };
    setActiveWorld(updated);
    setWorldEntries((prev) => prev.map((w) => w.id === entry.id ? updated : w));
    await fetch(`/api/bible/${bible?.id}/world/${entry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: newImages }),
    });
  }
};

  const handleDeleteImage = async (entry: WorldEntry, url: string) => {
    const newImages = (entry.images ?? []).filter((img) => img !== url);
    const updated = { ...entry, images: newImages };
    setActiveWorld(updated);
    setWorldEntries((prev) =>
      prev.map((w) => (w.id === entry.id ? updated : w)),
    );
    await fetch(`/api/bible/${bible?.id}/world/${entry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: newImages }),
    });
  };

  // ── Notes ────────────────────────────────────────────

  const addNote = async () => {
    if (!bible) return;
    const res = await fetch(`/api/bible/${bible.id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New Note" }),
    });
    const note = camelize<BibleNote>(await res.json());
    setNotes((prev) => [...prev, note]);
    setActiveNote(note);
  };

  const saveNote = async (note: BibleNote) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/bible/${bible?.id}/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(note),
      });
      const updated = camelize<BibleNote>(await res.json());
      setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
      setActiveNote(updated);
    } finally {
      setSaving(false);
    }
  };

  const deleteNote = async (noteId: string) => {
    if (!confirm("Delete this note?")) return;
    await fetch(`/api/bible/${bible?.id}/notes/${noteId}`, {
      method: "DELETE",
    });
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    setActiveNote(null);
  };

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--bg-primary)",
        }}
      >
        <Loader2
          style={{
            width: "20px",
            height: "20px",
            color: "var(--gold-primary)",
          }}
          className="animate-spin"
        />
      </div>
    );
  }
  const addTimelineEvent = async () => {
  if (!bible) return;
  const res = await fetch(`/api/bible/${bible.id}/timeline`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      orderIndex: timelineEvents.length,
      timeLabel: "Day 1",
      title: "New Event",
    }),
  });
  const event = camelize<TimelineEvent>(await res.json());
  setTimelineEvents((prev) => [...prev, event]);
  setActiveEvent(event);
  setTimelineDraft(null);
};

  // Names an imported timeline's events are linked to.
  const storyBibleNames = {
    characters: characters.map((c) => ({ name: c.name, nickname: c.nickname })),
    locations: worldEntries.filter((w) => /location|place|setting/i.test(w.category ?? "")).map((w) => w.title),
  };

const saveTimelineEvent = async (event: TimelineEvent) => {
  setSaving(true);
  try {
    const res = await fetch(`/api/bible/${bible?.id}/timeline/${event.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
    const updated = camelize<TimelineEvent>(await res.json());
    setTimelineEvents((prev) => prev.map((e) => e.id === event.id ? updated : e));
    setActiveEvent(updated);
  } finally { setSaving(false); }
};

const deleteTimelineEvent = async (eventId: string) => {
  if (!confirm("Delete this event?")) return;
  await fetch(`/api/bible/${bible?.id}/timeline/${eventId}`, { method: "DELETE" });
  setTimelineEvents((prev) => prev.filter((e) => e.id !== eventId));
  setActiveEvent(null);
};

  // Click an event while selecting: toggle it, or with shift, everything
  // between it and the last one clicked.
  const toggleEventSelection = (index: number, range: boolean) => {
    const next = new Set(selectedEventIds);
    const id = timelineEvents[index].id;
    const from = lastSelectedEvent.current;
    if (range && from !== null && from < timelineEvents.length) {
      const select = !selectedEventIds.has(id);
      for (let k = Math.min(from, index); k <= Math.max(from, index); k++) {
        if (select) next.add(timelineEvents[k].id);
        else next.delete(timelineEvents[k].id);
      }
    } else if (next.has(id)) next.delete(id);
    else next.add(id);
    lastSelectedEvent.current = index;
    setSelectedEventIds(next);
  };

  const stopSelectingEvents = () => {
    setTimelineSelecting(false);
    setSelectedEventIds(new Set());
    lastSelectedEvent.current = null;
  };

  /** Delete the selected events in one request. Throws an Error with a message to show. */
  const deleteSelectedEvents = async () => {
    if (!bible) return;
    const ids = timelineEvents.filter((e) => selectedEventIds.has(e.id)).map((e) => e.id);
    const res = await fetch(`/api/bible/${bible.id}/timeline`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => {
      throw new Error("Couldn't reach the server. Check your connection and try again.");
    });
    const data = (await res.json().catch(() => ({}))) as { deleted?: string[]; error?: string };
    if (!res.ok || !data.deleted) throw new Error(data.error ?? "Those events couldn't be deleted. Please try again.");
    const gone = new Set(data.deleted);
    // The server renumbers what's left; do the same here.
    setTimelineEvents((prev) => prev.filter((e) => !gone.has(e.id)).map((e, i) => ({ ...e, orderIndex: i })));
    if (activeEvent && gone.has(activeEvent.id)) setActiveEvent(null);
    if (gone.size < ids.length) {
      setSelectedEventIds(new Set(ids.filter((id) => !gone.has(id))));
      throw new Error(`${ids.length - gone.size} of the events couldn't be deleted. You may not have permission to change them.`);
    }
    stopSelectingEvents();
  };

  // Swap the open event with its neighbour. Every event whose position
  // changed is saved (both of the swapped pair, not just the one moved),
  // so the order holds after a reload.
  const moveTimelineEvent = (direction: -1 | 1) => {
    if (!activeEvent) return;
    const from = timelineEvents.findIndex((e) => e.id === activeEvent.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= timelineEvents.length) return;
    const reordered = [...timelineEvents];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    const renumbered = reordered.map((e, i) => ({ ...e, orderIndex: i }));
    const before = new Map(timelineEvents.map((e) => [e.id, e.orderIndex]));
    setTimelineEvents(renumbered);
    for (const e of renumbered) {
      if (before.get(e.id) === e.orderIndex) continue;
      if (e.id === activeEvent.id) {
        // Also saves edits to the open event, as moving always has.
        void saveTimelineEvent({ ...activeEvent, orderIndex: e.orderIndex });
      } else {
        void fetch(`/api/bible/${bible?.id}/timeline/${e.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderIndex: e.orderIndex }),
        });
      }
    }
  };


  const TABS = [
    {
      id: "characters",
      label: "Characters",
      icon: Users,
      count: characters.length,
    },
    {
      id: "outline",
      label: "Outline",
      icon: BookOpen,
      count: outlineSections.length + outlineDocs.outlines.length,
    },
    { id: "world", label: "World", icon: Globe, count: worldEntries.length },
    { id: "timeline",   label: "Timeline",   icon: Clock,     count: timelineEvents.length },
    { id: "notes", label: "Notes", icon: FileText, count: notes.length },
  ] as const;

  const detailPadding = {
    maxWidth: "720px",
    margin: "0 auto",
    padding: "2rem",
  };

  const detailHeader = (
    title: string,
    onSave: () => void,
    onDelete: () => void,
  ) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: "1.5rem",
      }}
    >
      <h2
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontWeight: 800,
          fontSize: "1.5rem",
          letterSpacing: "-0.03em",
          color: "var(--text-primary)",
          margin: 0,
        }}
      >
        {title}
      </h2>
      <ActionBar onSave={onSave} onDelete={onDelete} saving={saving} />
    </div>
  );

  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-primary)",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "0 16px",
          height: "48px",
          borderBottom: "1px solid var(--border-color)",
          background: "var(--topbar-bg)",
          backdropFilter: "blur(20px)",
          flexShrink: 0,
        }}
      >
        <Link
          href={`/editor/${id}`}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "28px",
            height: "28px",
            color: "var(--text-muted)",
            textDecoration: "none",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color =
              "var(--text-primary)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = "var(--text-muted)";
          }}
        >
          <ChevronLeft style={{ width: "16px", height: "16px" }} />
        </Link>
        <Feather
          style={{
            width: "14px",
            height: "14px",
            color: "var(--gold-primary)",
            flexShrink: 0,
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontWeight: 700,
              fontSize: "15px",
              letterSpacing: "-0.02em",
              color: "var(--text-primary)",
            }}
          >
            Story Bible
          </span>
          <span
            style={{
              fontSize: "12px",
              fontFamily: "var(--font-inter)",
              color: "var(--text-muted)",
              marginLeft: "8px",
            }}
          >
            {docTitle}
          </span>
        </div>
        {saving && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "11px",
              fontFamily: "var(--font-inter)",
              color: "var(--text-dim)",
            }}
          >
            <Loader2
              style={{ width: "12px", height: "12px" }}
              className="animate-spin"
            />
            Saving
          </div>
        )}
      </div>

      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        {/* Sidebar */}
        <div
          style={{
            width: "260px",
            flexShrink: 0,
            borderRight: "1px solid var(--border-color)",
            background: "var(--bg-surface)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Tabs */}
          <div
            style={{
              borderBottom: "1px solid var(--border-color)",
              flexShrink: 0,
            }}
          >
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "10px 16px",
                  background:
                    activeTab === tab.id ? "var(--gold-subtle)" : "transparent",
                  border: "none",
                  borderLeft:
                    activeTab === tab.id
                      ? "2px solid var(--gold-primary)"
                      : "2px solid transparent",
                  cursor: "pointer",
                  transition: "all 0.15s",
                  textAlign: "left",
                }}
                onMouseEnter={(e) => {
                  if (activeTab !== tab.id)
                    (e.currentTarget as HTMLElement).style.background =
                      "var(--bg-elevated)";
                }}
                onMouseLeave={(e) => {
                  if (activeTab !== tab.id)
                    (e.currentTarget as HTMLElement).style.background =
                      "transparent";
                }}
              >
                <tab.icon
                  style={{
                    width: "14px",
                    height: "14px",
                    color:
                      activeTab === tab.id
                        ? "var(--gold-primary)"
                        : "var(--text-muted)",
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: "12px",
                    fontFamily: "var(--font-inter)",
                    fontWeight: 500,
                    color:
                      activeTab === tab.id
                        ? "var(--gold-primary)"
                        : "var(--text-muted)",
                    flex: 1,
                  }}
                >
                  {tab.label}
                </span>
                {tab.count > 0 && (
                  <span
                    style={{
                      fontSize: "10px",
                      fontFamily: "var(--font-inter)",
                      color: "var(--text-dim)",
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* List */}
          <div style={{ flex: 1, overflowY: "auto" }}>
            {/* Add button */}
            {(() => {
              const addFns: Record<string, () => void> = {
                characters: () => void addCharacter(),
                outline: () => void addSection(),
                world: () => void addWorldEntry(),
                timeline:   () => void addTimelineEvent(),
                notes: () => void addNote(),
              };
              const addLabels: Record<string, string> = {
                characters: "Add Character",
                outline: "Add Chapter",
                world: "Add Entry",
                timeline:   "Add Event",
                notes: "Add Note",
              };
              return (
                <div style={{ padding: "8px" }}>
                  <button
                    onClick={addFns[activeTab]}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 10px",
                      background: "transparent",
                      border: "1px dashed var(--border-color)",
                      cursor: "pointer",
                      color: "var(--text-muted)",
                      fontSize: "12px",
                      fontFamily: "var(--font-inter)",
                      transition: "all 0.15s",
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.borderColor =
                        "var(--gold-border)";
                      (e.currentTarget as HTMLElement).style.color =
                        "var(--gold-primary)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.borderColor =
                        "var(--border-color)";
                      (e.currentTarget as HTMLElement).style.color =
                        "var(--text-muted)";
                    }}
                  >
                    <Plus style={{ width: "13px", height: "13px" }} />
                    {addLabels[activeTab]}
                  </button>
                </div>
              );
            })()}

            {/* Characters list */}
            {activeTab === "characters" &&
              characters.map((char) => (
                <button
                  key={char.id}
                  onClick={() => { setActiveCharacter(char); setCharacterDraft(null); }}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 16px",
                    background:
                      activeCharacter?.id === char.id
                        ? "var(--gold-subtle)"
                        : "transparent",
                    border: "none",
                    borderLeft:
                      activeCharacter?.id === char.id
                        ? "2px solid var(--gold-primary)"
                        : "2px solid transparent",
                    cursor: "pointer",
                    transition: "all 0.15s",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => {
                    if (activeCharacter?.id !== char.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--bg-elevated)";
                  }}
                  onMouseLeave={(e) => {
                    if (activeCharacter?.id !== char.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "transparent";
                  }}
                >
                  <div
                    style={{
                      width: "28px",
                      height: "28px",
                      borderRadius: "50%",
                      background: char.color ?? "var(--bg-elevated)",
                      border: "1px solid var(--border-color)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        fontSize: "11px",
                        fontFamily: "var(--font-dm-sans)",
                        fontWeight: 700,
                        color: "var(--text-primary)",
                      }}
                    >
                      {char.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p
                      style={{
                        fontSize: "12px",
                        fontFamily: "var(--font-inter)",
                        fontWeight: 500,
                        color: "var(--text-primary)",
                        margin: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {char.name}
                    </p>
                    {char.role && (
                      <p
                        style={{
                          fontSize: "10px",
                          fontFamily: "var(--font-inter)",
                          color: "var(--text-dim)",
                          margin: 0,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {char.role}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            {/* Character document upload */}
            {activeTab === "characters" && (
              <DocumentImportButton kind="character" onParsed={(draft) => { setActiveCharacter(null); setCharacterDraft(draft); }} />
            )}

            {/* Uploaded outlines */}
            {activeTab === "outline" && (
              <OutlineDocList
                api={outlineDocs}
                chapterCount={outlineSections.length}
                activeId={activeOutline?.id ?? null}
                onOpen={(outlineId) => { setActiveSection(null); setActiveOutlineId(outlineId); }}
                onUploaded={(outline, warnings) => {
                  setOutlineNotice(warnings.length ? { id: outline.id, warnings } : null);
                  setActiveSection(null);
                  setActiveOutlineId(outline.id);
                }}
              />
            )}

            {/* Outline list */}
            {activeTab === "outline" &&
              outlineSections.map((section, i) => (
                <button
                  key={section.id}
                  onClick={() => { setActiveSection(section); setActiveOutlineId(null); }}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 16px",
                    background:
                      activeSection?.id === section.id
                        ? "var(--gold-subtle)"
                        : "transparent",
                    border: "none",
                    borderLeft:
                      activeSection?.id === section.id
                        ? "2px solid var(--gold-primary)"
                        : "2px solid transparent",
                    cursor: "pointer",
                    transition: "all 0.15s",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => {
                    if (activeSection?.id !== section.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--bg-elevated)";
                  }}
                  onMouseLeave={(e) => {
                    if (activeSection?.id !== section.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "transparent";
                  }}
                >
                  <span
                    style={{
                      fontSize: "10px",
                      fontFamily: "var(--font-inter)",
                      fontWeight: 600,
                      color: "var(--text-dim)",
                      flexShrink: 0,
                      width: "20px",
                    }}
                  >
                    {i + 1}
                  </span>
                  <span
                    style={{
                      fontSize: "12px",
                      fontFamily: "var(--font-inter)",
                      fontWeight: 500,
                      color: "var(--text-primary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {section.title}
                  </span>
                </button>
              ))}

            {/* World list */}
            {activeTab === "world" &&
              worldEntries.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => {
                    setActiveWorld(entry);
                    setWorldDraft(null);
                  }}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 16px",
                    background:
                      activeWorld?.id === entry.id
                        ? "var(--gold-subtle)"
                        : "transparent",
                    border: "none",
                    borderLeft:
                      activeWorld?.id === entry.id
                        ? "2px solid var(--gold-primary)"
                        : "2px solid transparent",
                    cursor: "pointer",
                    transition: "all 0.15s",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => {
                    if (activeWorld?.id !== entry.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--bg-elevated)";
                  }}
                  onMouseLeave={(e) => {
                    if (activeWorld?.id !== entry.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "transparent";
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p
                      style={{
                        fontSize: "12px",
                        fontFamily: "var(--font-inter)",
                        fontWeight: 500,
                        color: "var(--text-primary)",
                        margin: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {entry.title}
                    </p>
                    {entry.category && (
                      <p
                        style={{
                          fontSize: "10px",
                          fontFamily: "var(--font-inter)",
                          color: "var(--text-dim)",
                          margin: 0,
                        }}
                      >
                        {entry.category}
                      </p>
                    )}
                  </div>
                </button>
              ))}

            {/* Notes list */}
            {activeTab === "notes" &&
              notes.map((note) => (
                <button
                  key={note.id}
                  onClick={() => setActiveNote(note)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 16px",
                    background:
                      activeNote?.id === note.id
                        ? "var(--gold-subtle)"
                        : "transparent",
                    border: "none",
                    borderLeft:
                      activeNote?.id === note.id
                        ? "2px solid var(--gold-primary)"
                        : "2px solid transparent",
                    cursor: "pointer",
                    transition: "all 0.15s",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => {
                    if (activeNote?.id !== note.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--bg-elevated)";
                  }}
                  onMouseLeave={(e) => {
                    if (activeNote?.id !== note.id)
                      (e.currentTarget as HTMLElement).style.background =
                        "transparent";
                  }}
                >
                  <span
                    style={{
                      fontSize: "12px",
                      fontFamily: "var(--font-inter)",
                      fontWeight: 500,
                      color: "var(--text-primary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {note.title}
                  </span>
                </button>
              ))}
            {/* World document upload */}
            {activeTab === "world" && (
              <DocumentImportButton kind="world" onParsed={(draft) => { setActiveWorld(null); setWorldDraft(draft); }} />
            )}
            {/* Timeline import */}
            {activeTab === "timeline" && (
              <TimelineImportButton
                names={storyBibleNames}
                onParsed={(draft) => { setActiveEvent(null); stopSelectingEvents(); setTimelineDraft(draft); }}
              />
            )}

          {/* Select several to delete */}
          {activeTab === "timeline" && timelineEvents.length > 0 && (
            <TimelineSelectBar
              total={timelineEvents.length}
              selecting={timelineSelecting}
              selectedCount={timelineEvents.filter((e) => selectedEventIds.has(e.id)).length}
              onStart={() => setTimelineSelecting(true)}
              onDone={stopSelectingEvents}
              onSelectAll={(all) => setSelectedEventIds(all ? new Set(timelineEvents.map((e) => e.id)) : new Set())}
              onDelete={deleteSelectedEvents}
            />
          )}

          {/* Timeline list */}
{activeTab === "timeline" && timelineEvents.map((event, i) => (
  <button
    key={event.id}
    onClick={(e) => {
      if (timelineSelecting) {
        toggleEventSelection(i, e.shiftKey);
        return;
      }
      setActiveEvent(event);
      setTimelineDraft(null);
    }}
    aria-pressed={timelineSelecting ? selectedEventIds.has(event.id) : undefined}
    style={{
      width: "100%", display: "flex", alignItems: "flex-start", gap: "10px",
      padding: "10px 16px",
      userSelect: timelineSelecting ? "none" : undefined,
      background: activeEvent?.id === event.id || (timelineSelecting && selectedEventIds.has(event.id)) ? "var(--gold-subtle)" : "transparent",
      border: "none",
      borderLeft: activeEvent?.id === event.id ? "2px solid var(--gold-primary)" : "2px solid transparent",
      cursor: "pointer", transition: "all 0.15s", textAlign: "left",
    }}
    onMouseEnter={(e) => {
      if (activeEvent?.id !== event.id && !(timelineSelecting && selectedEventIds.has(event.id)))
        (e.currentTarget as HTMLElement).style.background = "var(--bg-elevated)";
    }}
    onMouseLeave={(e) => {
      if (activeEvent?.id !== event.id && !(timelineSelecting && selectedEventIds.has(event.id)))
        (e.currentTarget as HTMLElement).style.background = "transparent";
    }}>
    {timelineSelecting && (
      <span aria-hidden style={{
        width: "14px", height: "14px", marginTop: "1px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
        border: `1px solid ${selectedEventIds.has(event.id) ? "var(--gold-primary)" : "var(--border-color)"}`,
        background: selectedEventIds.has(event.id) ? "var(--gold-primary)" : "var(--bg-primary)",
      }}>
        {selectedEventIds.has(event.id) && <Check style={{ width: "10px", height: "10px", color: "var(--bg-primary)" }} />}
      </span>
    )}
    {/* When, then what: labels like "Night 0, early October" are too long to sit beside the title. */}
    <div style={{ flex: 1, minWidth: 0 }}>
      {event.timeLabel && (
        <p style={{ fontSize: "10px", fontFamily: "var(--font-inter)", fontWeight: 600, color: "var(--gold-primary)", margin: "0 0 1px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {event.timeLabel}
        </p>
      )}
      <p style={{ fontSize: "12px", fontFamily: "var(--font-inter)", fontWeight: 500, color: "var(--text-primary)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {event.title}
      </p>
      {event.location && (
        <p style={{ fontSize: "10px", fontFamily: "var(--font-inter)", color: "var(--text-dim)", margin: 0 }}>
          {event.location}
        </p>
      )}
    </div>
  </button>
))}
          </div>
        </div>

        {/* Detail panel */}
        <div
          ref={detailPanel}
          style={{
            flex: 1,
            overflowY: "auto",
            background: "var(--bg-primary)",
          }}
        >
          
          {/* Character detail */}
          {activeTab === "characters" && activeCharacter && (
            <div style={detailPadding}>
              {detailHeader(
                activeCharacter.name || "Unnamed Character",
                () => void saveCharacter(activeCharacter),
                () => void deleteCharacter(activeCharacter.id),
              )}
              <EntryDocumentCard
                key={activeCharacter.id}
                entry={{ name: activeCharacter.name, summary: activeCharacter.role, documentHtml: activeCharacter.documentHtml, documentName: activeCharacter.documentName }}
                subtitle={activeCharacter.role}
                hint="Show a Word document (a character profile, a species sheet) for this character, tables and all"
                onChange={(patch) => updateCharacterDocument(activeCharacter.id, patch)}
              />
              <Section title="Identity">
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px",
                  }}
                >
                  <Field
                    label="Name"
                    value={activeCharacter.name}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, name: v })
                    }
                  />
                  <Field
                    label="Nickname"
                    value={activeCharacter.nickname ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, nickname: v })
                    }
                  />
                  <Field
                    label="Role"
                    value={activeCharacter.role ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, role: v })
                    }
                    placeholder="Protagonist, Antagonist..."
                  />
                  <Field
                    label="Age"
                    value={activeCharacter.age ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, age: v })
                    }
                  />
                  <Field
                    label="Gender"
                    value={activeCharacter.gender ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, gender: v })
                    }
                  />
                  <Field
                    label="Occupation"
                    value={activeCharacter.occupation ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, occupation: v })
                    }
                  />
                </div>
              </Section>
              <Section title="Physical">
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px",
                  }}
                >
                  <Field
                    label="Height & Build"
                    value={activeCharacter.heightBuild ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, heightBuild: v })
                    }
                  />
                  <Field
                    label="Hair"
                    value={activeCharacter.hair ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, hair: v })
                    }
                  />
                  <Field
                    label="Eyes"
                    value={activeCharacter.eyes ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, eyes: v })
                    }
                  />
                  <Field
                    label="Skin Tone"
                    value={activeCharacter.skinTone ?? ""}
                    onChange={(v) =>
                      setActiveCharacter({ ...activeCharacter, skinTone: v })
                    }
                  />
                </div>
                <Field
                  label="Distinguishing Features"
                  value={activeCharacter.distinguishingFeatures ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      distinguishingFeatures: v,
                    })
                  }
                  multiline
                />
                <Field
                  label="Style & Fashion"
                  value={activeCharacter.style ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, style: v })
                  }
                  multiline
                />
                <Field
                  label="First Impression"
                  value={activeCharacter.firstImpression ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      firstImpression: v,
                    })
                  }
                  multiline
                />
              </Section>
              <Section title="Personality">
                <Field
                  label="Core Traits (comma separated)"
                  value={activeCharacter.traits?.join(", ") ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      traits: v
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                />
                <Field
                  label="Love Language"
                  value={activeCharacter.loveLanguage ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, loveLanguage: v })
                  }
                />
                <Field
                  label="Greatest Strength"
                  value={activeCharacter.greatestStrength ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      greatestStrength: v,
                    })
                  }
                  multiline
                />
                <Field
                  label="Fatal Flaw"
                  value={activeCharacter.fatalFlaw ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, fatalFlaw: v })
                  }
                  multiline
                />
                <Field
                  label="Fears"
                  value={activeCharacter.fears ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, fears: v })
                  }
                  multiline
                />
                <Field
                  label="Secrets"
                  value={activeCharacter.secrets ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, secrets: v })
                  }
                  multiline
                />
                <Field
                  label="Under Pressure"
                  value={activeCharacter.underPressure ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, underPressure: v })
                  }
                  multiline
                />
                <Field
                  label="Speech Patterns"
                  value={activeCharacter.speechPatterns ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      speechPatterns: v,
                    })
                  }
                  multiline
                />
              </Section>
              <Section title="Background">
                <Field
                  label="Backstory"
                  value={activeCharacter.backstory ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, backstory: v })
                  }
                  multiline
                />
                <Field
                  label="Family Situation"
                  value={activeCharacter.familySituation ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      familySituation: v,
                    })
                  }
                  multiline
                />
                <Field
                  label="Defining Moment"
                  value={activeCharacter.definingMoment ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      definingMoment: v,
                    })
                  }
                  multiline
                />
                <Field
                  label="Education"
                  value={activeCharacter.education ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, education: v })
                  }
                />
                <Field
                  label="Greatest Regret"
                  value={activeCharacter.greatestRegret ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      greatestRegret: v,
                    })
                  }
                  multiline
                />
              </Section>
              <Section title="Story Role">
                <Field
                  label="External Goal"
                  value={activeCharacter.externalGoal ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, externalGoal: v })
                  }
                  multiline
                />
                <Field
                  label="Internal Need"
                  value={activeCharacter.internalNeed ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, internalNeed: v })
                  }
                  multiline
                />
                <Field
                  label="Relationship to MC"
                  value={activeCharacter.relationshipToMc ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      relationshipToMc: v,
                    })
                  }
                  multiline
                />
                <Field
                  label="Character Arc"
                  value={activeCharacter.characterArc ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, characterArc: v })
                  }
                  multiline
                />
                <Field
                  label="Notes"
                  value={activeCharacter.notes ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, notes: v })
                  }
                  multiline
                />
              </Section>
              <Section title="Character Questionnaire">
                {(() => {
                  const progress = overallProgress(normalizeAnswers(activeCharacter.questionnaire));
                  return (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      <p style={{ margin: 0, fontSize: "13px", fontFamily: "var(--font-inter)", lineHeight: 1.6, color: "var(--text-secondary)" }}>
                        {progress.total} questions about what this character wants and fears, how they talk and act,
                        the details that make them real, their relationships, and how they change.
                      </p>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                        <button
                          onClick={() => setQuestionnaireOpen(true)}
                          className="btn-gold"
                          style={{ display: "flex", alignItems: "center", gap: "6px", padding: "7px 14px", fontSize: "12px", cursor: "pointer" }}>
                          <NotebookPen style={{ width: "13px", height: "13px" }} />
                          {progress.answered ? "Continue questionnaire" : "Start questionnaire"}
                        </button>
                        <span style={{ fontSize: "12px", fontFamily: "var(--font-inter)", color: "var(--text-dim)" }}>
                          {progress.answered} of {progress.total} answered
                        </span>
                      </div>
                      <div style={{ height: "3px", background: "var(--border-color)" }}>
                        <div style={{ height: "100%", width: `${(progress.answered / progress.total) * 100}%`, background: "var(--gold-primary)" }} />
                      </div>
                    </div>
                  );
                })()}
              </Section>
              {questionnaireOpen && (
                <CharacterQuestionnaire
                  character={activeCharacter}
                  storyTitle={docTitle}
                  value={normalizeAnswers(activeCharacter.questionnaire)}
                  onChange={(answers) => updateQuestionnaire(activeCharacter.id, answers)}
                  status={questionnaireStatus}
                  onClose={closeQuestionnaire}
                />
              )}
              <Section title="Romance" defaultOpen={false}>
                <Field
                  label="Attachment Style"
                  value={activeCharacter.attachmentStyle ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      attachmentStyle: v,
                    })
                  }
                />
                <Field
                  label="How They Love"
                  value={activeCharacter.howTheyLove ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, howTheyLove: v })
                  }
                  multiline
                />
                <Field
                  label="How They Sabotage Relationships"
                  value={activeCharacter.relationshipSabotage ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      relationshipSabotage: v,
                    })
                  }
                  multiline
                />
                <Field
                  label="What They Need in a Partner"
                  value={activeCharacter.partnerTraits ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({ ...activeCharacter, partnerTraits: v })
                  }
                  multiline
                />
                <Field
                  label="Emotional Wound"
                  value={activeCharacter.emotionalWound ?? ""}
                  onChange={(v) =>
                    setActiveCharacter({
                      ...activeCharacter,
                      emotionalWound: v,
                    })
                  }
                  multiline
                />
              </Section>
            </div>
          )}

          {/* Uploaded outline */}
          {activeTab === "outline" && activeOutline && (
            <OutlineDocDetail
              key={activeOutline.id}
              outline={activeOutline}
              api={outlineDocs}
              notice={outlineNotice}
              onNotice={setOutlineNotice}
              onDeleted={() => setActiveOutlineId(null)}
            />
          )}

          {/* Outline detail */}
          {activeTab === "outline" && activeSection && (
            <div style={detailPadding}>
              {detailHeader(
                activeSection.title || "Untitled Chapter",
                () => void saveSection(activeSection),
                () => void deleteSection(activeSection.id),
              )}
              <Section title="Basics">
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px",
                  }}
                >
                  <Field
                    label="Title"
                    value={activeSection.title}
                    onChange={(v) =>
                      setActiveSection({ ...activeSection, title: v })
                    }
                  />
                  <Field
                    label="Type"
                    value={activeSection.type ?? ""}
                    onChange={(v) =>
                      setActiveSection({ ...activeSection, type: v })
                    }
                    placeholder="chapter, scene, prologue..."
                  />
                  <Field
                    label="POV Character"
                    value={activeSection.povCharacter ?? ""}
                    onChange={(v) =>
                      setActiveSection({ ...activeSection, povCharacter: v })
                    }
                  />
                  <Field
                    label="Timeline"
                    value={activeSection.timeline ?? ""}
                    onChange={(v) =>
                      setActiveSection({ ...activeSection, timeline: v })
                    }
                  />
                  <Field
                    label="Location"
                    value={activeSection.location ?? ""}
                    onChange={(v) =>
                      setActiveSection({ ...activeSection, location: v })
                    }
                  />
                </div>
                <Field
                  label="Summary"
                  value={activeSection.content ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, content: v })
                  }
                  multiline
                />
              </Section>
              <Section title="Plot">
                <Field
                  label="Opening Hook"
                  value={activeSection.openingHook ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, openingHook: v })
                  }
                  multiline
                />
                <Field
                  label="Key Events"
                  value={activeSection.keyEvents ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, keyEvents: v })
                  }
                  multiline
                />
                <Field
                  label="Conflict"
                  value={activeSection.conflict ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, conflict: v })
                  }
                  multiline
                />
                <Field
                  label="Stakes"
                  value={activeSection.stakes ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, stakes: v })
                  }
                  multiline
                />
                <Field
                  label="Secrets Revealed"
                  value={activeSection.secretsRevealed ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, secretsRevealed: v })
                  }
                  multiline
                />
                <Field
                  label="Closing Beat"
                  value={activeSection.closingBeat ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, closingBeat: v })
                  }
                  multiline
                />
              </Section>
              <Section title="Emotion">
                <Field
                  label="Character Emotional State (Start)"
                  value={activeSection.emotionalStart ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, emotionalStart: v })
                  }
                  multiline
                />
                <Field
                  label="Character Emotional State (End)"
                  value={activeSection.emotionalEnd ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, emotionalEnd: v })
                  }
                  multiline
                />
                <Field
                  label="What the Reader Should Feel"
                  value={activeSection.readerFeels ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, readerFeels: v })
                  }
                  multiline
                />
                <Field
                  label="Pacing"
                  value={activeSection.pacing ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, pacing: v })
                  }
                  placeholder="slow burn, fast-paced..."
                />
              </Section>
              <Section title="Craft">
                <Field
                  label="Themes"
                  value={activeSection.themes ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, themes: v })
                  }
                  multiline
                />
                <Field
                  label="Foreshadowing"
                  value={activeSection.foreshadowing ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, foreshadowing: v })
                  }
                  multiline
                />
                <Field
                  label="Callbacks"
                  value={activeSection.callbacks ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, callbacks: v })
                  }
                  multiline
                />
                <Field
                  label="Craft Notes"
                  value={activeSection.craftNotes ?? ""}
                  onChange={(v) =>
                    setActiveSection({ ...activeSection, craftNotes: v })
                  }
                  multiline
                />
              </Section>
            </div>
          )}

          {/* World detail */}
          {activeTab === "world" && activeWorld && (
            <div style={detailPadding}>
              {detailHeader(
                activeWorld.title || "Untitled Entry",
                () => void saveWorldEntry(activeWorld),
                () => void deleteWorldEntry(activeWorld.id),
              )}
              <EntryDocumentCard
                key={activeWorld.id}
                entry={{ name: activeWorld.title, summary: activeWorld.oneLine, documentHtml: activeWorld.documentHtml, documentName: activeWorld.documentName }}
                subtitle={activeWorld.oneLine}
                hint="Show a Word document (a profile, a set of rules, a place) in this entry, tables and all"
                onChange={(patch) => updateWorldDocument(activeWorld.id, patch)}
              />
              <Section title="Details">
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px",
                  }}
                >
                  <Field
                    label="Title"
                    value={activeWorld.title}
                    onChange={(v) =>
                      setActiveWorld({ ...activeWorld, title: v })
                    }
                  />
                  <Field
                    label="Category"
                    value={activeWorld.category ?? ""}
                    onChange={(v) =>
                      setActiveWorld({ ...activeWorld, category: v })
                    }
                    placeholder="location, magic, faction..."
                  />
                </div>
                <Field
                  label="One-Line Summary"
                  value={activeWorld.oneLine ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, oneLine: v })
                  }
                />
                <Field
                  label="Description"
                  value={activeWorld.content ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, content: v })
                  }
                  multiline
                />
                <Field
                  label="History"
                  value={activeWorld.history ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, history: v })
                  }
                  multiline
                />
                <Field
                  label="Rules"
                  value={activeWorld.rules ?? ""}
                  onChange={(v) => setActiveWorld({ ...activeWorld, rules: v })}
                  multiline
                />
                <Field
                  label="Exceptions"
                  value={activeWorld.exceptions ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, exceptions: v })
                  }
                  multiline
                />
                <Field
                  label="Who Knows About This"
                  value={activeWorld.whoKnows ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, whoKnows: v })
                  }
                  multiline
                />
              </Section>
              <Section title="Sensory">
                <Field
                  label="Looks Like"
                  value={activeWorld.looksLike ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, looksLike: v })
                  }
                  multiline
                />
                <Field
                  label="Sounds Like"
                  value={activeWorld.soundsLike ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, soundsLike: v })
                  }
                  multiline
                />
                <Field
                  label="Feels Like"
                  value={activeWorld.feelsLike ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, feelsLike: v })
                  }
                  multiline
                />
                <Field
                  label="Atmosphere"
                  value={activeWorld.atmosphere ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, atmosphere: v })
                  }
                  multiline
                />
              </Section>
              <Section title="Story Role">
                <Field
                  label="Plot Relevance"
                  value={activeWorld.plotRelevance ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, plotRelevance: v })
                  }
                  multiline
                />
                <Field
                  label="Connected Characters"
                  value={activeWorld.connectedCharacters ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, connectedCharacters: v })
                  }
                  multiline
                />
                <Field
                  label="First Introduced"
                  value={activeWorld.firstIntroduced ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, firstIntroduced: v })
                  }
                />
                <Field
                  label="Significance"
                  value={activeWorld.significance ?? ""}
                  onChange={(v) =>
                    setActiveWorld({ ...activeWorld, significance: v })
                  }
                  multiline
                />
              </Section>
              <Section title="Reference Images" defaultOpen={false}>
                {(activeWorld.images ?? []).length > 0 && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "8px",
                      marginBottom: "12px",
                    }}
                  >
                    {(activeWorld.images ?? []).map((url, i) => (
                      <div
                        key={i}
                        style={{
                          position: "relative",
                          aspectRatio: "1",
                          overflow: "hidden",
                          border: "1px solid var(--border-color)",
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`Reference ${i + 1}`}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            objectPosition: "center top",
                          }}
                        />
                        <button
                          onClick={() =>
                            void handleDeleteImage(activeWorld, url)
                          }
                          style={{
                            position: "absolute",
                            top: "4px",
                            right: "4px",
                            width: "20px",
                            height: "20px",
                            background: "rgba(0,0,0,0.7)",
                            border: "none",
                            color: "#fff",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <X style={{ width: "12px", height: "12px" }} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
               {/* Replace UploadButton with: */}
<label
  style={{
    display: "flex", alignItems: "center", justifyContent: "center",
    gap: "6px", padding: "10px", width: "100%",
    background: "var(--bg-elevated)",
    border: "1px dashed var(--border-color)",
    cursor: "pointer", fontSize: "12px",
    fontFamily: "var(--font-inter)",
    color: "var(--text-muted)",
    transition: "all 0.15s",
    boxSizing: "border-box" as const,
  }}
  onMouseEnter={(e) => {
    (e.currentTarget as HTMLElement).style.borderColor = "var(--gold-border)";
    (e.currentTarget as HTMLElement).style.color = "var(--gold-primary)";
  }}
  onMouseLeave={(e) => {
    (e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)";
    (e.currentTarget as HTMLElement).style.color = "var(--text-muted)";
  }}>
  <Plus style={{ width: "13px", height: "13px" }} />
  Upload Images
  <input
    type="file"
    accept="image/*"
    multiple
    style={{ display: "none" }}
    onChange={(e) => {
      if (e.target.files && e.target.files.length > 0) {
        void handleImageUploadComplete(e.target.files, activeWorld);
      }
    }}
  />
</label>
              </Section>
            </div>
          )}
          {/* Notes detail */}
          {activeTab === "notes" && activeNote && (
            <div style={detailPadding}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "1.5rem",
                }}
              >
                <input
                  value={activeNote.title}
                  onChange={(e) =>
                    setActiveNote({ ...activeNote, title: e.target.value })
                  }
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontWeight: 800,
                    fontSize: "1.5rem",
                    letterSpacing: "-0.03em",
                    color: "var(--text-primary)",
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    flex: 1,
                  }}
                  placeholder="Note title"
                />
                <ActionBar
                  onSave={() => void saveNote(activeNote)}
                  onDelete={() => void deleteNote(activeNote.id)}
                  saving={saving}
                />
              </div>
              <textarea
                value={activeNote.content ?? ""}
                onChange={(e) =>
                  setActiveNote({ ...activeNote, content: e.target.value })
                }
                placeholder="Write your notes here…"
                style={{
                  width: "100%",
                  minHeight: "400px",
                  resize: "none",
                  outline: "none",
                  background: "transparent",
                  border: "none",
                  fontFamily: "var(--font-cormorant)",
                  fontSize: "16px",
                  lineHeight: 1.8,
                  color: "var(--text-primary)",
                  caretColor: "var(--gold-primary)",
                }}
              />
            </div>
          )}
          
          {/* Character document review */}
          {activeTab === "characters" && characterDraft && !activeCharacter && bible && (
            <DocumentImportPreview
              key={characterDraft.doc.fileName + characterDraft.doc.html.length}
              draft={characterDraft}
              bibleId={bible.id}
              existing={characters.map((c) => ({ id: c.id, name: c.name }))}
              onCancel={() => setCharacterDraft(null)}
              onImported={(rows) => {
                const saved = rows.map((r) => camelize<Character>(r));
                setCharacters((prev) => [
                  ...prev.map((c) => saved.find((x) => x.id === c.id) ?? c),
                  ...saved.filter((x) => !prev.some((c) => c.id === x.id)),
                ]);
                setCharacterDraft(null);
                setActiveCharacter(saved[0] ?? null);
              }}
            />
          )}

          {/* World document review */}
          {activeTab === "world" && worldDraft && !activeWorld && bible && (
            <DocumentImportPreview
              key={worldDraft.doc.fileName + worldDraft.doc.html.length}
              draft={worldDraft}
              bibleId={bible.id}
              existing={worldEntries.map((w) => ({ id: w.id, name: w.title }))}
              onCancel={() => setWorldDraft(null)}
              onImported={(rows) => {
                const saved = rows.map((r) => camelize<WorldEntry>(r));
                setWorldEntries((prev) => [
                  ...prev.map((w) => saved.find((x) => x.id === w.id) ?? w),
                  ...saved.filter((x) => !prev.some((w) => w.id === x.id)),
                ]);
                setWorldDraft(null);
                setActiveWorld(saved[0] ?? null);
              }}
            />
          )}

          {/* Timeline import review */}
          {activeTab === "timeline" && timelineDraft && !activeEvent && bible && (
            <TimelineImportPreview
              key={timelineDraft.fileName + timelineDraft.events.length}
              draft={timelineDraft}
              bibleId={bible.id}
              existingCount={timelineEvents.length}
              onCancel={() => setTimelineDraft(null)}
              onImported={(rows, replaced) => {
                const added = rows.map((r) => camelize<TimelineEvent>(r));
                setTimelineEvents((prev) => (replaced ? added : [...prev, ...added]));
                setTimelineDraft(null);
                setActiveEvent(added[0] ?? null);
              }}
            />
          )}

          {/* Timeline detail */}
{activeTab === "timeline" && activeEvent && (
  <div style={detailPadding}>
    {detailHeader(
      activeEvent.title || "Untitled Event",
      () => void saveTimelineEvent(activeEvent),
      () => void deleteTimelineEvent(activeEvent.id)
    )}

    {/* Time label */}
    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "1.5rem", padding: "12px 16px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)", borderLeft: "3px solid var(--gold-primary)" }}>
      <div style={{ flex: 1 }}>
        <p style={{ fontSize: "10px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-dim)", margin: "0 0 4px" }}>
          When
        </p>
        <input
          value={activeEvent.timeLabel ?? ""}
          onChange={(e) => setActiveEvent({ ...activeEvent, timeLabel: e.target.value })}
          placeholder="Day 1, That evening, Chapter 3..."
          style={{ background: "transparent", border: "none", outline: "none", fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "1.1rem", color: "var(--gold-primary)", letterSpacing: "-0.01em", width: "100%" }}
        />
      </div>
    </div>

    <Section title="Event Details">
      <Field
        label="Event Title"
        value={activeEvent.title ?? ""}
        onChange={(v) => setActiveEvent({ ...activeEvent, title: v })}
        placeholder="What happens?"
      />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
        <div>
          <label style={{ display: "block", fontSize: "10px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-dim)", marginBottom: "4px" }}>
            Type
          </label>
          <select
            value={activeEvent.type ?? "event"}
            onChange={(e) => setActiveEvent({ ...activeEvent, type: e.target.value })}
            style={{ width: "100%", padding: "8px 10px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)", color: "var(--text-primary)", fontSize: "13px", fontFamily: "var(--font-inter)", outline: "none" }}>
            <option value="event">Event</option>
            <option value="chapter">Chapter</option>
            <option value="flashback">Flashback</option>
            <option value="backstory">Backstory</option>
            <option value="turning_point">Turning Point</option>
            <option value="black_moment">Black Moment</option>
            <option value="resolution">Resolution</option>
          </select>
        </div>
        <Field
          label="Chapter Reference"
          value={activeEvent.chapterRef ?? ""}
          onChange={(v) => setActiveEvent({ ...activeEvent, chapterRef: v })}
          placeholder="Chapter 3..."
        />
      </div>
      <Field
        label="Location"
        value={activeEvent.location ?? ""}
        onChange={(v) => setActiveEvent({ ...activeEvent, location: v })}
        placeholder="Where does this happen?"
      />
      <Field
        label="Characters Involved (comma separated)"
        value={activeEvent.characters?.join(", ") ?? ""}
        onChange={(v) => setActiveEvent({ ...activeEvent, characters: v.split(",").map((c) => c.trim()).filter(Boolean) })}
        placeholder="Tamira, Dmitriy..."
      />
      <Field
        label="Description"
        value={activeEvent.description ?? ""}
        onChange={(v) => setActiveEvent({ ...activeEvent, description: v })}
        multiline
        placeholder="What happens in this event? What changes?"
      />
    </Section>

    {/* Move earlier / later */}
    <div style={{ marginTop: "12px", display: "flex", gap: "6px" }}>
      <button
        onClick={() => moveTimelineEvent(-1)}
        disabled={timelineEvents.findIndex((e) => e.id === activeEvent.id) === 0}
        style={{ flex: 1, padding: "7px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)", color: "var(--text-muted)", cursor: "pointer", fontSize: "12px", fontFamily: "var(--font-inter)" }}>
        ↑ Move Earlier
      </button>
      <button
        onClick={() => moveTimelineEvent(1)}
        disabled={timelineEvents.findIndex((e) => e.id === activeEvent.id) === timelineEvents.length - 1}
        style={{ flex: 1, padding: "7px", background: "var(--bg-elevated)", border: "1px solid var(--border-color)", color: "var(--text-muted)", cursor: "pointer", fontSize: "12px", fontFamily: "var(--font-inter)" }}>
        ↓ Move Later
      </button>
    </div>
  </div>
)}

{/* Timeline empty state */}
{activeTab === "timeline" && !activeEvent && !timelineDraft && (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", textAlign: "center", padding: "3rem" }}>
    <Clock style={{ width: "40px", height: "40px", color: "var(--gold-primary)", opacity: 0.3, marginBottom: "1rem" }} />
    <h3 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "1.1rem", color: "var(--text-primary)", marginBottom: "8px" }}>
      {timelineEvents.length === 0 ? "No events yet" : "Select an event"}
    </h3>
    <p style={{ fontSize: "13px", fontFamily: "var(--font-inter)", color: "var(--text-muted)", marginBottom: "1.5rem" }}>
      {timelineEvents.length === 0
        ? "Map out your story's events in chronological order."
        : "Choose an event from the list to view details."}
    </p>
    {timelineEvents.length === 0 && (
      <button
        onClick={() => void addTimelineEvent()}
        style={{ padding: "10px 20px", background: "var(--gold-primary)", color: "var(--bg-primary)", border: "none", cursor: "pointer", fontSize: "13px", fontFamily: "var(--font-inter)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "8px" }}>
        <Plus style={{ width: "14px", height: "14px" }} />
        Add First Event
      </button>
    )}
  </div>
)}

          {/* Empty states */}
          {activeTab === "characters" && !activeCharacter && !characterDraft && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
                textAlign: "center",
                padding: "3rem",
              }}
            >
              <Users
                style={{
                  width: "40px",
                  height: "40px",
                  color: "var(--gold-primary)",
                  opacity: 0.3,
                  marginBottom: "1rem",
                }}
              />
              <h3
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "1.1rem",
                  color: "var(--text-primary)",
                  marginBottom: "8px",
                }}
              >
                {characters.length === 0
                  ? "No characters yet"
                  : "Select a character"}
              </h3>
              <p
                style={{
                  fontSize: "13px",
                  fontFamily: "var(--font-inter)",
                  color: "var(--text-muted)",
                  marginBottom: "1.5rem",
                }}
              >
                {characters.length === 0
                  ? "Add your first character, or upload a Word document (a profile or a cast list) to start building your Story Bible."
                  : "Choose a character from the list to view details."}
              </p>
              {characters.length === 0 && (
                <button
                  onClick={() => void addCharacter()}
                  style={{
                    padding: "10px 20px",
                    background: "var(--gold-primary)",
                    color: "var(--bg-primary)",
                    border: "none",
                    cursor: "pointer",
                    fontSize: "13px",
                    fontFamily: "var(--font-inter)",
                    fontWeight: 600,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <Plus style={{ width: "14px", height: "14px" }} /> Add
                  Character
                </button>
              )}
            </div>
          )}

          {activeTab === "outline" && !activeSection && !activeOutline && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
              }}
            >
              <p
                style={{
                  fontSize: "13px",
                  fontFamily: "var(--font-inter)",
                  color: "var(--text-muted)",
                  fontStyle: "italic",
                }}
              >
                {outlineSections.length === 0
                  ? "Add your first chapter to start outlining, or upload an outline from Word."
                  : "Select a chapter to view details."}
              </p>
            </div>
          )}

          {activeTab === "world" && !activeWorld && !worldDraft && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
              }}
            >
              <p
                style={{
                  fontSize: "13px",
                  fontFamily: "var(--font-inter)",
                  color: "var(--text-muted)",
                  fontStyle: "italic",
                }}
              >
                {worldEntries.length === 0
                  ? "Add your first world entry, or upload a Word document."
                  : "Select an entry to view details."}
              </p>
            </div>
          )}

          {activeTab === "notes" && !activeNote && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
              }}
            >
              <p
                style={{
                  fontSize: "13px",
                  fontFamily: "var(--font-inter)",
                  color: "var(--text-muted)",
                  fontStyle: "italic",
                }}
              >
                {notes.length === 0
                  ? "Add your first note."
                  : "Select a note to view details."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
