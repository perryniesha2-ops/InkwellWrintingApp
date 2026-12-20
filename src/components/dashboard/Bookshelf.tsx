"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { BookMarked, Loader2, Plus, Trash2 } from "lucide-react";

export interface ShelfBook {
  id: string;
  user_id?: string;
  title: string;
  genre: string | null;
  word_count: number | null;
  updated_at: string | null;
  cover_image: string | null;
}

interface BookshelfProps {
  books: ShelfBook[];
  userId: string | undefined;
  creating: boolean;
  deleting: string | null;
  onCreate: () => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
  formatDate: (d: string | null) => string;
}

const BOOK_WIDTH = 132;
const BOOK_GAP = 40;

// Cloth colors for books without a cover image. Picked from the id so a book
// keeps its color between visits.
const CLOTH = ["#6e2a2a", "#2f4a3a", "#263a5a", "#5a3a5e", "#7a5a2a", "#3a4048", "#7a3e2a", "#2a4a4e"];

function clothFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return CLOTH[h % CLOTH.length];
}

type Slot = { kind: "book"; book: ShelfBook; index: number } | { kind: "new" };

export function Bookshelf({ books, userId, creating, deleting, onCreate, onDelete, formatDate }: BookshelfProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [perShelf, setPerShelf] = useState(5);

  // Fit as many books on a shelf as the width allows.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const inner = el.clientWidth - 48; // shelf row padding
      setPerShelf(Math.max(1, Math.floor((inner + BOOK_GAP) / (BOOK_WIDTH + BOOK_GAP))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const slots: Slot[] = [...books.map((book, index) => ({ kind: "book" as const, book, index })), { kind: "new" }];
  const shelves: Slot[][] = [];
  for (let i = 0; i < slots.length; i += perShelf) shelves.push(slots.slice(i, i + perShelf));

  return (
    <div ref={ref} className="bookcase">
      {shelves.map((shelf, s) => (
        <div key={s} className="shelf">
          <div className="shelf-row" style={{ gap: BOOK_GAP }}>
            {shelf.map((slot) =>
              slot.kind === "new" ? (
                <div key="new" className="book" style={{ width: BOOK_WIDTH }}>
                  <button type="button" className="book-new" onClick={onCreate} disabled={creating}>
                    {creating
                      ? <Loader2 style={{ width: 18, height: 18 }} className="animate-spin" />
                      : <Plus style={{ width: 18, height: 18 }} />}
                    <span>New book</span>
                  </button>
                </div>
              ) : (
                <ShelvedBook
                  key={slot.book.id}
                  book={slot.book}
                  index={slot.index}
                  shared={!!slot.book.user_id && slot.book.user_id !== userId}
                  deleting={deleting === slot.book.id}
                  onDelete={onDelete}
                />
              ),
            )}
          </div>
          <div className="shelf-plank" />
          <div className="shelf-row shelf-labels" style={{ gap: BOOK_GAP }}>
            {shelf.map((slot) =>
              slot.kind === "new" ? (
                <div key="new" style={{ width: BOOK_WIDTH }} />
              ) : (
                <div key={slot.book.id} className="book-label" style={{ width: BOOK_WIDTH }}>
                  <Link href={`/editor/${slot.book.id}`} className="book-label-title" title={slot.book.title || "Untitled"}>
                    {slot.book.title || "Untitled"}
                  </Link>
                  <span className="book-label-meta">
                    {(slot.book.word_count ?? 0).toLocaleString()} words
                    {slot.book.updated_at ? ` · ${formatDate(slot.book.updated_at)}` : ""}
                  </span>
                  {slot.book.user_id && slot.book.user_id !== userId && (
                    <span className="book-label-shared">Shared with you</span>
                  )}
                </div>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function ShelvedBook({ book, index, shared, deleting, onDelete }: {
  book: ShelfBook;
  index: number;
  shared: boolean;
  deleting: boolean;
  onDelete: (id: string, e: React.MouseEvent) => void;
}) {
  const title = book.title || "Untitled";
  return (
    <motion.div
      className="book"
      style={{ width: BOOK_WIDTH }}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.4) }}>
      <Link href={`/editor/${book.id}`} className="book-cover" aria-label={`Open ${title}`}>
        {book.cover_image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.cover_image} alt="" className="book-cover-img" />
        ) : (
          <div className="book-cloth" style={{ background: clothFor(book.id) }}>
            <div className="book-cloth-frame">
              <span className="book-cloth-title">{title}</span>
              <span className="book-cloth-rule" />
              {book.genre && <span className="book-cloth-genre">{book.genre}</span>}
            </div>
          </div>
        )}
        <span className="book-spine-shade" />
      </Link>

      <div className="book-actions">
        <Link href={`/bible/${book.id}`} className="book-action" title="Story Bible" aria-label={`Story Bible for ${title}`}>
          <BookMarked style={{ width: 13, height: 13 }} />
        </Link>
        {/* Owner only; collaborators can't delete a shared book */}
        {!shared && (
          <button
            type="button"
            className="book-action book-action-danger"
            title="Delete"
            aria-label={`Delete ${title}`}
            disabled={deleting}
            onClick={(e) => onDelete(book.id, e)}>
            {deleting
              ? <Loader2 style={{ width: 13, height: 13 }} className="animate-spin" />
              : <Trash2 style={{ width: 13, height: 13 }} />}
          </button>
        )}
      </div>
    </motion.div>
  );
}
