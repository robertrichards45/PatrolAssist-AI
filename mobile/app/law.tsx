import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Linking, Pressable, RefreshControl, View } from "react-native";
import { api } from "../src/api";
import { recordActivity } from "../src/activity";
import { useAgency } from "../src/context";
import { applyUpdates, emptyLibrary, LawEntry, LawLibrary, searchLocal, UserReference, versionOn } from "../src/core/lawSync";
import { JURISDICTIONS } from "../src/jurisdictions";
import { K, readKey, uid, useStored } from "../src/store";
import { PACK_KEY, PackInfo, seedLawPack } from "../src/lawPack";
import { lastOnlineCheck, updateLawOnline } from "../src/lawOnlineUpdate";
import { Button, Card, Chips, Empty, Field, Group, GroupRow, H, Icon, IconName, Item, P, Row, Screen, Segmented, Status, tap, Text, TwoPane, useLayout } from "../src/ui";
import { elevation, FONTS, RADIUS, usePalette } from "../src/theme";
import { LawHero, MiniAction, ToolHero } from "../src/premium";
import { keySentence, lawParagraphs, offenseLevels, snippet } from "../src/core/lawText";
import { matchConcepts } from "../src/core/offenses";
import { Found, searchLaw, prioritizeObservedReferences } from "../src/core/lawSearch";
import type { Match } from "../src/core/mcpd/engine";
import { weightedTerms } from "../src/core/search";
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

/** Common searches in everyday words. Each runs through the call-type layer, so it finds the right section in every state. */
const COMMON: [string, string, IconName][] = [
  ["DWI / DUI", "dui", "wine"], ["Hit and run", "hit and run", "car-sport"], ["Domestic", "domestic violence", "home"],
  ["Shoplifting", "shoplifting", "bag-handle"], ["Car break-in", "car break in", "key"], ["Ran from police", "fled from police", "walk"],
  ["Resisting", "resisting arrest", "hand-left"], ["Trespass", "refused to leave", "remove-circle"], ["Drugs", "drug possession", "medkit"],
  ["Gun charges", "carrying a gun", "warning"], ["Open container", "open container", "beer"], ["Minor with alcohol", "minor in possession", "person"],
  ["Protective order", "violated protective order", "shield"], ["Arrest without warrant", "arrest without warrant", "hand-right"],
];

const STATUS_TONE = { in_effect: "success", repealed: "danger", superseded: "danger", enjoined: "danger", introduced: "warn" } as const;
const STATUS_TEXT: Record<string, string> = { in_effect: "In effect", enjoined: "Held unconstitutional" };

