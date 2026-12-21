import * as Notifications from "expo-notifications";
import { DEFAULT_SETTINGS, Settings } from "./api";
import { CHECK_EVERY_MS, isManifest, LAW_DATA_BASE, Manifest, packsToFetch, validateOnlinePackWithRollback } from "./core/lawOnline";
import { applyUpdates, emptyLibrary, LawLibrary } from "./core/lawSync";
import { recordDiagnosticEvents, withClientRecovery } from "./diagnosticSink";
import { PACK_KEY, PackInfo, packsFor, seedLawPack } from "./lawPack";
import { loadProfile } from "./profile";
import { K, readKey, writeKey } from "./store";

const STATE_KEY = "law_online";
type OnlineState = { checkedAt: string | null; lastResult?: string };

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    // No custom headers: they force a CORS preflight that raw.githubusercontent.com refuses (web build). The ?t= query already skips caches.
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

let running: Promise<{ added: number; changed: number; packs: number } | null> | null = null;

/**
 * Checks the published law packs (at most every 12 hours unless `force`) and installs any that are newer
 * than the ones on this phone. New versions keep the old ones, so the Law screen shows what changed and
 * the version in force on an incident date. Fails quietly when offline; the bundled packs keep working.
 */
export function updateLawOnline(force = false) {
  running ??= (async () => {
    try {
      await seedLawPack();
      const state = await readKey<OnlineState>(STATE_KEY, { checkedAt: null });
      if (!force && state.checkedAt && Date.now() - Date.parse(state.checkedAt) < CHECK_EVERY_MS) return null;
      const profile = await loadProfile();
      const manifestRes = await withClientRecovery({
        subsystem: "pack_sync",
        action: "fetch_manifest",
        run: () => getJson(`${LAW_DATA_BASE}manifest.json?t=${Date.now()}`, 15_000),
      });
      if (!manifestRes.ok || !isManifest(manifestRes.value)) throw new Error("Unexpected manifest");
      const manifest = manifestRes.value;
      const info = await readKey<PackInfo | null>(PACK_KEY, null);
      const installed = Object.fromEntries((info?.packs ?? []).map((p) => [p.id, p.builtAt]));
      const want = packsFor(profile?.jurisdictions ?? []).map((p) => p.id);
      const ids = packsToFetch(manifest as Manifest, want, installed);
      let added = 0, changed = 0, packs = 0;
      const changedKeys: string[] = [];
      for (const id of ids) {
        const entry = (manifest as Manifest).packs[id];
        const fetched = await withClientRecovery({
          subsystem: "pack_sync",
          action: `fetch_pack_${id}`,
          run: () => getJson(LAW_DATA_BASE + entry.path, 120_000),
        });
        if (!fetched.ok) continue;
        const checked = validateOnlinePackWithRollback({ pack: fetched.value, id, entry, events: [] });
        await recordDiagnosticEvents(checked.events);
        if (!checked.valid || !checked.pack) continue;
        const pack = checked.pack;
        // Read the library fresh for each pack: the officer may have marked changes reviewed meanwhile.
        const lib = await readKey<LawLibrary>(K.lawLibrary, emptyLibrary(profile?.jurisdictions ?? []));
        const res = applyUpdates(lib, pack.versions);
        await writeKey(K.lawLibrary, res.library);
        added += res.added.length; changed += res.changed.length; packs++;
        changedKeys.push(...res.changed);
        const cur = await readKey<PackInfo | null>(PACK_KEY, null);
        const jurisdictions = new Set(pack.sources.map((s) => s.jurisdiction));
        const list = [...(cur?.packs ?? []).filter((p) => p.id !== id), { ...cur?.packs?.find((p) => p.id === id), id, name: cur?.packs?.find((p) => p.id === id)?.name ?? id, builtAt: pack.built_at, publisher: pack.publisher ?? "" }];
        await writeKey<PackInfo>(PACK_KEY, {
          builtAt: list.map((p) => p.builtAt).sort().pop() ?? "",
          sources: [...(cur?.sources ?? []).filter((s) => !jurisdictions.has(s.jurisdiction)), ...pack.sources],
          packs: list,
        });
      }
      await writeKey<OnlineState>(STATE_KEY, { checkedAt: new Date().toISOString(), lastResult: packs ? `${changed} changed, ${added} new` : "up to date" });
      const s = { ...DEFAULT_SETTINGS, ...(await readKey<Partial<Settings>>(K.settings, {})) };
      if (changedKeys.length && s.notificationsOn) {
        await Notifications.scheduleNotificationAsync({
          content: { title: `${changedKeys.length} law change${changedKeys.length > 1 ? "s" : ""} in your state`, body: changedKeys.slice(0, 3).map((k) => k.split("|")[1]).join(", ") + " — tap to review in Law Lookup." },
          trigger: null,
        }).catch(() => undefined);
      }
      return { added, changed, packs };
    } catch {
      return null;
    } finally {
      running = null;
    }
  })();
  return running;
}

export const lastOnlineCheck = () => readKey<OnlineState>(STATE_KEY, { checkedAt: null });
