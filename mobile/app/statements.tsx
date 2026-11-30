import { Stack } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { esc, sharePdf } from "../src/pdf";
import { SignaturePad, signatureSvg } from "../src/SignaturePad";
import { K, uid, useStored } from "../src/store";
import { Arrive, Button, Card, Chips, Empty, Field, H, Item, P, Row, Screen, success } from "../src/ui";

type Amendment = { at: string; text: string };
type Statement = { id: string; createdAt: string; caseNumber: string; giver: string; role: string; kind: "Verbatim" | "Summary"; text: string; signature: string; witness: string; amendments: Amendment[]; locked: boolean; signedAt?: string; practice?: boolean };

export default function Statements() {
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
            <Card title="Signature of person giving statement"><SignaturePad value={st.signature} onChange={(v) => save({ signature: v })} /></Card>
            <Card title="Witnessing officer signature"><SignaturePad value={st.witness} onChange={(v) => save({ witness: v })} /></Card>
            <Button label="Sign and lock" disabled={!st.text.trim() || !st.signature} onPress={() => { save({ locked: true, signedAt: new Date().toISOString() }); success(); }} />
          </>
        ) : (
          <>
            <Arrive><Card tone="success" icon="lock-closed-outline" title="Signed and locked" body={`Signed ${new Date(st.signedAt ?? st.createdAt).toLocaleString()}. The original can't be changed. Add amendments below; each is dated.`} /></Arrive>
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
           <p>Signature:</p>${signatureSvg(st.signature)}<p>Witnessing officer:</p>${signatureSvg(st.witness)}`)} />
        <Button kind="ghost" icon="chevron-back" label="All statements" onPress={() => setOpenId(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Statements" }} />
      {authorized ? (
        <P muted small>Statements stay on this phone and are never sent to an AI service. Signed statements are locked; corrections are added as dated amendments.</P>
      ) : (
        <Card icon="school-outline" title="Practice mode" body="Practice taking statements with fictional information. PDFs are marked as practice. Statements stay on this phone and are never sent to an AI service.">
          <Row wrap><Button small kind="ghost" label="My agency approved real statements" onPress={confirmAuthorized} /></Row>
        </Card>
      )}
      <Button icon="add" label={authorized ? "New statement" : "New practice statement"} onPress={() => { const s: Statement = { id: uid(), createdAt: new Date().toISOString(), caseNumber: "", giver: "", role: "", kind: "Verbatim", text: "", signature: "", witness: "", amendments: [], locked: false, practice: !authorized }; setList([s, ...list]); setOpenId(s.id); }} />
      {authorized && <Button small kind="ghost" label="Switch back to practice mode" onPress={() => setAuthorized(false)} />}
      <H>Saved</H>
      {list.length === 0 ? <Empty icon="create-outline" title="No statements yet" text="Tap New statement to take one. Signed statements are locked and can be shared as a PDF." /> : list.map((s) => <Item key={s.id} title={s.giver || "Unnamed"} sub={`${s.practice !== false ? "Practice, " : ""}${s.kind.toLowerCase()}, ${new Date(s.createdAt).toLocaleString()}`} right={s.locked ? "Signed" : "Draft"} onPress={() => setOpenId(s.id)} />)}
    </Screen>
  );
}
