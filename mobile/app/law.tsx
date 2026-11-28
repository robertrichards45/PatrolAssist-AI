import { Stack } from "expo-router";
import { useState } from "react";
import { Alert, Linking } from "react-native";
import { api } from "../src/api";
import { recordActivity } from "../src/activity";
import { useAgency } from "../src/context";
import { applyUpdates, emptyLibrary, LawEntry, LawLibrary, searchLocal, staleDays, UserReference, versionOn } from "../src/core/lawSync";
import { JURISDICTIONS } from "../src/jurisdictions";
import { K, uid, useStored } from "../src/store";
import { PACK_KEY, PackInfo, seedLawPack } from "../src/lawPack";
import { Button, Card, Chips, Empty, Field, H, Item, P, Row, Screen, TwoPane, useLayout } from "../src/ui";

const TABS = ["Search", "Changes", "My references"] as const;
const jName = (code: string) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code;

/** "Built-in official text: U.S. Code — Title 18, Title 21, Title 10 (release 119-142). Texas — Penal Code, … (as of 2026-11-12)." */
function packLines(pack: PackInfo): string {
  const by = new Map<string, PackInfo["sources"]>();
  for (const s of pack.sources) { const g = s.jurisdiction === "US-MIL" ? "US-FED" : s.jurisdiction; by.set(g, [...(by.get(g) ?? []), s]); }
  const parts = [...by.entries()].map(([j, ss]) => {
    const name = j === "US-FED" ? "U.S. Code" : jName(j);
    const latest = ss.map((s) => s.release_point).sort().pop() ?? "—";
    const when = j === "US-FED" ? `release ${latest}` : latest.startsWith("TLC ") ? `as of ${latest.slice(4)}` : latest; // "2026 Florida Statutes", "through S.L. 2026-40"
    return `${name}: ${ss.map((s) => s.title.split(" — ")[0]).join(", ")} (${when})`;
  });
  return `Built-in official text — ${parts.join(". ")}. Packaged ${pack.builtAt.slice(0, 10)}.`;
}