export default function Law() {
  const c = usePalette();
  const { profile, pack: agencyPack } = useAgency();
  const [about, setAbout] = useState(false);
  // "Not the right law?": the officer's search words, what was shown, and what they expected go to the developers.
  const [miss, setMiss] = useState<{ open: boolean; note: string; sentFor: string }>({ open: false, note: "", sentFor: "" });
  // Opened from a link or notification before the tabs loaded? Load the built-in laws here too (no-op if already loaded).
  useEffect(() => { void seedLawPack(); }, []);
  // Deep link from the Assistant or a notification: /law?cite=<jurisdiction>|<citation>
  const { cite, q: qParam } = useLocalSearchParams<{ cite?: string; q?: string }>();
  // Federal law applies everywhere in the U.S., so it's always searchable.
  // Military police and DoD police also need the UCMJ.
  const military = (agencyPack?.suggestedJurisdictions ?? []).includes("US-MIL");
  const juris = [...new Set([...(profile?.jurisdictions ?? []), "US-FED", ...(military ? ["US-MIL"] : [])])];
  const [lib, setLib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary(juris));
  const [refs, setRefs] = useStored<UserReference[]>(K.userRefs, []);
  const [history, setHistory] = useStored<string[]>("law_history", []);
  const saveHistory = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setHistory([clean, ...history.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8));
  };
  const [tab, setTab] = useState<(typeof TABS)[number]>("Search");
  const { split: wide } = useLayout();
  const [q, setQ] = useState(typeof qParam === "string" ? qParam : "");
  useEffect(() => { if (typeof qParam === "string" && qParam) setQ(qParam); }, [qParam]);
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
  // AI reads what the officer described ("took a car for a test drive and never came back") and names the likely
  // offenses; the phone then searches its own official text for each. The AI never supplies a citation.
  const [ai, setAi] = useState<{ q: string; jurisdictions: string; understood: string; searches: string[] } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  async function interpretSearch() {
    const text = q.trim(), jurisdictions = juris.join(",");
    if (aiBusy || text.split(/\s+/).length < 3) return;
    setAiBusy(true);
    setAi(null);
    try {
      const r = await api.aiInterpret(text, juris);
      setAi({ q: text, jurisdictions, ...r });
    } catch {
      Alert.alert("AI search unavailable", "Local law references are still available. Check your connection or AI usage limit.");
    } finally { setAiBusy(false); }
  }
  const allResults = useMemo(() => {
    if (!q.trim()) return [];
    const base = searchLaw(lib, q, juris);
    if (!ai || ai.q !== q.trim() || ai.jurisdictions !== juris.join(",") || !ai.searches.length) return base;
    // The top matches for each offense the AI named lead, then the word search fills in the rest.
    const lead: Found[] = []; const seen = new Set<string>();
    for (const s of ai.searches) for (const f of searchLaw(lib, s, juris).slice(0, 2)) if (!seen.has(f.key)) { seen.add(f.key); lead.push(f); }
    return prioritizeObservedReferences(lib, q, juris, [...lead, ...base.filter((f) => !seen.has(f.key))]);
  }, [lib, q, juris.join(","), ai]);
  const [cur, setCur] = useState<Match | null>(null);
  const openFound = (f: Found) => { setCur(f.curated ?? null); if (f.entry) setOpen(f.entry); else { setOpenRaw(null); void countLookup(); } };
  const [more, setMore] = useState(0);
  useEffect(() => setMore(0), [q]);
  const results = allResults.slice(0, 25 + more);
  const concept = q.trim() ? matchConcepts(q).find((m) => m.coverage >= 0.5) : undefined;
  const qWords = q.trim() ? [...weightedTerms(q).entries()].filter(([w, wt]) => wt === 1 && w.length >= 3).map(([w]) => w) : [];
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
          <MiniAction label="Check elements" icon="list" hue="green" onPress={() => router.push({ pathname: "/assistant", params: { q: `Break down the elements of ${open.current.citation} (${open.current.title}) and what facts I'd need for each.` } })} />
        </View>
        <Row wrap>
          <Button small kind="ghost" icon="open-outline" label="Official source" onPress={() => Linking.openURL(open.current.official_source_url)} />
          {(() => {
            const saved = refs.some((r) => r.jurisdiction === open.current.jurisdiction && r.citation === open.current.citation);
            return (
              <Button small kind={saved ? "primary" : "ghost"} icon={saved ? "bookmark" : "bookmark-outline"} label={saved ? "Bookmarked" : "Bookmark"} onPress={() => {
                if (saved) setRefs(refs.filter((r) => !(r.jurisdiction === open.current.jurisdiction && r.citation === open.current.citation)));
                else setRefs([{ id: uid(), jurisdiction: open.current.jurisdiction, citation: open.current.citation, title: open.current.title, notes: open.current.summary || "", sourceUrl: open.current.official_source_url, addedAt: new Date().toISOString() }, ...refs]);
              }} />
            );
          })()}
        </Row>
        {cur && cur.entry.cite === `${open.current.jurisdiction}|${open.current.citation}` ? <CuratedCard m={cur} /> : v ? <AtAGlance text={v.official_text} /> : null}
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
        {open.current.jurisdiction === "US-MIL" && (
          <Card tone="warn" icon="shield-outline" title="Military & installation jurisdiction"
            body="UCMJ articles apply to persons subject to the UCMJ. On federal installations, enforcement authority depends on exclusive, concurrent, or proprietary jurisdiction, the Assimilative Crimes Act (18 U.S.C. 13), installation regulations, and agency policy — not state law alone." />
        )}
        <P muted small>Reference only. Not legal advice and not a ruling on your enforcement authority. Verified {open.current.verified_at?.slice(0, 10) ?? "at packaging"}.</P>
      </>
    );
  };

  const curOnly = !open && cur ? (
    <>
      <LawHero title={cur.entry.title} citation={cur.entry.code} status="Reference" statusTone="warn" place={jName(cur.entry.jurisdiction ?? "")} />
      <CuratedCard m={cur} />
      <P muted small>This reference comes from your department's lookup data; its official text isn't in the app. Check the order or code itself before acting.</P>
    </>
  ) : null;

  if (curOnly && !wide) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Law Lookup" }} />
        <Pressable onPress={() => { tap(); setCur(null); }} accessibilityRole="button" accessibilityLabel="Back to results" hitSlop={10} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
          <Icon name="chevron-back" size={18} color={c.accentText} />
          <Text style={{ color: c.accentText, fontSize: 15, fontWeight: "600" }}>Results</Text>
        </Pressable>
        {curOnly}
      </Screen>
    );
  }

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
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="law" sub={`Describe what happened in plain words${count ? ` · ${count.toLocaleString()} sections` : ""}`} />
      <Field label="Search the law" value={q} onChangeText={(t) => { setQ(t); if (tab !== "Search") setTab("Search"); }} onSubmitEditing={() => { saveHistory(q); void recordActivity("law:search"); }} placeholder="e.g. guy ran from me after a crash" returnKeyType="search" autoCorrect={false} />
      {q.trim().split(/\s+/).length >= 3 && tab === "Search" ? <View style={{gap: 5}}>
        <Button small label={aiBusy ? "Checking references…" : "Analyze with AI"} disabled={aiBusy} onPress={() => {
          Alert.alert("Online legal reference search", "This sends your description to the AI provider. Remove names, identifiers, and restricted case information before continuing.", [{text: "Cancel", style: "cancel"}, {text: "Analyze", onPress: () => void interpretSearch()}]);
        }} />
        <P muted small>Local search stays on this phone. AI analysis is optional and uses one AI request.</P>
      </View> : null}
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
          {ai && ai.q === q.trim() && ai.jurisdictions === juris.join(",") && ai.understood ? (
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <Icon name="sparkles" size={16} color={c.hues.violet.ink} />
              <Text style={{ color: c.muted, fontSize: 14, flex: 1, lineHeight: 20 }}>{`Understood: ${ai.understood} Showing ${ai.searches.join(", ")}.`}</Text>
            </View>
          ) : concept ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <Text style={{ color: c.muted, fontSize: 14 }}>Showing laws for</Text>
              <View style={{ borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: c.hues.amber.soft }}>
                <Text style={{ color: c.hues.amber.ink, fontSize: 14, fontWeight: "700" }}>{concept.concept === "dui" ? "DWI / DUI" : concept.concept === "dui death" ? "DWI causing death" : concept.concept === "dui child" ? "DWI with a child passenger" : concept.concept[0].toUpperCase() + concept.concept.slice(1)}</Text>
              </View>
            </View>
          ) : null}
          {results.length > 0 ? (
            <View style={{ gap: 10 }}>
              {results.map((f, i) => <LawResult key={f.key} f={f} best={i === 0} words={qWords} place={(() => { const j = f.entry?.current.jurisdiction ?? f.curated?.entry.jurisdiction; return juris.length > 2 && j ? jName(j) : undefined; })()} onPress={() => openFound(f)} />)}
              {allResults.length > results.length ? <Button kind="ghost" label={`Show more results (${allResults.length - results.length})`} onPress={() => setMore(more + 25)} /> : null}
            </View>
          ) : null}
          {myHits.length > 0 ? (
            <Group title="Your references" inset={14}>
              {myHits.map((r) => <GroupRow key={r.id} icon="bookmark-outline" title={r.title || r.citation} sub={`${r.citation} · your reference`} onPress={() => setTab("My references")} />)}
            </Group>
          ) : null}
          {!q.trim() && count > 0 && (
            <View style={{ gap: 10, marginTop: 4 }}>
              {history.length > 0 && (
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text style={{ color: c.muted, fontSize: 13 }}>Recent searches</Text>
                    <Pressable onPress={() => { tap(); setHistory([]); }} hitSlop={8}><Text style={{ color: c.accentText, fontSize: 13, fontWeight: "600" }}>Clear</Text></Pressable>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {history.map((h) => (
                      <Pressable key={h} onPress={() => { tap(); setQ(h); }} accessibilityRole="button" accessibilityLabel={`Recent search ${h}`}
                        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 18, paddingHorizontal: 12, minHeight: 36, backgroundColor: pressed ? c.cardAlt : c.card, borderWidth: 1, borderColor: c.border })}>
                        <Icon name="time-outline" size={14} color={c.muted} />
                        <Text style={{ color: c.text, fontSize: 13.5 }}>{h}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              <Text style={{ color: c.muted, fontSize: 14 }}>Describe what happened in your own words, or tap a common call</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {COMMON.map(([label, query, icon]) => (
                  <Pressable key={label} onPress={() => { tap(); setQ(query); saveHistory(query); void recordActivity("law:search"); }} accessibilityRole="button" accessibilityLabel={`Search ${label}`}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 22, paddingHorizontal: 14, minHeight: 44, backgroundColor: pressed ? c.cardAlt : c.card, borderWidth: 1, borderColor: c.border })}>
                    <Icon name={icon} size={16} color={c.accentText} />
                    <Text style={{ color: c.text, fontSize: 14.5, fontWeight: "600" }}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          {q.trim() && lib && Object.keys(lib.entries).length ? (
            miss.sentFor === q.trim() ? (
              <P muted small>Thanks. That search was sent so the search can learn it.</P>
            ) : miss.open ? (
              <Card title="Not the right law?" body="We'll get your search words and the results you saw, so the search can learn this wording. Don't include names or case details.">
                <Field label="What law or offense were you looking for? (optional)" value={miss.note} onChangeText={(note) => setMiss({ ...miss, note })} placeholder="e.g. criminal trespass" />
                <Button label="Send" icon="send-outline" onPress={() => {
                  const shown = allResults.slice(0, 5).map((f) => f.key);
                  void api.feedback("search_miss", JSON.stringify({ q: q.trim(), jurisdictions: juris, shown, expected: miss.note.trim() })).catch(() => undefined);
                  setMiss({ open: false, note: "", sentFor: q.trim() });
                }} />
                <Button kind="ghost" label="Cancel" onPress={() => setMiss({ ...miss, open: false })} />
              </Card>
            ) : (
              <Button kind="ghost" small icon="help-circle-outline" label="Not the right law?" onPress={() => setMiss({ ...miss, open: true })} />
            )
          ) : null}
          {q.trim() && !results.length && !myHits.length && <Empty text={Object.keys(lib.entries).length ? "No matches. Try fewer words, describe it another way (“left the scene”), or type a section number." : "The law library is still loading."} />}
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
  if (wide) return <TwoPane left={list} right={open ? detail(open) : curOnly ? curOnly : <Card title="Select a law" body="Search or pick a change on the left. The official text, version history and law-as-of-date appear here." />} />;
  return (
    <Screen refreshControl={<RefreshControl refreshing={syncing} onRefresh={() => void sync()} tintColor={c.accent} />}>
      {list}
    </Screen>
  );
}

/** Severity chips read from the statute's own wording. */
function Levels({ levels, max = 3 }: { levels: string[]; max?: number }) {
  const c = usePalette();
  if (!levels.length) return null;
  const tone = (l: string) => (/felony/i.test(l) ? c.hues.rose : /infraction|petty|summary|class c misdemeanor/i.test(l) ? c.hues.slate : c.hues.amber);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {levels.slice(0, max).map((l) => (
        <View key={l} style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: tone(l).soft }}>
          <Text style={{ color: tone(l).ink, fontSize: 12, fontWeight: "700" }}>{l}</Text>
        </View>
      ))}
      {levels.length > max ? <Text style={{ color: c.muted, fontSize: 12, alignSelf: "center" }}>+{levels.length - max} more</Text> : null}
    </View>
  );
}

