/**
 * Local data store (AsyncStorage) with a shared in-memory cache so every screen
 * sees updates immediately. All officer data stays on the device unless they
 * export it.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

const cache = new Map<string, unknown>();
const listeners = new Map<string, Set<(v: unknown) => void>>();
const PREFIX = "pa:";

/**
 * Keys too big for AsyncStorage (the offline law library runs to many MB; Android
 * AsyncStorage caps a single value at ~2 MB and the whole store at 6 MB). These live
 * in their own file in the app's document folder instead. Old AsyncStorage copies
 * are moved over on first read.
 */
const FILE_KEYS = new Set<string>(Platform.OS === "web" ? [] : ["law_library"]);
// Web preview only: the law library is too big for browser storage, so it stays in memory there.
const MEMORY_ONLY = new Set<string>(Platform.OS === "web" ? ["law_library"] : []);
const fileFor = (key: string) => new File(Paths.document, `pa-${key}.json`);
const writes = new Map<string, Promise<void>>();

/** Law library on disk: each version stored once (current = newest in history, rebuilt on load). */
type DiskEntry = { history: { version: number }[]; changedAt?: string; reviewed?: boolean; current?: unknown };
function pack(key: string, v: unknown): unknown {
  if (key !== "law_library" || !v || typeof v !== "object") return v;
  const lib = v as { entries?: Record<string, DiskEntry> };
  const entries: Record<string, DiskEntry> = {};
  for (const [k, e] of Object.entries(lib.entries ?? {})) { const { current: _c, ...rest } = e; entries[k] = rest; }
  return { ...lib, entries, _v: 2 };
}
function unpack(key: string, v: unknown): unknown {
  if (key !== "law_library" || !v || typeof v !== "object" || (v as { _v?: number })._v !== 2) return v;
  const { _v, ...lib } = v as { _v: number; entries: Record<string, DiskEntry> };
  for (const e of Object.values(lib.entries)) e.current = e.history[e.history.length - 1];
  return lib;
}

export async function readKey<T>(key: string, fallback: T): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  try {
    let raw: string | null = null;
    if (FILE_KEYS.has(key)) {
      const f = fileFor(key);
      if (f.exists) raw = await f.text();
      else {
        raw = await AsyncStorage.getItem(PREFIX + key).catch(() => null);
        if (raw) { await f.write(raw); await AsyncStorage.removeItem(PREFIX + key); }
      }
    } else raw = await AsyncStorage.getItem(PREFIX + key);
    const v = raw ? (unpack(key, JSON.parse(raw)) as T) : fallback;
    if (!cache.has(key)) cache.set(key, v);
    return cache.get(key) as T;
  } catch {
    return fallback;
  }
}

export async function writeKey<T>(key: string, value: T): Promise<void> {
  cache.set(key, value);
  listeners.get(key)?.forEach((l) => l(value));
  if (MEMORY_ONLY.has(key)) return;
  if (!FILE_KEYS.has(key)) return AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
  // Serialize file writes per key so a slow earlier write can't land after a newer one.
  const prev = writes.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(() => fileFor(key).write(JSON.stringify(pack(key, cache.get(key)))));
  writes.set(key, next);
  return next;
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
  for (const fk of FILE_KEYS) { try { const f = fileFor(fk); if (f.exists) f.delete(); } catch { /* ignore */ } cache.delete(fk); listeners.get(fk)?.forEach((l) => l(undefined)); }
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
  lawTextSize: "law_text_size",
  shift: "shift",
  userRefs: "law_user_refs",
  settings: "settings",
  assistant: "assistant_history",
  agentTranscript: "assistant_agent_transcript",
  checklists: "checklist_state",
  diagnosticsRing: "diagnostics_ring",
} as const;
