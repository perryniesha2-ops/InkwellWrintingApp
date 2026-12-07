"use client";

import { useState } from "react";

type Choices = Record<string, boolean>;

function load(storageKey: string): Choices {
  if (typeof window === "undefined") return {};
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as unknown;
    return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as Choices) : {};
  } catch {
    return {};
  }
}

/**
 * Which groups (such as an outline's acts) are open. A group follows its
 * default until it's opened or closed by hand; those choices are remembered
 * on this device under `storageKey`.
 */
export function useCollapsibleGroups(storageKey: string) {
  const [choices, setChoices] = useState<Choices>(() => load(storageKey));

  const isOpen = (group: string, byDefault: boolean) => choices[group] ?? byDefault;

  const setOpen = (groups: string[], open: boolean) => {
    const next = { ...choices };
    for (const group of groups) next[group] = open;
    setChoices(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* storage full or unavailable: the choice lasts until the page closes */
    }
  };

  return { isOpen, setOpen };
}
