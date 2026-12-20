"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Feather, Plus, Loader2, LogOut, FileUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useUser } from "@/hooks/useUser";
import { importDocx } from "@/lib/importDocx";
import { Bookshelf } from "@/components/dashboard/Bookshelf";

interface Document {
  id: string;
  user_id?: string;
  title: string;
  genre: string | null;
  word_count: number | null;
  updated_at: string | null;
  cover_image: string | null;
}

export default function DashboardPage() {
  const { user } = useUser();
  const router = useRouter();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    fetch("/api/documents")
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch");
        return r.json();
      })
      .then((data: Document[]) => {
        setDocuments(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load documents:", err);
        setLoading(false);
      });
  }, [user]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  };

  const createDocument = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled", content: "" }),
      });
      if (!res.ok) throw new Error("Failed to create document");
      const doc = (await res.json()) as Document;
      router.push(`/editor/${doc.id}`);
    } catch (err) {
      console.error(err);
      setCreating(false);
    }
  };

  // New book from a Word file. Chapters are split from its headings when the
  // editor first opens it.
  const importDocument = async (file: File) => {
    setImporting(true);
    setImportError(null);
    try {
      const book = await importDocx(file);
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: book.title, content: book.html }),
      });
      if (!res.ok) throw new Error("Couldn't create the book. Please try again.");
      const doc = (await res.json()) as Document;
      router.push(`/editor/${doc.id}`);
    } catch (err) {
      setImportError((err as Error).message);
      setImporting(false);
    }
  };

  const deleteDocument = async (docId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm("Delete this document? This cannot be undone.")) return;
    setDeleting(docId);
    try {
      await fetch(`/api/documents/${docId}`, { method: "DELETE" });
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    } finally {
      setDeleting(null);
    }
  };

  const formatDate = (d: string | null) => {
    if (!d) return "";
    const date = new Date(d);
    const now = new Date();
    const days = Math.floor((now.getTime() - date.getTime()) / 86400000);
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  return (
    <div style={{ background: "var(--bg-primary)", minHeight: "100vh", color: "var(--text-primary)" }}>

      {/* Nav */}
      <nav style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
        background: "var(--topbar-bg)", borderBottom: "1px solid var(--border-color)",
        backdropFilter: "blur(20px)",
      }}>
        <div style={{ maxWidth: "1152px", margin: "0 auto", padding: "0 2rem", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Feather style={{ width: "16px", height: "16px", color: "var(--gold-primary)" }} />
            <span style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 700, fontSize: "15px", letterSpacing: "-0.02em" }}>
              Prosr
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <span style={{ fontSize: "12px", color: "var(--text-muted)", fontFamily: "var(--font-inter)" }}>
              {user?.email}
            </span>
            <button
              onClick={() => void handleSignOut()}
              style={{ color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontFamily: "var(--font-inter)", transition: "color 0.15s" }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-primary)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-muted)"; }}>
              <LogOut style={{ width: "14px", height: "14px" }} />
              Sign out
            </button>
          </div>
        </div>
      </nav>

      <div style={{ maxWidth: "1152px", margin: "0 auto", padding: "7rem 2rem 4rem" }}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "3rem" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "0.75rem" }}>
              <div style={{ width: "24px", height: "1px", background: "var(--gold-primary)" }} />
              <span style={{ fontSize: "11px", fontFamily: "var(--font-inter)", fontWeight: 600, letterSpacing: "0.12em", color: "var(--gold-primary)", textTransform: "uppercase" }}>
                Your bookshelf
              </span>
            </div>
            <h1 style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 900, fontSize: "2.5rem", letterSpacing: "-0.04em", lineHeight: 1.0, color: "var(--text-primary)" }}>
              {loading ? "Loading…" : documents.length === 0 ? "Start your story." : `${documents.length} work${documents.length !== 1 ? "s" : ""}.`}
            </h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
            <button
              onClick={() => importInputRef.current?.click()}
              disabled={importing}
              title="Import a Word document (.docx)"
              style={{ padding: "10px 16px", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px", background: "transparent", border: "1px solid var(--border-color)", color: "var(--text-secondary)", cursor: "pointer", fontFamily: "var(--font-inter)" }}>
              {importing
                ? <Loader2 style={{ width: "15px", height: "15px" }} className="animate-spin" />
                : <FileUp style={{ width: "15px", height: "15px" }} />}
              Import .docx
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void importDocument(file);
              }}
            />
            <button
              onClick={() => void createDocument()}
              disabled={creating}
              className="btn-gold"
              style={{ padding: "10px 20px", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px", border: "none", cursor: "pointer" }}>
              <Plus style={{ width: "16px", height: "16px" }} />
              New document
            </button>
          </div>
        </div>
        {importError && (
          <p style={{ margin: "-2rem 0 2rem", fontSize: "13px", fontFamily: "var(--font-inter)", color: "#ef4444" }}>{importError}</p>
        )}

        {/* Gold line */}
        <div style={{ height: "1px", background: "var(--gold-primary)", opacity: 0.2, marginBottom: "3rem" }} />

        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "6rem" }}>
            <Loader2 style={{ width: "20px", height: "20px", color: "var(--gold-primary)" }} className="animate-spin" />
          </div>
        ) : (
          <>
            {documents.length === 0 && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                style={{ fontSize: "13px", color: "var(--text-muted)", fontFamily: "var(--font-inter)", marginBottom: "2rem" }}>
                Your shelf is empty. Every great story starts with a blank page.
              </motion.p>
            )}
            <Bookshelf
              books={documents}
              userId={user?.id}
              creating={creating}
              deleting={deleting}
              onCreate={() => void createDocument()}
              onDelete={(id, e) => void deleteDocument(id, e)}
              formatDate={formatDate}
            />
          </>
        )}
      </div>
    </div>
  );
}