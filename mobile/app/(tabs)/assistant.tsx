import { router } from "expo-router";
import * as Speech from "expo-speech";
import { useState } from "react";
import { api, OfflineError } from "../../src/api";
import { useAgency } from "../../src/context";
import { emptyLibrary, LawLibrary, searchLocal } from "../../src/core/lawSync";
import { K, useStored } from "../../src/store";
import { Button, Card, Field, P, Row, Screen } from "../../src/ui";

type Msg = { role: "user" | "assistant"; content: string; action?: { label: string; href: string }; cites?: string[] };

/** Local intent routing works offline; anything else goes to the server AI (grounded in verified sources). */
function route(q: string): Msg | null {
  const t = q.toLowerCase();
  const go = (content: string, label: string, href: string): Msg => ({ role: "assistant", content, action: { label, href } });
  if (/\b(write|start|draft|new)\b.*\breport\b|\bnarrative\b/.test(t)) return go("Let's start a report. Pick the incident type and enter your facts — I'll build the narrative from them.", "Open Report Writer", "/reports");
  if (/\b(review|check|inspect)\b.*\breport\b/.test(t)) return go("Open your report and use the Review tab for a quality check.", "Open reports", "/reports");
  if (/\b(checklist|paperwork|what do i need|documentation)\b/.test(t)) return go("The incident guide lists what to document for each incident type.", "Open incident guide", "/incidents");
  if (/\b(train|scenario|practice|quiz|flash ?cards?|lesson|study)\b/.test(t)) return go("Training picks scenarios in your weakest areas, and lessons come back right before you'd forget them.", "Open training", "/training");
  if (/\b(cert|qualification|expire|expiration|renew|cpr|qual)\b/.test(t)) return go("Your qualifications and reminders are here.", "Open qualifications", "/quals");
  if (/\b(court date|notebook|note|remind)\b/.test(t)) return go("Add it to your shift notebook — dated items get a reminder.", "Open notebook", "/notebook");
  if (/\b(overtime|shift length|convert|mph|calculat)\b/.test(t)) return go("The calculators handle shift length, overtime, dates, time and unit conversions.", "Open calculators", "/calc");
  if (/\b(diagram|sketch|crash drawing)\b/.test(t)) return go("Open the diagram editor to sketch the scene.", "Open diagrams", "/diagram");
  if (/\b(form|inventory|receipt|chain of custody)\b/.test(t)) return go("Forms has generic templates and your own.", "Open forms", "/forms");
  if (/\b(statement)\b/.test(t)) return go("Statements runs in demonstration mode until your agency authorizes it.", "Open statements", "/statements");
  return null;
}

export default function Assistant() {
  const { profile, pack } = useAgency();
  // Federal law applies everywhere in the U.S., so it's always searchable.
  const juris = [...new Set([...(profile?.jurisdictions ?? []), "US-FED"])];
  const [lib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary(juris));
  const [msgs, setMsgs] = useStored<Msg[]>(K.assistant, []);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    const text = q.trim(); if (!text) return;
    setQ("");
    const history: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs(history);
    const local = route(text);
    if (local) return setMsgs([...history, local]);

    const laws = searchLocal(lib, text, juris).slice(0, 3);
    setBusy(true);
    try {
      const res = await api.aiAssistant(history.slice(-10).map(({ role, content }) => ({ role, content })), juris, pack.label);
      setMsgs([...history, { role: "assistant", content: res.text, cites: res.citations.map((c) => `${c.citation} (${c.jurisdiction}) — ${c.url}${c.verified_at ? `, verified ${c.verified_at.slice(0, 10)}` : ""}`) }]);
    } catch (e) {
      const offline = e instanceof OfflineError;
      const content = laws.length
        ? `From your verified law library:\n\n${laws.map((l) => `${l.current.citation} — ${l.current.title}\nEffective ${l.current.effective_date ?? "—"} · verified ${l.current.verified_at?.slice(0, 10) ?? "—"}`).join("\n\n")}\n\nOpen Law Lookup for the official text.`
        : offline ? "I can open any tool for you offline. For other questions, connect a server in Settings." : `The assistant is unavailable: ${(e as Error).message}`;
      setMsgs([...history, { role: "assistant", content, action: laws.length ? { label: "Open Law Lookup", href: "/law" } : offline ? { label: "Open Settings", href: "/settings" } : undefined }]);
    } finally { setBusy(false); }
  }

  return (
    <Screen>
      <P muted small>Ask about laws in your jurisdictions, documentation or the app. Answers about law cite the official source and the date it was last verified. The assistant doesn't make enforcement decisions or replace your supervisor or legal counsel.</P>
      {msgs.slice(-30).map((m, i) => (
        <Card key={i} title={m.role === "user" ? "You" : "PatrolAssist"} body={m.content + (m.cites?.length ? `\n\nSources:\n${m.cites.join("\n")}` : "")} tone={m.role === "assistant" ? "accent" : undefined}>
          {m.action ? <Button small label={m.action.label} onPress={() => router.push(m.action!.href as never)} /> : null}
          {m.role === "assistant" ? <Button small kind="ghost" label="Read aloud" onPress={() => Speech.speak(m.content, { rate: 1.0 })} /> : null}
        </Card>
      ))}
      <Field label="Ask" value={q} onChangeText={setQ} multiline placeholder="Tap the keyboard microphone to speak" onSubmitEditing={send} />
      <Row>
        <Button label={busy ? "Thinking…" : "Send"} disabled={busy || !q.trim()} onPress={send} />
        {msgs.length > 0 && <Button kind="ghost" label="Clear" onPress={() => { Speech.stop(); setMsgs([]); }} />}
      </Row>
    </Screen>
  );
}
