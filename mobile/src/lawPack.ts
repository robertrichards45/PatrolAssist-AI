/**
 * Built-in law packs: official statute text downloaded from each publisher when the
 * app was built, loaded into the phone's law library so Law Lookup works offline with
 * no server.
 *
 *  - U.S. Code (federal crimes, Controlled Substances Act, UCMJ) — always loaded.
 *  - State packs (Texas, Florida, North Carolina, Washington, ...) — loaded only when the officer's profile includes
 *    that state, so nobody carries 50 states of law they don't use.
 *
 * A newer pack (new app build) or server updates add new versions; nothing is overwritten.
 */
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { applyUpdates, emptyLibrary, LawLibrary, LawVersion } from "./core/lawSync";
import { loadProfile } from "./profile";
import { K, readKey, writeKey } from "./store";

type Source = { jurisdiction: string; title: string; sections: number; release_point: string };
export type PackInfo = { builtAt: string; sources: Source[]; packs?: { id: string; name: string; builtAt: string; publisher: string; hash?: string }[] };
type Pack = { built_at: string | null; publisher?: string; sources: Source[]; versions: LawVersion[] };
export const PACK_KEY = "law_pack_info";

/** Every pack shipped in the app. `always` packs load for everyone; others when the profile includes a listed jurisdiction. */
const PACKS: { id: string; name: string; jurisdictions: string[]; always?: boolean; module: () => number }[] = [
  { id: "us-code", name: "U.S. Code", jurisdictions: ["US-FED", "US-MIL"], always: true, module: () => require("../assets/law/us-code.lawpack") },
  { id: "tx", name: "Texas statutes", jurisdictions: ["US-TX"], module: () => require("../assets/law/tx.lawpack") },
  { id: "fl", name: "Florida Statutes", jurisdictions: ["US-FL"], module: () => require("../assets/law/fl.lawpack") },
  { id: "nc", name: "North Carolina General Statutes", jurisdictions: ["US-NC"], module: () => require("../assets/law/nc.lawpack") },
  { id: "wa", name: "Revised Code of Washington", jurisdictions: ["US-WA"], module: () => require("../assets/law/wa.lawpack") },
  { id: "va", name: "Code of Virginia", jurisdictions: ["US-VA"], module: () => require("../assets/law/va.lawpack") },
  { id: "az", name: "Arizona Revised Statutes", jurisdictions: ["US-AZ"], module: () => require("../assets/law/az.lawpack") },
  { id: "mn", name: "Minnesota Statutes", jurisdictions: ["US-MN"], module: () => require("../assets/law/mn.lawpack") },
  { id: "wi", name: "Wisconsin Statutes", jurisdictions: ["US-WI"], module: () => require("../assets/law/wi.lawpack") },
  { id: "mi", name: "Michigan Compiled Laws", jurisdictions: ["US-MI"], module: () => require("../assets/law/mi.lawpack") },
  { id: "mo", name: "Revised Statutes of Missouri", jurisdictions: ["US-MO"], module: () => require("../assets/law/mo.lawpack") },
  { id: "pa", name: "Pennsylvania Consolidated Statutes", jurisdictions: ["US-PA"], module: () => require("../assets/law/pa.lawpack") },
  { id: "co", name: "Colorado Revised Statutes", jurisdictions: ["US-CO"], module: () => require("../assets/law/co.lawpack") },
  { id: "oh", name: "Ohio Revised Code", jurisdictions: ["US-OH"], module: () => require("../assets/law/oh.lawpack") },
  { id: "ga", name: "Official Code of Georgia", jurisdictions: ["US-GA"], module: () => require("../assets/law/ga.lawpack") },
  { id: "ca", name: "California codes", jurisdictions: ["US-CA"], module: () => require("../assets/law/ca.lawpack") },
];

/** Which packs this profile should have. Exported for tests. */
export function packsFor(profileJurisdictions: string[]) {
  return PACKS.filter((p) => p.always || p.jurisdictions.some((j) => profileJurisdictions.includes(j)));
}
export const STATES_WITH_PACKS = PACKS.filter((p) => !p.always).flatMap((p) => p.jurisdictions);

let running: Promise<void> | null = null;

export function seedLawPack(): Promise<void> {
  running ??= (async () => {
    try {
      const profile = await loadProfile();
      const info = await readKey<PackInfo | null>(PACK_KEY, null);
      const loaded = new Map((info?.packs ?? []).map((p) => [p.id, p]));
      let lib = await readKey<LawLibrary>(K.lawLibrary, emptyLibrary(profile?.jurisdictions ?? []));
      let sources: Source[] = info?.packs ? info.sources : [];
      let changed = false;
      // Jurisdictions actually present in the library: if a pack is recorded as loaded but its laws are gone
      // (storage cleared, file lost), load it again.
      const present = new Set<string>();
      for (const e of Object.values(lib.entries)) present.add(e.current.jurisdiction);
      for (const def of packsFor(profile?.jurisdictions ?? [])) {
        try {
          const asset = Asset.fromModule(def.module());
          const prev = loaded.get(def.id);
          const intact = def.jurisdictions.some((j) => present.has(j));
          // Same file as last time and its laws are still here: skip reading and parsing several MB on every launch.
          if (prev?.hash && asset.hash && prev.hash === asset.hash && intact) continue;
          await asset.downloadAsync();
          if (!asset.localUri && Platform.OS !== "web") continue;
          const raw = Platform.OS === "web" ? await (await fetch(asset.uri)).text() : await new File(asset.localUri!).text();
          const pack = JSON.parse(raw) as Pack;
          if (!pack.built_at || !pack.versions.length) continue;
          if (prev?.builtAt && prev.builtAt >= pack.built_at && intact) { // already have this build (or a newer one from an online update); remember its file hash
            if (asset.hash && prev.hash !== asset.hash) { loaded.set(def.id, { ...prev, hash: asset.hash }); changed = true; }
            continue;
          }
          // Versions are keyed by (jurisdiction, citation, version); a newer pack adds versions, never deletes.
          lib = { ...applyUpdates(lib, pack.versions, lib.lastSync ?? undefined).library, lastSync: lib.lastSync };
          sources = [...sources.filter((s) => !def.jurisdictions.includes(s.jurisdiction)), ...pack.sources];
          // An online update may already have installed a newer build of this pack; remember the newer date.
          loaded.set(def.id, { id: def.id, name: def.name, builtAt: prev?.builtAt && prev.builtAt > pack.built_at ? prev.builtAt : pack.built_at, publisher: pack.publisher ?? "", hash: asset.hash ?? undefined });
          changed = true;
        } catch {
          /* this pack isn't in this build — skip it */
        }
      }
      if (!changed) return;
      await writeKey(K.lawLibrary, lib);
      const packs = [...loaded.values()];
      await writeKey<PackInfo>(PACK_KEY, { builtAt: packs.map((p) => p.builtAt).sort().pop() ?? "", sources, packs });
    } catch {
      /* Law Lookup explains when nothing is loaded */
    } finally {
      running = null;
    }
  })();
  return running;
}
