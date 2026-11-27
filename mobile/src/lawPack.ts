/**
 * Built-in law pack: official U.S. Code text (federal crimes, Controlled Substances Act,
 * UCMJ) downloaded from uscode.house.gov when the app was built. Loaded into the phone's
 * law library on first launch so Law Lookup works offline with no server. A newer pack
 * (new app build) or server updates add new versions; nothing is overwritten.
 */
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { applyUpdates, emptyLibrary, LawLibrary, LawVersion } from "./core/lawSync";
import { loadProfile } from "./profile";
import { K, readKey, writeKey } from "./store";

export type PackInfo = { builtAt: string; sources: { jurisdiction: string; title: string; sections: number; release_point: string }[] };
type Pack = { built_at: string | null; sources: PackInfo["sources"]; versions: LawVersion[] };
export const PACK_KEY = "law_pack_info";

let running: Promise<void> | null = null;

export function seedLawPack(): Promise<void> {
  running ??= (async () => {
    try {
      const asset = Asset.fromModule(require("../assets/law/us-code.lawpack"));
      await asset.downloadAsync();
      if (!asset.localUri) return;
      const pack = JSON.parse(await new File(asset.localUri).text()) as Pack;
      if (!pack.built_at || !pack.versions.length) return;
      const info = await readKey<PackInfo | null>(PACK_KEY, null);
      if (info?.builtAt === pack.built_at) return; // already loaded this pack
      const profile = await loadProfile();
      const lib = await readKey<LawLibrary>(K.lawLibrary, emptyLibrary(profile?.jurisdictions ?? []));
      // Pack versions are keyed by (jurisdiction, citation, version); re-loading a newer pack adds versions, never deletes.
      const { library } = applyUpdates(lib, pack.versions, lib.lastSync ?? undefined);
      await writeKey(K.lawLibrary, { ...library, lastSync: lib.lastSync });
      await writeKey<PackInfo>(PACK_KEY, { builtAt: pack.built_at, sources: pack.sources });
    } catch {
      /* no pack in this build — Law Lookup explains */
    } finally {
      running = null;
    }
  })();
  return running;
}
