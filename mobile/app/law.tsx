import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { api } from "../src/api";
import { recordActivity } from "../src/activity";
import { useAgency } from "../src/context";
import { applyUpdates, emptyLibrary, LawEntry, LawLibrary, searchLocal, UserReference, versionOn } from "../src/core/lawSync";
import { JURISDICTIONS } from "../src/jurisdictions";
import { K, readKey, uid, useStored } from "../src/store";
import { PACK_KEY, PackInfo, seedLawPack } from "../src/lawPack";
import { lastOnlineCheck, updateLawOnline } from "../src/lawOnlineUpdate";
import { Button, Card, Chips, Empty, Field, Group, GroupRow, H, Icon, Item, P, Row, Screen, Segmented, Status, tap, Text, TwoPane, useLayout } from "../src/ui";
import { elevation, FONTS, RADIUS, usePalette } from "../src/theme";
import { LawHero, MiniAction } from "../src/premium";
import { lawParagraphs } from "../src/core/lawText";
import { countLookup } from "../src/shift";

const SIZES = [15, 16.5, 18.5, 21] as const;

const TABS = ["Search", "Changes", "My references"] as const;
const jName = (code: string) => code === "US-FED" ? "Federal" : code === "US-MIL" ? "Military (UCMJ)" : JURISDICTIONS.find((j) => j.code === code)?.name ?? code;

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
  return `Official text. ${parts.join(". ")}. Downloaded ${pack.builtAt.slice(0, 10)}.`;
}

/** Common searches, in each state's own statute wording so the first tap lands on the right law. */
const SUGGEST: Record<string, string[]> = {
  "US-TX": ["dwi", "assault", "evading arrest", "resisting arrest", "possession of marihuana", "theft", "criminal trespass", "terroristic threat", "unlawful carry", "violation of protective order"],
  "US-FL": ["dui", "battery", "resisting officer", "possession of cannabis", "theft", "trespass", "carrying concealed weapon", "domestic violence", "fleeing or attempting to elude", "arrest without warrant"],
  "US-NC": ["impaired driving", "assault on a female", "resist delay obstruct", "possession of marijuana", "larceny", "trespass", "carrying concealed weapon", "domestic violence protective order", "speeding", "arrest without warrant"],
  "US-WA": ["dui", "assault", "obstructing", "resisting arrest", "theft", "criminal trespass", "malicious mischief", "protection order violation", "eluding", "arrest without warrant"],
  "US-VA": ["dwi", "assault and battery", "obstruction of justice", "reckless driving", "larceny", "trespass", "concealed weapon", "protective order", "eluding police", "possession of marijuana"],
  "US-AZ": ["dui", "extreme dui", "assault", "aggravated assault", "resisting arrest", "shoplifting", "criminal trespass", "domestic violence", "unlawful flight", "refusing to provide name"],
  "US-MN": ["dwi", "domestic assault", "fifth degree assault", "obstructing legal process", "theft", "trespass", "disorderly conduct", "ofp violation", "driving after revocation", "fleeing a peace officer"],
  "US-WI": ["owi", "battery", "disorderly conduct", "resisting or obstructing an officer", "retail theft", "trespass to land", "domestic abuse arrest", "operating while suspended", "fleeing an officer", "underage drinking"],
  "US-MI": ["owi", "assault and battery", "domestic assault", "resisting and obstructing", "retail fraud", "home invasion", "fleeing and eluding", "ppo", "dwls", "minor in possession"],
  "US-MO": ["dwi", "fourth degree assault", "domestic assault", "resisting arrest", "stealing", "trespass", "peace disturbance", "order of protection", "driving while revoked", "unlawful use of weapons"],
  "US-PA": ["dui", "simple assault", "harassment", "disorderly conduct", "resisting arrest", "retail theft", "criminal trespass", "pfa violation", "fleeing or eluding", "public drunkenness"],
  "US-CO": ["dui", "third degree assault", "menacing", "harassment", "resisting arrest", "theft", "criminal trespass", "protection order", "eluding", "driving under restraint"],
  "US-OH": ["ovi", "assault", "domestic violence", "resisting arrest", "obstructing official business", "theft", "criminal trespass", "drug possession", "failure to comply", "concealed weapon"],
  default: ["dui", "assault", "resisting arrest", "possession", "theft", "trespass", "arrest without warrant", "protective order", "weapons", "speeding"],
};