export default function Law() {
  const { profile } = useAgency();
  // Federal law applies everywhere in the U.S., so it's always searchable.
  const juris = [...new Set([...(profile?.jurisdictions ?? []), "US-FED"])];
  const [lib, setLib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary(juris));
  const [refs, setRefs] = useStored<UserReference[]>(K.userRefs, []);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Search");
  const { wide } = useLayout();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<LawEntry | null>(null);
  const [asOf, setAsOf] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [draft, setDraft] = useState({ jurisdiction: juris[0] ?? "", citation: "", title: "", notes: "", sourceUrl: "" });
  const stale = staleDays(lib);
  const [pack] = useStored<PackInfo | null>(PACK_KEY, null);
  const count = Object.values(lib.entries).filter((e) => juris.includes(e.current.jurisdiction)).length;
  const missing = juris.filter((j) => !Object.values(lib.entries).some((e) => e.current.jurisdiction === j));
  const results = q.trim() ? searchLocal(lib, q, juris) : [];
  const myHits = q.trim() ? refs.filter((r) => `${r.citation} ${r.title} ${r.notes}`.toLowerCase().includes(q.toLowerCase())) : [];
  const changes = Object.values(lib.entries).filter((e) => e.changedAt).sort((a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? ""));

  async function sync() {
    setSyncing(true);
    try {
      const res = await api.lawChanges(juris, lib.lastSync);
      const { library, added, changed } = applyUpdates({ ...lib, jurisdictions: juris }, res.versions, res.server_time);
      setLib(library);
      Alert.alert("Law library updated", `${added.length} new, ${changed.length} changed.`);
    } catch (e) { Alert.alert("Couldn't update", (e as Error).message); }
    finally { setSyncing(false); }
  }

  const detail = (open: LawEntry) => {
    const v = asOf && /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? versionOn(open, asOf) : open.current;
    return (
      <>
        <Card title={`${open.current.citation} — ${open.current.title}`} body={`${jName(open.current.jurisdiction)} · ${open.current.legal_status.replace(/_/g, " ")}${open.current.effective_date ? ` · effective ${open.current.effective_date}` : ""}\nLast verified: ${open.current.verified_at?.slice(0, 10) ?? "—"}`} />
        <Field label="Law as of a date (e.g. incident date)" value={asOf} onChangeText={setAsOf} placeholder="YYYY-MM-DD" />
        {v ? <Card title={`Official text — version ${v.version}`} body={v.official_text} /> : <Card tone="warn" title="No verified version in effect on that date" />}
        {open.current.summary ? <Card title="Plain-language summary" body={open.current.summary} badge="Reviewed" /> : <P muted small>Plain-language explanation pending expert review. Rely on the official text.</P>}
        {open.history.length > 1 && <Card title="Version history" body={open.history.map((h) => `v${h.version} · ${h.legal_status.replace(/_/g, " ")} · effective ${h.effective_date ?? "—"}`).join("\n")} />}
        <Button kind="ghost" label="Open official source" onPress={() => Linking.openURL(open.current.official_source_url)} />
        {open.changedAt && !open.reviewed && <Button label="Mark change as reviewed" onPress={() => { const k = `${open.current.jurisdiction}|${open.current.citation}`; setLib({ ...lib, entries: { ...lib.entries, [k]: { ...open, reviewed: true } } }); setOpen({ ...open, reviewed: true }); }} />}
        {!wide && <Button kind="ghost" label="Back" onPress={() => setOpen(null)} />}
        <P muted small>Reference only. Not legal advice and not a determination of your enforcement authority.</P>
      </>
    );
  };

  if (open && !wide) {
    return (
      <Screen>
        <Stack.Screen options={{ title: open.current.citation }} />
        {detail(open)}
      </Screen>
    );
  }

  const list = (
    <>
      <Stack.Screen options={{ title: "Law Lookup" }} />
      <Card icon="library" tone={count === 0 ? "warn" : "accent"}
        title={count ? `${count.toLocaleString()} laws on this phone` : "No laws loaded yet"}
        body={[
          pack ? packLines(pack) : "The built-in law pack is still loading or isn't in this build.",
          lib.lastSync ? `Server updates: last checked ${stale === 0 ? "today" : `${stale} day(s) ago`}.` : "Server updates: not connected — laws update with each new app build until a server is set up.",
          missing.length ? `Not available yet for: ${missing.map(jName).join(", ")}.` : "",
        ].filter(Boolean).join("\n")}>
        <Row wrap>
          <Button small label={syncing ? "Updating…" : "Check for law updates"} disabled={syncing} onPress={sync} />
          {count === 0 && <Button small kind="ghost" label="Load built-in laws" onPress={() => seedLawPack()} />}
        </Row>
      </Card>
      <Chips options={TABS} value={tab} onChange={setTab} labels={{ Changes: `Changes${changes.filter((c) => !c.reviewed).length ? ` (${changes.filter((c) => !c.reviewed).length})` : ""}` }} />

      {tab === "Search" && (
        <>
          <Field label="Search" value={q} onChangeText={(t) => { setQ(t); }} onSubmitEditing={() => void recordActivity("law:search")} placeholder="Citation, keyword or plain words" returnKeyType="search" />
          {results.map((e) => <Item key={e.current.jurisdiction + e.current.citation} title={e.current.citation} sub={`${e.current.title} · ${jName(e.current.jurisdiction)}`} right={e.changedAt && !e.reviewed ? "Changed" : undefined} onPress={() => setOpen(e)} />)}
          {myHits.map((r) => <Item key={r.id} title={`${r.citation} (your reference)`} sub={r.title} onPress={() => setTab("My references")} />)}
          {q.trim() && !results.length && !myHits.length && <Empty text={Object.keys(lib.entries).length ? "No matches." : "No law downloaded yet — tap “Check for law updates”."} />}
        </>
      )}

      {tab === "Changes" && (changes.length === 0 ? <Empty text="No changes since you installed the library." /> : changes.map((e) => (
        <Item key={e.current.jurisdiction + e.current.citation} title={e.current.citation} sub={`${jName(e.current.jurisdiction)} · now v${e.current.version}${e.current.effective_date ? `, effective ${e.current.effective_date}` : ""}`} right={e.reviewed ? "Reviewed" : "New"} onPress={() => setOpen(e)} />
      )))}

      {tab === "My references" && (
        <>
          <P muted small>Add references your agency gives you (local ordinances, tribal code, installation regulations, policy numbers). They stay on your phone and are always labeled as your own.</P>
          {refs.map((r) => (
            <Card key={r.id} title={`${r.citation} — ${r.title}`} body={`${jName(r.jurisdiction)}\n${r.notes}`} badge="Your reference">
              {r.sourceUrl ? <Button small kind="ghost" label="Open source" onPress={() => Linking.openURL(r.sourceUrl)} /> : null}
              <Button small kind="ghost" label="Delete" onPress={() => setRefs(refs.filter((x) => x.id !== r.id))} />
            </Card>
          ))}
          <H>Add reference</H>
          <Chips options={juris} value={draft.jurisdiction} onChange={(j) => setDraft({ ...draft, jurisdiction: j })} labels={Object.fromEntries(juris.map((j) => [j, jName(j)]))} />
          <Field label="Citation" value={draft.citation} onChangeText={(v) => setDraft({ ...draft, citation: v })} />
          <Field label="Title" value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} />
          <Field label="Notes" value={draft.notes} onChangeText={(v) => setDraft({ ...draft, notes: v })} multiline />
          <Field label="Official source link" value={draft.sourceUrl} onChangeText={(v) => setDraft({ ...draft, sourceUrl: v })} autoCapitalize="none" keyboardType="url" />
          <Button label="Save reference" disabled={!draft.citation.trim() || !draft.jurisdiction} onPress={() => { setRefs([{ id: uid(), addedAt: new Date().toISOString(), ...draft }, ...refs]); setDraft({ ...draft, citation: "", title: "", notes: "", sourceUrl: "" }); }} />
        </>
      )}
    </>
  );

  // Unfolded / tablet: search and lists on the left, the selected law's official text on the right.
  if (wide) return <TwoPane left={list} right={open ? detail(open) : <Card title="Select a law" body="Search or pick a change on the left. The official text, version history and law-as-of-date appear here." />} />;
  return <Screen>{list}</Screen>;
}
