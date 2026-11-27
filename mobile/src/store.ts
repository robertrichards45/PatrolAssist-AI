/**
 * Local data store (AsyncStorage) with a shared in-memory cache so every screen
 * sees updates immediately. All officer data stays on the device unless they
 * export it.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

const cache = new Map<string, unknown>();
const listeners = new Map<string, Set<(v: unknown) => void>>();
const PREFIX = "pa:";

export async function readKey<T>(key: string, fallback: T): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    const v = raw ? (JSON.parse(raw) as T) : fallback;
    cache.set(key, v);
    return v;
  } catch {
    return fallback;
  }
}

export async function writeKey<T>(key: string, value: T): Promise<void> {
  cache.set(key, value);
  listeners.get(key)?.forEach((l) => l(value));
  await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
}

export function useStored<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>((cache.get(key) as T) ?? fallback);
  const [ready, setReady] = useState(cache.has(key));
  useEffect(() => {
    let alive = true;
    readKey(key, fallback).then((v) => { if (alive) { setValue(v); setReady(true); } });
    const set = listeners.get(key) ?? new Set();
    const l = (v: unknown) => setValue(v as T);
    set.add(l); listeners.set(key, set);
    return () => { alive = false; set.delete(l); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = useCallback((next: T | ((prev: T) => T)) => {
    const cur = (cache.get(key) as T) ?? fallback;
    const v = typeof next === "function" ? (next as (p: T) => T)(cur) : next;
    void writeKey(key, v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [value, update, ready];
}

/** Everything the officer has stored, for export ("my data") and deletion. */
export async function exportAll(): Promise<Record<string, unknown>> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
  const pairs = await AsyncStorage.multiGet(keys);
  return Object.fromEntries(pairs.map(([k, v]) => [k.slice(PREFIX.length), v ? JSON.parse(v) : null]));
}

export async function deleteAll(): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
  await AsyncStorage.multiRemove(keys);
  for (const k of keys) { const key = k.slice(PREFIX.length); cache.delete(key); listeners.get(key)?.forEach((l) => l(undefined)); }
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Storage keys in one place. */
export const K = {
  pack: "agency_pack",
  reports: "reports",
  style: "learn_style",
  ruleFeedback: "learn_rules",
  usage: "learn_usage",
  mastery: "learn_mastery",
  cards: "learn_cards",
  recentScenarios: "recent_scenarios",
  trainingLog: "training_log",
  quals: "qualifications",
  notes: "notebook",
  activity: "activity",
  forms: "form_templates",
  formDrafts: "form_drafts",
  diagrams: "diagrams",
  statements: "statements",
  lawLibrary: "law_library",
  userRefs: "law_user_refs",
  settings: "settings",
  assistant: "assistant_history",
  checklists: "checklist_state",
} as const;
