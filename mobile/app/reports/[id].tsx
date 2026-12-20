import * as Clipboard from "expo-clipboard";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { api } from "../../src/api";
import { useAgency, useSettings } from "../../src/context";
import { unsupportedTokens } from "../../src/core/fabrication";
import { guideFor, INCIDENT_ICONS, incidentLabel } from "../../src/core/incidents";
import { Category, inspect } from "../../src/core/inspector";
import { dismissRule, emptyRuleFeedback, emptyStyle, learnFromEdit, RuleFeedback, StyleProfile } from "../../src/core/learning";
import { Attribution, buildNarrative, Fact, missingFields } from "../../src/core/narrative";
import { recordActivity } from "../../src/activity";
import { Report, sourceText } from "../../src/reports";
import { K, uid, useStored } from "../../src/store";
import { elevation, HueKey, usePalette } from "../../src/theme";
import { LinearGradient } from "expo-linear-gradient";
import { BadgeEmblem, MiniAction } from "../../src/premium";
import { Arrive, Bar, Button, Card, Chips, Empty, Group, GroupRow, Segmented, Status, Field, H, P, Row, Screen, success, TwoPane, useLayout, Text, Icon, Glyph, IconName, tap } from "../../src/ui";

const TABS = ["Facts", "Narrative", "Review", "Export"] as const;
const ATTR: Attribution[] = ["observed", "reported", "document", "estimate", "unknown"];
const ATTR_LABEL: Record<Attribution, string> = { observed: "I saw it", reported: "Someone told me", document: "From a document", estimate: "Estimate", unknown: "Unknown" };
const ATTR_ICON: Record<Attribution, "eye-outline" | "chatbubble-outline" | "document-text-outline" | "pulse-outline" | "help-circle-outline"> = { observed: "eye-outline", reported: "chatbubble-outline", document: "document-text-outline", estimate: "pulse-outline", unknown: "help-circle-outline" };
const ATTR_HUE: Record<Attribution, HueKey> = { observed: "green", reported: "violet", document: "blue", estimate: "amber", unknown: "cyan" };
const ROLES = ["Victim", "Witness", "Complainant", "Suspect", "Driver", "Passenger"] as const;
/** Ask before removing something the officer typed — a tap on a row shouldn't silently delete it. */
const confirmRemove = (what: string, go: () => void) => Alert.alert(`Remove ${what}?`, undefined, [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: go }]);