const CERTAINTY: Record<Match["certainty"], [string, "green" | "amber" | "slate"]> = { strong: ["High text relevance", "slate"], probable: ["Related reference", "slate"], possible: ["Possible reference", "slate"] };

/** One search result: what the law is, how serious, and either the curated summary or the passage that matched. */
function LawResult({ f, best, words, place, onPress }: { f: Found; best: boolean; words: string[]; place?: string; onPress: () => void }) {
  const c = usePalette();
  const e = f.entry, m = f.curated;
  const text = e?.current.official_text ?? "";
  const title = e?.current.title || m?.entry.title || e?.current.citation || "";
  const cite = e?.current.citation ?? m?.entry.code ?? "";
  const levels = useMemo(() => (text ? offenseLevels(text) : []), [text]);
  const summary = m ? (m.entry.summary || m.entry.plain_language_summary || "") : "";
  const snip = useMemo(() => (summary ? { text: summary, marks: [] as [number, number][] } : snippet(keySentence(text) ?? text, words, best ? 230 : 150)), [text, words, best, summary]);
  const parts: { t: string; b: boolean }[] = [];
  let at = 0;
  for (const [a, b] of snip.marks) { if (a > at) parts.push({ t: snip.text.slice(at, a), b: false }); parts.push({ t: snip.text.slice(a, b), b: true }); at = b; }
  if (at < snip.text.length) parts.push({ t: snip.text.slice(at), b: false });
  const cert = m ? CERTAINTY[m.certainty] : null;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={`${title}, ${cite}${cert ? `, ${cert[0]}` : ""}${levels.length ? `, ${levels.join(", ")}` : ""}`}
      style={({ pressed }) => [{ backgroundColor: pressed ? c.cardAlt : c.card, borderRadius: RADIUS.row, padding: 14, gap: 8, borderWidth: best ? 1.5 : 1, borderColor: best ? c.accent : c.border }, best ? elevation(c) : null]}>
      {best || cert ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {best ? <Text style={{ color: c.accentText, fontSize: 12, fontWeight: "800", letterSpacing: 0.4 }}>First reference</Text> : null}
          {cert ? <View style={{ borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: c.hues[cert[1]].soft }}><Text style={{ color: c.hues[cert[1]].ink, fontSize: 11.5, fontWeight: "700" }}>{cert[0]}</Text></View> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.text, fontSize: best ? 17.5 : 16, fontWeight: "700", lineHeight: best ? 23 : 21 }} numberOfLines={3}>{title}</Text>
          <Text style={{ color: c.accentText, fontSize: 13.5, fontWeight: "600" }}>{cite}{place ? <Text style={{ color: c.muted, fontWeight: "400" }}>{`  ·  ${place}`}</Text> : null}</Text>
        </View>
        {e?.changedAt && !e.reviewed ? <View style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: c.hues.blue.soft }}><Text style={{ color: c.hues.blue.ink, fontSize: 12, fontWeight: "700" }}>Changed</Text></View> : <Icon name="chevron-forward" size={18} color={c.faint} />}
      </View>
      <Levels levels={levels} />
      {snip.text ? (
        <Text style={{ color: summary ? c.text : c.muted, fontSize: 14, lineHeight: 20 }} numberOfLines={best ? 5 : 3}>
          {parts.map((p, i) => <Text key={i} style={p.b ? { color: c.text, fontWeight: "700" } : undefined}>{p.t}</Text>)}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** The department's reference entry (the website's data): plain summary, elements to prove, punishment. */
function CuratedCard({ m }: { m: Match }) {
  const c = usePalette();
  const e = m.entry;
  const elements = (e.required_elements?.length ? e.required_elements : e.elements) ?? [];
  const cert = CERTAINTY[m.certainty];
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: RADIUS.panel, padding: 16, gap: 12, borderLeftWidth: 4, borderLeftColor: c.accent }, elevation(c)]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: "700" }}>At a glance</Text>
        <View style={{ borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: c.hues[cert[1]].soft }}><Text style={{ color: c.hues[cert[1]].ink, fontSize: 11.5, fontWeight: "700" }}>{cert[0]}</Text></View>
      </View>
      {e.summary ? <Text selectable style={{ color: c.text, fontSize: 16.5, lineHeight: 24, fontWeight: "600" }}>{e.summary}</Text> : null}
      {elements.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: c.muted, fontSize: 13, fontWeight: "700" }}>Elements to prove</Text>
          {elements.map((el, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={{ color: c.accentText, fontWeight: "800", width: 18 }}>{i + 1}.</Text>
              <Text selectable style={{ color: c.text, fontSize: 15, lineHeight: 21, flex: 1 }}>{el}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {e.minimum_punishment || e.maximum_punishment ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: c.muted, fontSize: 13, fontWeight: "700" }}>Punishment</Text>
          {e.minimum_punishment ? <Text selectable style={{ color: c.text, fontSize: 14.5, lineHeight: 20 }}>Minimum: {e.minimum_punishment}</Text> : null}
          {e.maximum_punishment ? <Text selectable style={{ color: c.text, fontSize: 14.5, lineHeight: 20 }}>Maximum: {e.maximum_punishment}</Text> : null}
        </View>
      ) : null}
      {m.warning ? <Text style={{ color: c.hues.amber.ink, fontSize: 13, lineHeight: 18 }}>{m.warning}</Text> : null}
      <Text style={{ color: c.faint, fontSize: 12 }}>Reference summary. The official text, where the app has it, follows below.</Text>
    </View>
  );
}

/** Top of a section: how serious it is and the sentence that defines the offense, both quoted from the official text. */
function AtAGlance({ text }: { text: string }) {
  const c = usePalette();
  const levels = offenseLevels(text, 6);
  const key = keySentence(text, 420);
  if (!levels.length && !key) return null;
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: RADIUS.panel, padding: 16, gap: 10, borderLeftWidth: 4, borderLeftColor: c.accent }, elevation(c)]}>
      <Text style={{ color: c.muted, fontSize: 13, fontWeight: "700" }}>At a glance</Text>
      {key ? <Text selectable style={{ color: c.text, fontSize: 16.5, lineHeight: 24, fontWeight: "600" }}>{key}</Text> : null}
      {levels.length ? <View style={{ gap: 6 }}><Text style={{ color: c.muted, fontSize: 13 }}>Offense levels named in this section</Text><Levels levels={levels} max={6} /></View> : null}
      <Text style={{ color: c.faint, fontSize: 12 }}>Quoted from the official text below. Which level applies depends on the facts and the full section.</Text>
    </View>
  );
}
