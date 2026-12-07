"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { outlineRecordFromRow, type OutlineSection } from "@/lib/outlineRecords";

/**
 * The Story Bible's outline records, for the editor. Starts from the rows the
 * editor already loaded with the Story Bible, and reloads on request and when
 * the window regains focus (after editing them in the Story Bible's tab).
 */
export function useOutlineRecords(bibleId: string | null, initialRows: Record<string, unknown>[] | null) {
  // Set once reloaded; until then, the rows loaded with the Story Bible.
  const [fetched, setFetched] = useState<OutlineSection[] | null>(null);
  const initial = useMemo(() => initialRows?.map(outlineRecordFromRow) ?? null, [initialRows]);
  const records = fetched ?? initial;

  const reload = useCallback(async () => {
    if (!bibleId) return;
    try {
      const res = await fetch(`/api/bible/${bibleId}/outline`);
      if (!res.ok) return;
      const data = (await res.json()) as { records?: Record<string, unknown>[] };
      if (data.records) setFetched(data.records.map(outlineRecordFromRow));
    } catch {
      // Keep what's shown; the next reload tries again.
    }
  }, [bibleId]);

  useEffect(() => {
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  return { records: records ?? [], loaded: records !== null, reload };
}

export type OutlineRecordsApi = ReturnType<typeof useOutlineRecords>;
