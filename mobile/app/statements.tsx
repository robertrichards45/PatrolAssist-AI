import { Stack } from "expo-router";
import { useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Alert, View } from "react-native";
import { BadgeEmblem, ToolHero } from "../src/premium";
import { elevation, usePalette } from "../src/theme";
import { esc, sharePdf } from "../src/pdf";
import { SignaturePad, signatureSvg } from "../src/SignaturePad";
import { K, uid, useStored } from "../src/store";
import { Arrive, Button, Card, Chips, Empty, Field, Group, GroupRow, H, Icon, Item, P, Row, Screen, success, Text } from "../src/ui";

type Amendment = { at: string; text: string };
type Statement = { id: string; createdAt: string; caseNumber: string; giver: string; role: string; kind: "Verbatim" | "Summary"; text: string; signature: string; witness: string; amendments: Amendment[]; locked: boolean; signedAt?: string; practice?: boolean };

export default function Statements() {
  const c = usePalette();
  const [list, setList] = useStored<Statement[]>(K.statements, []);
  const [openId, setOpenId] = useState<string | null>(null);
  const [amend, setAmend] = useState("");
  // Real statements are evidence. Until the officer confirms their agency approved this app for them, statements are practice and say so on the PDF.
  const [authorized, setAuthorized] = useStored<boolean>("statements_authorized", false);
  const confirmAuthorized = () => Alert.alert(
    "Use for real statements?",
    "Only turn this on if your agency has approved PatrolAssist for taking witness, victim and suspect statements. Statements stay on this phone; follow your agency's rules for evidence and retention.",
    [{ text: "Cancel", style: "cancel" }, { text: "My agency approved it", onPress: () => setAuthorized(true) }],
  );
  const st = list.find((x) => x.id === openId);
  const save = (p: Partial<Statement>) => setList(list.map((x) => (x.id === openId ? { ...x, ...p } : x)));

  if (st) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Statement" }} />
        {st.practice !== false && <Card tone="warn" icon="school-outline" title="Practice statement" body="Use fictional information. The PDF is marked as practice." />}
        <Field label="Case number" value={st.caseNumber} onChangeText={(v) => save({ caseNumber: v })} editable={!st.locked} />
        <Field label="Person giving statement" value={st.giver} onChangeText={(v) => save({ giver: v })} editable={!st.locked} />
        <Field label="Role" value={st.role} onChangeText={(v) => save({ role: v })} placeholder="Witness, victim, complainant…" editable={!st.locked} />
        <Chips options={["Verbatim", "Summary"] as const} value={st.kind} onChange={(k) => !st.locked && save({ kind: k })} />
        <P muted small>{st.kind === "Verbatim" ? "The person's exact words. Don't correct grammar or wording." : "Your summary — it will be labeled as a summary, not the person's words."}</P>
        <Field label="Statement" value={st.text} onChangeText={(v) => save({ text: v })} multiline style={{ minHeight: 220 }} editable={!st.locked} />
        {!st.locked ? (
          <>
            {/* Signing: two signatures, each marked done as it's drawn, then one button that locks the original. */}
            <View style={[{ backgroundColor: c.card, borderRadius: 24, padding: 18, gap: 16 }, elevation(c)]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <BadgeEmblem size={44} />
                <View style={{ flex: 1 }}>
                  <Text condensed style={{ color: c.text, fontSize: 21, fontWeight: "700" }} accessibilityRole="header">Signatures</Text>
                  <Text style={{ color: c.muted, fontSize: 13.5 }}>Once signed, the original can't be changed.</Text>
                </View>
              </View>
              {([["1", "Person giving the statement", st.signature, (v: string) => save({ signature: v })], ["2", "Witnessing officer", st.witness, (v: string) => save({ witness: v })]] as const).map(([n, who, val, set]) => (
                <View key={n} style={{ gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: val ? c.success : c.cardAlt }}>
                      {val ? <Icon name="checkmark" size={15} color="#FFFFFF" /> : <Text style={{ color: c.muted, fontSize: 13, fontWeight: "700" }}>{n}</Text>}
                    </View>
                    <Text style={{ color: c.text, fontSize: 15.5, fontWeight: "600", flex: 1 }}>{who}</Text>
                    {n === "2" ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Optional</Text> : null}
                  </View>
                  <SignaturePad value={val} onChange={set} />
                </View>
              ))}
              <Button icon="lock-closed" label="Sign and lock" disabled={!st.text.trim() || !st.signature} onPress={() => { save({ locked: true, signedAt: new Date().toISOString() }); success(); }} />
              {!st.text.trim() ? <P muted small>Write the statement first.</P> : !st.signature ? <P muted small>The person giving the statement signs above.</P> : null}
            </View>
          </>
        ) : (
          <>
            <Arrive>
              <View style={{ borderRadius: 22, shadowColor: "#0A8F6A", shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
                <LinearGradient colors={c.hues.green.solid} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Icon name="lock-closed" size={28} color="#FFFFFF" />
                  <View style={{ flex: 1 }}>
                    <Text condensed style={{ color: "#FFFFFF", fontSize: 21, fontWeight: "700" }}>Signed and locked</Text>
                    <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 13.5, lineHeight: 18 }}>{new Date(st.signedAt ?? st.createdAt).toLocaleString()}. Add amendments below; each is dated.</Text>
                  </View>
                </LinearGradient>
              </View>
            </Arrive>
            {st.amendments.map((a, i) => <Card key={i} title={`Amendment ${i + 1}`} badge={new Date(a.at).toLocaleDateString()} body={`${a.text}\n\nAdded ${new Date(a.at).toLocaleString()}`} />)}
            <Field label="New amendment" value={amend} onChangeText={setAmend} multiline />
            <Button small label="Add amendment" disabled={!amend.trim()} onPress={() => { save({ amendments: [...st.amendments, { at: new Date().toISOString(), text: amend.trim() }] }); setAmend(""); }} />
          </>
        )}
        <Button kind="ghost" icon="share-outline" label="Share as PDF" onPress={() => sharePdf(`${st.practice !== false ? "PRACTICE " : ""}${st.kind === "Verbatim" ? "Statement" : "Statement summary"}: ${st.giver || "Unnamed"}`,
          `${st.practice !== false ? `<p style="border:2px solid #B9402E;color:#B9402E;padding:6px;font-weight:bold">PRACTICE: not an official statement. Fictional information only.</p>` : ""}
           <p><b>Case:</b> ${esc(st.caseNumber || "not given")}<br/><b>Role:</b> ${esc(st.role)}<br/><b>Recorded:</b> ${esc(new Date(st.createdAt).toLocaleString())}${st.signedAt ? `<br/><b>Signed:</b> ${esc(new Date(st.signedAt).toLocaleString())}` : ""}</p>
           <p><b>${st.kind === "Verbatim" ? "Verbatim statement" : "Officer's summary (not the person's words)"}:</b></p><p style="white-space:pre-wrap">${esc(st.text)}</p>
           ${st.amendments.map((a, i) => `<p><b>Amendment ${i + 1} (${esc(new Date(a.at).toLocaleString())}):</b> ${esc(a.text)}</p>`).join("")}
           <p>Signature:</p>${signatureSvg(st.signature)}<p>Witnessing officer:</p>${signatureSvg(st.witness)}`).catch((e) => Alert.alert("Couldn't share the PDF", String((e as Error)?.message ?? e)))} />
        <Button kind="ghost" icon="chevron-back" label="All statements" onPress={() => setOpenId(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="statements" />
      <Group footer={authorized ? "Signed statements are locked; corrections are added as dated amendments. Statements stay on this phone and are never sent to an AI service." : "Practice with fictional information. PDFs are marked as practice. Statements stay on this phone and are never sent to an AI service."}>
        <GroupRow icon={authorized ? "shield-checkmark-outline" : "school-outline"} title="Agency-approved statements" sub={authorized ? "Real statements are on" : "Off: practice mode"} toggle={authorized} onToggle={(v) => (v ? confirmAuthorized() : setAuthorized(false))} />
      </Group>
      <Button icon="add" label={authorized ? "New statement" : "New practice statement"} onPress={() => { const s: Statement = { id: uid(), createdAt: new Date().toISOString(), caseNumber: "", giver: "", role: "", kind: "Verbatim", text: "", signature: "", witness: "", amendments: [], locked: false, practice: !authorized }; setList([s, ...list]); setOpenId(s.id); }} />
      {list.length === 0 ? <Empty icon="create-outline" title="No statements yet" text="Signed statements are locked and can be shared as a PDF." /> : (
        <Group title="Saved">
          {list.map((s) => <GroupRow key={s.id} icon={s.locked ? "lock-closed-outline" : "create-outline"} title={s.giver || "Unnamed"} sub={`${s.practice !== false ? "Practice · " : ""}${s.kind} · ${new Date(s.createdAt).toLocaleString()}`} value={s.locked ? "Signed" : "Draft"} onPress={() => setOpenId(s.id)} />)}
        </Group>
      )}
    </Screen>
  );
}
