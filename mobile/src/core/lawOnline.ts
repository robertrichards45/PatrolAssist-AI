/**
 * Automatic law updates without an agency server. A scheduled job re-downloads every pack from the
 * official publishers twice a week and publishes it with a manifest (see .github/workflows/law-update.yml).
 * The phone reads the manifest and installs only the packs it uses that are newer than what it has.
 */
import type { LawVersion } from "./lawSync";

export const LAW_DATA_BASE = "https://raw.githubusercontent.com/robertrichards45/PatrolAssist-AI/law-data/";
export const CHECK_EVERY_MS = 12 * 3600_000;

export type ManifestEntry = { built_at: string; versions: number; bytes: number; publisher: string; path: string };
export type Manifest = { format: number; updated: string; packs: Record<string, ManifestEntry> };
export type OnlinePack = { pack: string; built_at: string; publisher?: string; sources: { jurisdiction: string; title: string; sections: number; release_point: string }[]; versions: LawVersion[] };

export function isManifest(m: unknown): m is Manifest {
  const x = m as Manifest;
  return !!x && x.format === 1 && typeof x.packs === "object" && x.packs !== null;
}

/** Packs to download: ones this phone uses whose published build is newer than the one installed. */
export function packsToFetch(manifest: Manifest, want: string[], installed: Record<string, string | undefined>): string[] {
  return want.filter((id) => {
    const m = manifest.packs[id];
    return !!m && (!installed[id] || m.built_at > installed[id]!);
  });
}

/** A downloaded pack is used only if it is complete and is the build the manifest describes. */
export function packIsValid(p: unknown, id: string, entry: ManifestEntry): p is OnlinePack {
  const x = p as OnlinePack;
  return !!x && x.pack === id && x.built_at === entry.built_at && Array.isArray(x.versions) && x.versions.length === entry.versions &&
    x.versions.every((v) => v && typeof v.citation === "string" && typeof v.jurisdiction === "string" && typeof v.version === "number" && typeof v.official_text === "string");
}
