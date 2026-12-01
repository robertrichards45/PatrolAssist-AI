import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, RefreshControl, ScrollView, View } from "react-native";
import { api, OfflineError } from "../../src/api";
import { useAgency } from "../../src/context";
import { emptyLibrary, LawLibrary } from "../../src/core/lawSync";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { K, useStored } from "../../src/store";
import { usePalette } from "../../src/theme";
import { Button, Card, Chips, Empty, Status, Glow } from "../../src/ui";

type Update = Awaited<ReturnType<typeof api.updates>>["updates"][number];
const CATS = ["All", "Legal update", "Court decision", "Training", "Certification", "Forms", "Standards", "App"] as const;
const jName = (c: string) => JURISDICTIONS.find((j) => j.code === c)?.name ?? c;

export default function Updates() {
  const c = usePalette();
  const { profile } = useAgency();
  const juris = profile?.jurisdictions ?? [];
  const [lib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary(juris));
  const [cached, setCached] = useStored<Update[]>("updates_cache", []);
  const [reviewed, setReviewed] = useStored<number[]>("updates_reviewed", []);
  const [cat, setCat] = useState<(typeof CATS)[number]>("All");
  const [err, setErr] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(false);
  const lawChanges = Object.values(lib.entries).filter((e) => e.changedAt && !e.reviewed);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try { setCached((await api.updates(juris)).updates); setOffline(false); }
    catch (e) { if (e instanceof OfflineError) setOffline(true); else setErr((e as Error).message); }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [juris.join(",")]);
  useEffect(() => { void load(); }, [load]);

  const shown = cached.filter((u) => cat === "All" || u.category === cat);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Glow />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Status text={offline ? `Law updates arrive with each app release · ${juris.map(jName).join(", ")}` : `Live for ${juris.map(jName).join(", ") || "your jurisdictions"} · pull down to refresh`} tone={offline ? undefined : "success"} />
      {lawChanges.length > 0 && <Card tone="warn" title={`${lawChanges.length} law change(s) in your library`} body={lawChanges.slice(0, 5).map((e) => `${e.current.citation}, now version ${e.current.version}`).join("\n")}><Button small label="Review in Law Lookup" onPress={() => router.push("/law")} /></Card>}
      {err && <Card tone="danger" icon="cloud-offline-outline" title="Couldn't refresh" body={`${err} Pull down to try again.`} />}
      {cached.length > 0 && <Chips scroll options={CATS} value={cat} onChange={setCat} />}
      {shown.length === 0 ? <Empty icon="checkmark-done-outline" title="You’re up to date" text={offline ? "New law arrives with app updates. When your agency connects a server, changes show up here the day they’re published." : "Law changes, court decisions and training notices for your jurisdictions show up here."} /> : shown.map((u) => (
        <Card key={u.id} title={u.headline} badge={reviewed.includes(u.id) ? "Reviewed" : u.verification}
          body={`${u.category} · ${jName(u.jurisdiction)} · published ${u.published_at.slice(0, 10)}${u.effective_date ? ` · effective ${u.effective_date}` : ""}\n\n${u.summary}`}>
          <Button small kind="ghost" label="Official source" onPress={() => Linking.openURL(u.source_url)} />
          {!reviewed.includes(u.id) && <Button small kind="ghost" label="Mark reviewed" onPress={() => setReviewed([...reviewed, u.id])} />}
        </Card>
      ))}
    </ScrollView>
    </View>
  );
}