const STATUS_TONE = { in_effect: "success", repealed: "danger", superseded: "danger", enjoined: "danger", introduced: "warn" } as const;
const STATUS_TEXT: Record<string, string> = { in_effect: "In effect", enjoined: "Held unconstitutional" };

export default function Law() {
  const c = usePalette();
  const { profile } = useAgency();
  const [about, setAbout] = useState(false);
  // Opened from a link or notification before the tabs loaded? Load the built-in laws here too (no-op if already loaded).
  useEffect(() => { void seedLawPack(); }, []);
  // Deep link from the Assistant or a notification: /law?cite=<jurisdiction>|<citation>
  const { cite } = useLocalSearchParams<{ cite?: string }>();
  // Federal law applies everywhere in the U.S., so it's always searchable.
  const juris = [...new Set([...(profile?.jurisdictions ?? []), "US-FED"])];
  const [lib, setLib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary(juris));
  const [refs, setRefs] = useStored<UserReference[]>(K.userRefs, []);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Search");
  const { wide } = useLayout();
  const [q, setQ] = useState("");
  const [open, setOpenRaw] = useState<LawEntry | null>(null);
  // Opening a section counts as a lookup on the duty card; closing it doesn't.
  const setOpen = (e: LawEntry | null) => { if (e && e !== open) void countLookup(); setOpenRaw(e); };
  const [asOf, setAsOf] = useState("");
  const [size, setSize] = useStored<number>(K.lawTextSize, 1);
  const [syncing, setSyncing] = useState(false);
  const [draft, setDraft] = useState({ jurisdiction: juris[0] ?? "", citation: "", title: "", notes: "", sourceUrl: "" });
  const [online, setOnline] = useState<{ checkedAt: string | null; lastResult?: string } | null>(null);
  useEffect(() => { void lastOnlineCheck().then(setOnline); }, [about]);
  const onlineChecked = online?.checkedAt ? (() => { const d = Math.floor((Date.now() - Date.parse(online.checkedAt!)) / 86400000); return d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; })() : null;
  useEffect(() => {
    if (cite && lib.entries[cite] && open?.current.citation !== lib.entries[cite].current.citation) setOpen(lib.entries[cite]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cite, lib]);
  const [pack] = useStored<PackInfo | null>(PACK_KEY, null);
  const count = Object.values(lib.entries).filter((e) => juris.includes(e.current.jurisdiction)).length;
  const missing = juris.filter((j) => !Object.values(lib.entries).some((e) => e.current.jurisdiction === j));
  const results = q.trim() ? searchLocal(lib, q, juris) : [];
  const myHits = q.trim() ? refs.filter((r) => `${r.citation} ${r.title} ${r.notes}`.toLowerCase().includes(q.toLowerCase())) : [];
  const changes = Object.values(lib.entries).filter((e) => e.changedAt).sort((a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? ""));

  async function sync() {
    setSyncing(true);
    try {
      // Official packs republished from each legislature's site, twice a week.
      const online = await updateLawOnline(true);
      let msg = online ? (online.packs ? `${online.changed} changed, ${online.added} new.` : "Your laws are up to date.") : "";
      const settings = await readKey<{ serverUrl?: string }>(K.settings, {});
      if (settings.serverUrl) { // an agency server, if connected, can add its own verified updates
        const res = await api.lawChanges(juris, lib.lastSync);
        const cur = await readKey<LawLibrary>(K.lawLibrary, lib);
        const { library, added, changed } = applyUpdates({ ...cur, jurisdictions: juris }, res.versions, res.server_time);
        setLib(library);
        msg = `${msg} Agency server: ${changed.length} changed, ${added.length} new.`.trim();
      }
      setOnline(await lastOnlineCheck());
      Alert.alert(online || settings.serverUrl ? "Law library checked" : "Couldn't check for updates", msg || "No connection. Your built-in laws still work offline; try again when you have signal.");
    } catch (e) { Alert.alert("Couldn't update", (e as Error).message); }
    finally { setSyncing(false); }
  }

  const fs = SIZES[Math.max(0, Math.min(SIZES.length - 1, size))];
  const detail = (open: LawEntry) => {
    const v = asOf && /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? versionOn(open, asOf) : open.current;
    const st = open.current.legal_status as keyof typeof STATUS_TONE;
    return (
      <>
        <LawHero title={open.current.title || open.current.citation} citation={open.current.citation}
          status={STATUS_TEXT[open.current.legal_status] ?? open.current.legal_status.replace(/_/g, " ")}
          statusTone={st === "in_effect" ? "success" : (STATUS_TONE[st] as "warn" | "danger" | undefined) ?? "warn"}
          place={jName(open.current.jurisdiction)} effective={open.current.effective_date ?? undefined} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <MiniAction label="Ask about this law" icon="sparkles" hue="violet" onPress={() => router.push({ pathname: "/assistant", params: { q: `Explain ${open.current.citation} (${open.current.title}) in plain words. When does it apply on patrol?` } })} />
          <MiniAction label="Official source" icon="open-outline" hue="blue" onPress={() => Linking.openURL(open.current.official_source_url)} />
        </View>
        {v ? (
          <View style={[{ backgroundColor: c.card, borderRadius: RADIUS.panel, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 18, gap: 10 }, elevation(c)]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ color: c.muted, fontSize: 13, flexShrink: 1 }}>Official text{open.history.length > 1 ? `, version ${v.version}` : ""}</Text>
              <View style={{ flexDirection: "row", gap: 4 }}>
                {([["Smaller text", -1, 13], ["Larger text", 1, 18]] as const).map(([label, d, fs]) => {
                  const off = d < 0 ? size === 0 : size === SIZES.length - 1;
                  return (
                    <Pressable key={label} disabled={off} onPress={() => { tap(); setSize(size + d); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
                      style={({ pressed }) => ({ width: 40, height: 34, borderRadius: RADIUS.plate, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.cardAlt : c.bg, opacity: off ? 0.35 : 1 })}>
                      <Text condensed style={{ color: c.text, fontSize: fs, fontWeight: "600" }}>A</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: fs * 0.55 }}>
              {lawParagraphs(v.official_text).map((p, i) => (
                <Text key={i} selectable style={{ color: c.text, fontSize: fs, lineHeight: Math.round(fs * 1.55), paddingLeft: Math.min(p.level, 3) * 14 }}>
                  {p.marker ? <Text condensed style={{ color: c.accentText, fontWeight: "600", fontSize: fs + 1 }}>{p.marker}{"  "}</Text> : null}
                  {p.body}
                </Text>
              ))}
            </View>
          </View>
        ) : <Card tone="warn" title="No version in effect on that date" body="This library has no verified text for that date. Check the official source." />}
        <Field label="Read the law as of a date" hint="Use the incident date to see the version that applied then." value={asOf} onChangeText={setAsOf} placeholder="YYYY-MM-DD" />
        {open.current.summary ? <Card title="Plain-language summary" body={open.current.summary} badge="Reviewed" /> : null}
        {open.history.length > 1 && (
          <Group title="Version history" inset={14}>
            {[...open.history].reverse().map((h) => (
              <GroupRow key={h.version} title={`Version ${h.version}`} sub={`${STATUS_TEXT[h.legal_status] ?? h.legal_status.replace(/_/g, " ")}, effective ${h.effective_date ?? "date not set"}`}
                selected={v?.version === h.version} onPress={h.effective_date ? () => setAsOf(h.effective_date!) : undefined} />
            ))}
          </Group>
        )}
        <Row wrap>
          {open.changedAt && !open.reviewed && <Button small label="Mark change as reviewed" onPress={() => { const k = `${open.current.jurisdiction}|${open.current.citation}`; setLib({ ...lib, entries: { ...lib.entries, [k]: { ...open, reviewed: true } } }); setOpenRaw({ ...open, reviewed: true }); }} />}
        </Row>
        <P muted small>Reference only. Not legal advice and not a ruling on your enforcement authority. Verified {open.current.verified_at?.slice(0, 10) ?? "at packaging"}.</P>
      </>
    );
  };

  if (open && !wide) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Law Lookup" }} />
        <Pressable onPress={() => { tap(); setOpen(null); }} accessibilityRole="button" accessibilityLabel="Back to results" hitSlop={10} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
          <Icon name="chevron-back" size={18} color={c.accentText} />
          <Text style={{ color: c.accentText, fontSize: 15, fontWeight: "600" }}>{q.trim() ? "Results" : "Back"}</Text>
        </Pressable>
        {detail(open)}
      </Screen>
    );
  }

  const list = (
    <>
      <Stack.Screen options={{ title: "Law Lookup" }} />
      <Field label="Search the law" value={q} onChangeText={(t) => { setQ(t); if (tab !== "Search") setTab("Search"); }} onSubmitEditing={() => void recordActivity("law:search")} placeholder="Citation, keyword or plain words" returnKeyType="search" autoCorrect={false} />
      <Pressable onPress={() => { tap(); setAbout(!about); }} accessibilityRole="button" accessibilityState={{ expanded: about }} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 2 }}>
        <Status text={count ? `${count.toLocaleString()} sections on this phone` : "Loading the law library"} tone={count ? "success" : "warn"} />
        <Text style={{ color: c.muted, fontSize: 12.5, flex: 1 }} numberOfLines={1}>{juris.filter((j) => !missing.includes(j)).map(jName).join(", ")}</Text>
        <Icon name={about ? "chevron-up" : "information-circle-outline"} size={18} color={c.muted} />
      </Pressable>
      {about && (
        <Card title="About this library" body={[
          pack ? packLines(pack) : "The built-in law pack is still loading.",
          onlineChecked ? `Laws update automatically from the official publishers. Last checked ${onlineChecked}${online?.lastResult ? ` (${online.lastResult})` : ""}.` : "Laws update automatically from the official publishers whenever the phone is online.",
          count && missing.length ? `No built-in law yet for ${missing.map(jName).join(", ")}. Add your own references under My references.` : "",
        ].filter(Boolean).join("\n\n")}>
          <Row wrap>
            <Button small label={syncing ? "Checking" : "Check for updates"} disabled={syncing} onPress={sync} />
            {count === 0 && <Button small kind="ghost" label="Load built-in laws" onPress={() => seedLawPack()} />}
          </Row>
        </Card>
      )}
      <Segmented options={TABS} value={tab} onChange={setTab} labels={{ Changes: `Changes${changes.filter((c) => !c.reviewed).length ? ` (${changes.filter((c) => !c.reviewed).length})` : ""}` }} />

      {tab === "Search" && (
        <>
          {results.length + myHits.length > 0 ? (
            <Group inset={14}>
              {results.map((e) => <GroupRow key={e.current.jurisdiction + e.current.citation} titleLines={2} title={e.current.title || e.current.citation} sub={`${e.current.citation}${juris.length > 2 ? ` · ${jName(e.current.jurisdiction)}` : ""}`} value={e.changedAt && !e.reviewed ? "Changed" : undefined} onPress={() => setOpen(e)} />)}
              {myHits.map((r) => <GroupRow key={r.id} icon="bookmark-outline" title={r.title || r.citation} sub={`${r.citation} · your reference`} onPress={() => setTab("My references")} />)}
            </Group>
          ) : null}
          {!q.trim() && count > 0 && (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text style={{ color: c.muted, fontSize: 14 }}>Common searches</Text>
              <Row wrap>{(SUGGEST[juris[0]] ?? SUGGEST.default).map((t) => (
                <Pressable key={t} onPress={() => { tap(); setQ(t); void recordActivity("law:search"); }} accessibilityRole="button"
                  style={{ borderRadius: 19, paddingHorizontal: 14, minHeight: 38, justifyContent: "center", backgroundColor: c.hues.amber.soft }}>
                  <Text style={{ color: c.hues.amber.ink, fontSize: 14.5, fontWeight: "600" }}>{t}</Text>
                </Pressable>))}
              </Row>
            </View>
          )}
          {q.trim() && !results.length && !myHits.length && <Empty text={Object.keys(lib.entries).length ? "No matches. Try fewer words, a plain-language term like “dui”, or a citation." : "The law library is still loading."} />}
        </>
      )}

      {tab === "Changes" && (changes.length === 0 ? <Empty icon="git-compare-outline" title="No law changes yet" text="When a law in your jurisdictions is amended, the change shows here for you to review." /> : changes.map((e) => (
        <Item key={e.current.jurisdiction + e.current.citation} title={e.current.citation} sub={`${jName(e.current.jurisdiction)}, now version ${e.current.version}${e.current.effective_date ? `, effective ${e.current.effective_date}` : ""}`} right={e.reviewed ? "Reviewed" : "New"} onPress={() => setOpen(e)} />
      )))}

      {tab === "My references" && (
        <>
          <P muted small>Add references your agency gives you (local ordinances, tribal code, installation regulations, policy numbers). They stay on your phone and are always labeled as your own.</P>
          {refs.map((r) => (
            <Card key={r.id} title={r.title ? `${r.citation}: ${r.title}` : r.citation} body={`${jName(r.jurisdiction)}\n${r.notes}`} badge="Your reference">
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
