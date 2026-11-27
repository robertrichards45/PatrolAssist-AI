import { Stack } from "expo-router";
import { useState } from "react";
import { esc, sharePdf } from "../src/pdf";
import { SignaturePad, signatureSvg } from "../src/SignaturePad";
import { K, uid, useStored } from "../src/store";
import { Button, Card, Chips, Empty, Field, H, Item, P, Screen } from "../src/ui";

type Amendment = { at: string; text: string };
type Statement = { id: string; createdAt: string; caseNumber: string; giver: string; role: string; kind: "Verbatim" | "Summary"; text: string; signature: string; witness: string; amendments: Amendment[]; locked: boolean };

export default function Statements() {
  const [list, setList] = useStored<Statement[]>(K.statements, []);
  const [openId, setOpenId] = useState<string | null>(null);
  const [amend, setAmend] = useState("");
  const st = list.find((x) => x.id === openId);
  const save = (p: Partial<Statement>) => setList(list.map((x) => (x.id === openId ? { ...x, ...p } : x)));

  if (st) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Statement" }} />
        <Card tone="warn" title="Demonstration mode" body="Use fictional information only until your agency authorizes this app for real witness statements." />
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
            <Button label="Sign and lock" disabled={!st.text.trim() || !st.signature} onPress={() => save({ locked: true })} />
          </>
        ) : (
          <>
            <Card tone="accent" title="Locked" body={`Signed ${new Date(st.createdAt).toLocaleString()}. The original can't be changed; add amendments below.`} />
            {st.amendments.map((a, i) => <Card key={i} title={`Amendment ${i + 1} · ${new Date(a.at).toLocaleString()}`} body={a.text} />)}
            <Field label="New amendment" value={amend} onChangeText={setAmend} multiline />
            <Button small label="Add amendment" disabled={!amend.trim()} onPress={() => { save({ amendments: [...st.amendments, { at: new Date().toISOString(), text: amend.trim() }] }); setAmend(""); }} />
          </>
        )}
        <Button kind="ghost" label="Share as PDF" onPress={() => sharePdf(`${st.kind === "Verbatim" ? "Statement" : "Statement summary"} — ${st.giver || "Unnamed"}`,
          `<p><b>Case:</b> ${esc(st.caseNumber || "—")} · <b>Role:</b> ${esc(st.role)} · <b>Recorded:</b> ${esc(new Date(st.createdAt).toLocaleString())}</p>
           <p><b>${st.kind === "Verbatim" ? "Verbatim statement" : "Officer's summary (not the person's words)"}:</b></p><p style="white-space:pre-wrap">${esc(st.text)}</p>
           ${st.amendments.map((a, i) => `<p><b>Amendment ${i + 1} (${esc(new Date(a.at).toLocaleString())}):</b> ${esc(a.text)}</p>`).join("")}
           <p>Signature:</p>${signatureSvg(st.signature)}<p>Witnessing officer:</p>${signatureSvg(st.witness)}`)} />
        <Button kind="ghost" label="All statements" onPress={() => setOpenId(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Statements" }} />
      <Card tone="warn" title="Demonstration mode" body="Practice taking statements with fictional information. Statements stay on this phone and are never sent to an AI service." />
      <Button label="New statement" onPress={() => { const s: Statement = { id: uid(), createdAt: new Date().toISOString(), caseNumber: "", giver: "", role: "", kind: "Verbatim", text: "", signature: "", witness: "", amendments: [], locked: false }; setList([s, ...list]); setOpenId(s.id); }} />
      <H>Saved</H>
      {list.length === 0 ? <Empty text="No statements." /> : list.map((s) => <Item key={s.id} title={s.giver || "Unnamed"} sub={`${s.kind} · ${new Date(s.createdAt).toLocaleString()}`} right={s.locked ? "Signed" : "Draft"} onPress={() => setOpenId(s.id)} />)}
    </Screen>
  );
}
