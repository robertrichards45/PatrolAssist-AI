import { AgencyPack, packForAgencyType } from "./core/agency";
import { DEFAULT_SETTINGS, Settings } from "./api";
import { useProfile } from "./profile";
import { K, useStored } from "./store";

/** The officer's agency pack: an imported department pack if present, else the built-in pack for their agency type. */
export function useAgency() {
  const { profile } = useProfile();
  const [imported, setImported] = useStored<AgencyPack | null>(K.pack, null);
  const pack = imported ?? packForAgencyType(profile?.agencyType ?? "Other law enforcement");
  return { profile, pack, imported, setImported };
}

export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const [s, set] = useStored<Partial<Settings>>(K.settings, {});
  return [{ ...DEFAULT_SETTINGS, ...s }, (p) => set((prev) => ({ ...prev, ...p }))];
}