export default function ReportEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = usePalette();
  const { pack } = useAgency();
  const [settings] = useSettings();
  const [reports, setReports] = useStored<Report[]>(K.reports, []);
  const [style, setStyle] = useStored<StyleProfile>(K.style, emptyStyle());
  const [feedback, setFeedback] = useStored<RuleFeedback>(K.ruleFeedback, emptyRuleFeedback());
  const [tab, setTab] = useState<(typeof TABS)[number]>("Facts");
  const { split: wide } = useLayout();
  const [busy, setBusy] = useState(false);
  const [aiFlags, setAiFlags] = useState<string[]>([]);
  const [newFact, setNewFact] = useState<Fact>({ id: "", text: "", attribution: "observed", source: "", time: "" });
  const [person, setPerson] = useState({ role: "", name: "", details: "" });
  const [required, setRequired] = useState("");
  const r = reports.find((x) => x.id === id);

  const save = (patch: Partial<Report> | ((r: Report) => Partial<Report>)) =>
    setReports((all) => all.map((x) => (x.id === id ? { ...x, ...(typeof patch === "function" ? patch(x) : patch), updatedAt: new Date().toISOString() } : x)));
  const setW = (p: Partial<Report["w"]>) => save((x) => ({ w: { ...x.w, ...p } }));

  const tooShort = (r?.narrative ?? "").trim().split(/\s+/).filter(Boolean).length < 25; // no score for an empty draft
  const inspection = useMemo(() => (r ? inspect(r.narrative, feedback, pack.requiredItems ?? []) : null), [r?.narrative, feedback, pack.requiredItems]);
  const flags = useMemo(() => (r ? unsupportedTokens(r.narrative, [sourceText(r)]).filter((t) => t.kind !== "time") : []), [r?.narrative, r?.w]);
  if (!r) return <Screen><Empty text="Report not found." /></Screen>;
  const w = r.w;
  const missing = missingFields(w);
  const guide = guideFor(w.incidentType);
  const locked = r.status === "final";

  function build() {
    const text = buildNarrative(w, { person: settings.person, timeFormat: settings.timeFormat, terms: pack.terms, officerName: settings.officerName, style });
    save({ narrative: text, appDraft: text, reviewedByOfficer: false });
    setAiFlags([]);
  }

  async function improveWithAI() {
    setBusy(true);
    try {
      const res = await api.aiReport(sourceText(r!), r!.narrative, settings.person, pack.terms as unknown as Record<string, string>);
      save({ narrative: res.text, appDraft: res.text, reviewedByOfficer: false });
      setAiFlags(res.unsupported.map((u) => u.token));
    } catch (e) {
      Alert.alert("AI unavailable", (e as Error).message);
    } finally { setBusy(false); }
  }

  function finalize() {
    if (flags.length) return Alert.alert("Check these details", `These aren't in your facts: ${flags.map((f) => f.token).join(", ")}. Add them to your facts or remove them from the narrative.`);
    if (!r!.reviewedByOfficer) return Alert.alert("Review required", "Confirm you have read the whole narrative and it is accurate.");
    if (r!.appDraft && r!.appDraft !== r!.narrative) setStyle(learnFromEdit(style, r!.appDraft, r!.narrative));
    save({ status: "final" });
    success();
    void recordActivity(`report:${w.incidentType}`);
  }

  async function sharePdf() {
    const esc = (s: string) => s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]!));
    const html = `<html><body style="font-family:-apple-system,Helvetica;font-size:12pt;padding:24px">
      <h2>${esc(pack.terms.report)} — ${esc(incidentLabel(w.incidentType))}</h2>
      <p><b>${esc(pack.terms.caseNumber)}:</b> ${esc(w.caseNumber || "—")} &nbsp; <b>Date:</b> ${esc(w.date)} &nbsp; <b>Location:</b> ${esc(w.location)}</p>
      <h3>Narrative</h3><p style="white-space:pre-wrap;line-height:1.5">${esc(r!.narrative)}</p>
      <p style="color:#666;font-size:9pt">Prepared with PatrolAssist AI. Reviewed and confirmed accurate by the reporting ${esc(pack.terms.officer.toLowerCase())}.</p></body></html>`;
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
  }

  const showFacts = wide || tab === "Facts";
  const rightTab = wide && tab === "Facts" ? "Narrative" : tab;
  const header = (
    <>
      <Stack.Screen options={{ title: incidentLabel(w.incidentType) }} />
      {(() => {
        const total = 5 + (w.facts.some((f) => f.attribution === "reported") ? 1 : 0);
        const done = total - missing.length;
        return (
          <View style={[{ backgroundColor: c.card, borderRadius: 22, padding: 16, gap: 14 }, elevation(c)]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Glyph icon={(INCIDENT_ICONS[w.incidentType] ?? "document-text-outline") as IconName} hue={locked ? "green" : "blue"} size={46} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }} numberOfLines={1}>{w.location || "No location yet"}</Text>
                <Text style={{ color: c.muted, fontSize: 13.5 }} numberOfLines={1}>{[w.date, w.caseNumber ? `${pack.terms.caseNumber} ${w.caseNumber}` : null, locked ? "Final" : "Draft"].filter(Boolean).join(" · ")}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text condensed style={{ color: done === total ? c.success : c.hues.blue.ink, fontSize: 24, fontWeight: "700", lineHeight: 26 }}>{done} of {total}</Text>
                <Text style={{ color: c.muted, fontSize: 12 }}>key details</Text>
              </View>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.cardAlt, overflow: "hidden" }} accessibilityLabel={`${done} of ${total} key details entered`}>
              <View style={{ width: `${Math.max(4, (done / total) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: done === total ? c.success : c.hues.blue.solid[0] }} />
            </View>
          </View>
        );
      })()}
      <Segmented options={wide ? (["Narrative", "Review", "Export"] as const) : TABS} value={rightTab} onChange={setTab} />
      {!locked && r.revisions?.length ? (
        <Card icon="sparkles" title="Changed by the assistant" body={`${r.revisions.at(-1)!.summary}\n${new Date(r.revisions.at(-1)!.at).toLocaleString()}${r.revisions.length > 1 ? ` · ${r.revisions.length} changes in all` : ""}`}>
          <Button small kind="ghost" icon="arrow-undo" label="Undo last change" onPress={() => save((x) => { const last = x.revisions?.at(-1); return last ? { w: last.before, revisions: x.revisions!.slice(0, -1), reviewedByOfficer: false } : {}; })} />
        </Card>
      ) : null}
      {locked ? (
        <Arrive>
          <View style={{ borderRadius: 22, shadowColor: "#0A8F6A", shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
            <LinearGradient colors={c.hues.green.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Icon name="shield-checkmark" size={30} color="#FFFFFF" />
              <View style={{ flex: 1 }}>
                <Text condensed style={{ color: "#FFFFFF", fontSize: 21, fontWeight: "700" }}>Signed and final</Text>
                <Text style={{ color: "rgba(255,255,255,0.88)", fontSize: 13.5 }}>{r.updatedAt ? new Date(r.updatedAt).toLocaleString() : ""}</Text>
              </View>
              <Pressable onPress={() => Alert.alert("Reopen as a draft?", "You'll need to read and sign it again.", [{ text: "Cancel", style: "cancel" }, { text: "Reopen", onPress: () => save({ status: "draft", reviewedByOfficer: false }) }])}
                accessibilityRole="button" style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 13.5, fontWeight: "700" }}>Reopen</Text>
              </Pressable>
            </LinearGradient>
          </View>
        </Arrive>
      ) : null}
    </>
  );
  const factsPane = (
    <>
      {(showFacts) && (
        <>
          {missing.length
            ? <Group title={`Still needed · ${missing.length}`}>{missing.map((m) => { const [head, ...rest] = m.split(": "); const d = rest.join(": "); return <GroupRow key={m} icon="ellipse-outline" hue="amber" title={head} sub={d ? d[0].toUpperCase() + d.slice(1) : undefined} />; })}</Group>
            : <Status text="All key details entered" tone="success" />}
          <Field label="Date" value={w.date} onChangeText={(v) => setW({ date: v })} placeholder="YYYY-MM-DD" editable={!locked} />
          <Field label="Where" value={w.location} onChangeText={(v) => setW({ location: v })} placeholder="Address, intersection or landmark" editable={!locked} />
          <Field label={pack.terms.caseNumber} value={w.caseNumber} onChangeText={(v) => setW({ caseNumber: v })} editable={!locked} />

          <H>Who</H>
          {w.who.length > 0 && (
            <Group inset={56}>
              {w.who.map((p) => (
                <GroupRow key={p.id} icon="person-outline" hue="blue" title={p.name || "Name unknown"} sub={[p.role, p.details].filter(Boolean).join(", ")}
                  onLongPress={locked ? undefined : () => confirmRemove(p.name || p.role, () => setW({ who: w.who.filter((x) => x.id !== p.id) }))} />
              ))}
            </Group>
          )}
          {!locked && (
            <Card>
              <Chips scroll options={ROLES} value={(ROLES as readonly string[]).includes(person.role) ? person.role as (typeof ROLES)[number] : null} onChange={(r) => setPerson({ ...person, role: r })} />
              <Field label="Role" value={person.role} onChangeText={(v) => setPerson({ ...person, role: v })} placeholder="Pick one above or type another" />
              <Field label="Name" value={person.name} onChangeText={(v) => setPerson({ ...person, name: v })} placeholder="Leave blank if unknown" />
              <Field label="Details (optional)" value={person.details} onChangeText={(v) => setPerson({ ...person, details: v })} placeholder="Description, contact" />
              <Button small label="Add person" disabled={!person.role.trim()} onPress={() => { setW({ who: [...w.who, { id: uid(), ...person }] }); setPerson({ role: "", name: "", details: "" }); }} />
            </Card>
          )}

          <H>What happened</H>
          {w.facts.length > 0 && (
            <Group inset={56} footer={locked ? undefined : "Press and hold a fact or person to remove it."}>
              {[...w.facts].sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99")).map((f) => (
                <GroupRow key={f.id} icon={ATTR_ICON[f.attribution]} hue={ATTR_HUE[f.attribution]} title={f.text.charAt(0).toUpperCase() + f.text.slice(1)} titleLines={6}
                  sub={[f.time, ATTR_LABEL[f.attribution] + (f.source ? `, ${f.source}` : "")].filter(Boolean).join(" · ")}
                  onLongPress={locked ? undefined : () => confirmRemove("this fact", () => setW({ facts: w.facts.filter((x) => x.id !== f.id) }))} />
              ))}
            </Group>
          )}
          {!locked && (
            <Card>
              <Field label="Add a fact" hint="One fact at a time. Tap the keyboard mic to dictate." value={newFact.text} onChangeText={(v) => setNewFact({ ...newFact, text: v })} multiline placeholder="e.g. the rear passenger window was broken" />
              <Text style={{ color: c.muted, fontSize: 13 }}>How do you know it?</Text>
              <Chips scroll options={ATTR} value={newFact.attribution} onChange={(a) => setNewFact({ ...newFact, attribution: a })} labels={ATTR_LABEL} />
              {(newFact.attribution === "reported" || newFact.attribution === "document") && (
                <Field label={newFact.attribution === "reported" ? "Who said it" : "Which document"} value={newFact.source} onChangeText={(v) => setNewFact({ ...newFact, source: v })} />
              )}
              <Field label="Time (optional, 24-hour HH:MM)" value={newFact.time} onChangeText={(v) => setNewFact({ ...newFact, time: v })} placeholder="14:05" keyboardType="numbers-and-punctuation" />
              <Button small label="Add fact" disabled={!newFact.text.trim()} onPress={() => { setW({ facts: [...w.facts, { ...newFact, id: uid() }] }); setNewFact({ id: "", text: "", attribution: newFact.attribution, source: "", time: "" }); }} />
            </Card>
          )}
          <Field label="Why (only if known)" value={w.why} onChangeText={(v) => setW({ why: v })} placeholder="Leave blank rather than guess" editable={!locked} />
          <Field label="Actions you took (one per line)" value={w.actions.join("\n")} onChangeText={(v) => setW({ actions: v.split("\n") })} multiline editable={!locked} />
          <Field label="Disposition" value={w.disposition} onChangeText={(v) => setW({ disposition: v })} placeholder="Report only, cited, arrested, referred…" editable={!locked} />
          {guide ? <Card title={`${guide.label}: documentation checklist`} body={guide.items.map((i) => "• " + i.text).join("\n")} badge="Generic" /> : null}
          {!locked && <Button label="Next: build narrative" onPress={() => { build(); setTab("Narrative"); }} />}
        </>
      )}

    </>
  );
  const rightPane = (
    <>
      {rightTab === "Narrative" && (
        <>
          <P muted small>Built only from your facts, in your agency's wording. Edit freely — the app learns the wording changes you make again and again.</P>
          {!locked && <Row><View style={{ flex: 1 }}><Button kind="ghost" small label="Rebuild from facts" onPress={build} /></View><View style={{ flex: 1 }}><Button small label={busy ? "Working…" : "Polish with AI"} disabled={busy || !r.narrative} onPress={improveWithAI} /></View></Row>}
          {!locked && <P muted small>Polish with AI sends only these facts to the server. Do not include NCIC/CJIS records or real personal information unless authorized.</P>}
          <Field label="Narrative" value={r.narrative} onChangeText={(v) => save({ narrative: v, reviewedByOfficer: false })} multiline style={{ minHeight: 320 }} editable={!locked} />
          {(flags.length > 0 || aiFlags.length > 0) && (
            <Card tone="warn" title="Not found in your facts" body={`${[...new Set([...flags.map((f) => f.token), ...aiFlags])].join(", ")}\n\nThe app never adds details. Remove these or add them to your facts.`} />
          )}
        </>
      )}

      {rightTab === "Review" && inspection && (
        <>
          {tooShort ? (
            <Empty icon="document-text-outline" title="Nothing to review yet" text="Enter the facts and build the narrative first. The review checks completeness, clarity, order of events and consistency once there's a narrative to read." />
          ) : (<>
          <Card title={`Quality score: ${inspection.overall}`} body={`Checks completeness, clarity, order of events, consistency and presentation. It does not judge legal sufficiency or probable cause.${inspection.muted ? `\n${inspection.muted} check(s) muted because you've dismissed them before.` : ""}`}>
            {(Object.keys(inspection.scores) as Category[]).map((k) => <Bar key={k} label={k} value={inspection.scores[k]} />)}
          </Card>
          {inspection.findings.length === 0 ? <Empty icon="checkmark-circle-outline" title="No issues found" text="The review found nothing missing or unclear. Read it once more before you sign." /> : inspection.findings.map((f, i) => (
            <Card key={f.ruleId + i} title={f.message} body={`Fix: ${f.fix}`} badge={f.critical ? "Important" : f.category}>
              {!f.critical && <Button small kind="ghost" label="Not an issue for my agency" onPress={() => setFeedback(dismissRule(feedback, f.ruleId))} />}
            </Card>
          ))}
          </>)}
          <Card title="Your required items" body={feedback.required.length ? feedback.required.join(", ") : "Add words or phrases your agency requires in every report (for example \"body-worn camera\"). Reviews will check for them."}>
            <Field label="Add a required item" value={required} onChangeText={setRequired} />
            <Row wrap>
              <Button small label="Add" disabled={!required.trim()} onPress={() => { setFeedback({ ...feedback, required: [...feedback.required, required.trim()] }); setRequired(""); }} />
              {feedback.required.length > 0 && <Button small kind="ghost" label="Clear all" onPress={() => setFeedback({ ...feedback, required: [] })} />}
            </Row>
          </Card>
        </>
      )}

      {rightTab === "Export" && (
        <>
          {/* The sign-off: who attests, when, and the statement they're making. */}
          <View style={[{ backgroundColor: c.card, borderRadius: 24, padding: 18, gap: 14, borderWidth: 1.5, borderColor: r.reviewedByOfficer ? c.accent : "transparent" }, elevation(c)]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <BadgeEmblem size={44} />
              <View style={{ flex: 1 }}>
                <Text condensed style={{ color: c.text, fontSize: 21, fontWeight: "700" }}>Officer attestation</Text>
                <Text style={{ color: c.muted, fontSize: 13.5 }}>{[settings.officerName || `Reporting ${pack.terms.officer.toLowerCase()}`, new Date().toLocaleDateString()].join(" · ")}</Text>
              </View>
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: r.reviewedByOfficer, disabled: locked }} disabled={locked}
              onPress={() => { tap(); save({ reviewedByOfficer: !r.reviewedByOfficer }); }}
              style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "center", padding: 14, borderRadius: 16, backgroundColor: r.reviewedByOfficer ? c.accentSoft : pressed ? c.cardAlt : c.bg })}>
              <Icon name={r.reviewedByOfficer ? "checkmark-circle" : "ellipse-outline"} size={26} color={r.reviewedByOfficer ? c.accentText : c.faint} />
              <Text style={{ color: c.text, flex: 1, fontSize: 15.5, lineHeight: 21 }}>I have read the entire narrative and it accurately reflects what happened.</Text>
            </Pressable>
            {flags.length > 0 && <Card tone="warn" icon="alert-circle" title="Details not in your facts" body={flags.map((f) => f.token).join(", ")} />}
            {!locked && <Button icon="create" label="Sign and mark final" disabled={!r.reviewedByOfficer || tooShort} onPress={finalize} />}
            {!locked && (tooShort ? <P muted small>Build the narrative before signing.</P> : !r.reviewedByOfficer ? <P muted small>Read the whole narrative, then check the statement above.</P> : null)}
          </View>
          <View style={{ flexDirection: "row", gap: 10, opacity: r.narrative ? 1 : 0.5 }} pointerEvents={r.narrative ? "auto" : "none"}>
            <MiniAction label="Copy narrative" icon="copy-outline" hue="violet" onPress={async () => { await Clipboard.setStringAsync(r.narrative); Alert.alert("Copied", "Paste it into your records system."); }} />
            <MiniAction label="Share as PDF" icon="share-outline" hue="blue" onPress={() => { if (r.reviewedByOfficer) void sharePdf(); else Alert.alert("Check the statement first", "Read the narrative and check the attestation before sharing a PDF."); }} />
          </View>
          <P muted small>Only share through channels your agency approves. Don't enter real case information unless your agency has authorized this app.</P>
        </>
      )}
    </>
  );
  // Unfolded / tablet: facts on the left, narrative / review / export on the right, split at the fold.
  if (wide) return <TwoPane left={<><H>Facts</H>{factsPane}</>} right={<>{header}{rightPane}</>} />;
  return (
    <Screen>
      {header}
      {factsPane}
      {rightPane}
    </Screen>
  );
}
