import { router, useLocalSearchParams } from "expo-router";
import { createAudioPlayer, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import * as Clipboard from "expo-clipboard";
import * as Speech from "expo-speech";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Pressable, TextInput, View } from "react-native";
import { AgentMsg, api, NetworkError, OfflineError } from "../../src/api";
import { askAgent, Effect } from "../../src/agent";
import { useAgency, useSettings } from "../../src/context";
import { emptyLibrary, LawLibrary } from "../../src/core/lawSync";
import { searchLaw } from "../../src/core/lawSearch";
import { K, useStored } from "../../src/store";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { elevation, FONTS, RADIUS, usePalette } from "../../src/theme";
import { Button, Empty, Group, GroupRow, Icon, Row, Screen, tap, Text } from "../../src/ui";

type LawHit = { key: string; citation: string; title: string; jurisdiction: string; excerpt: string };
type Msg = { role: "user" | "assistant"; content: string; action?: { label: string; href: string }; cites?: string[]; laws?: LawHit[]; effects?: Effect[] };

const SUGGEST = ["Guy pulled his arm away when I went to cuff him. What can I charge?", "Start a report: shoplifter at the corner store, loss prevention saw him conceal a phone", "Remind me about court on the 14th for the Miller case", "What do I need to document on a domestic?", "Run me through a traffic stop scenario"];
const jName = (code: string) => code === "US-FED" ? "Federal" : code === "US-MIL" ? "Military (UCMJ)" : JURISDICTIONS.find((j) => j.code === code)?.name ?? code;
/** Strip question framing so the law search sees the subject: "What's the law on resisting arrest?" -> "resisting arrest". */
export const lawQuery = (q: string) => q.toLowerCase()
  .replace(/[?!.]/g, " ")
  .replace(/\b(what('?s| is| are)|is it (illegal|legal|a crime) to|can (i|an officer|a person|someone)|tell me( about)?|explain|look ?up|find|the law (on|for|about)|laws? (on|for|about)|statute (on|for)|in (texas|florida|north carolina|virginia|washington|arizona|ohio|colorado|pennsylvania|missouri|michigan|wisconsin|minnesota)|under (state|federal) law|please)\b/g, " ")
  .replace(/\s+/g, " ").trim() || q;

/** First words of the official text, verbatim, cut at a word boundary. */
const excerpt = (t: string, n = 220) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(" ", n)) + " …");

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
  if (/\b(statement)\b/.test(t)) return go("Statements records verbatim or summary statements with signatures, locked once signed.", "Open statements", "/statements");
  return null;
}

export default function Assistant() {
  const { profile, pack } = useAgency();
  const [settings, setSettings] = useSettings();
  // Federal law applies everywhere in the U.S., so it's always searchable.
  const military = (pack?.suggestedJurisdictions ?? []).includes("US-MIL");
  const juris = [...new Set([...(profile?.jurisdictions ?? []), "US-FED", ...(military ? ["US-MIL"] : [])])];
  const [lib] = useStored<LawLibrary>(K.lawLibrary, emptyLibrary(juris));
  const [msgs, setMsgs] = useStored<Msg[]>(K.assistant, []);
  const [transcript, setTranscript] = useStored<AgentMsg[]>(K.agentTranscript, []);
  const [q, setQ] = useState("");
  const { q: asked, voice } = useLocalSearchParams<{ q?: string; voice?: string }>();
  const askedRef = useRef<string | undefined>(undefined);
  const voiceRef = useRef<string | undefined>(undefined);
  useEffect(() => { if (asked && askedRef.current !== asked) { askedRef.current = asked; void send(asked); } }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const playerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const continuousRef = useRef(Boolean(settings.continuousVoice));
  continuousRef.current = Boolean(settings.continuousVoice);

  function stopVoice() {
    Speech.stop();
    setSpeaking(false);
    try { playerRef.current?.pause(); playerRef.current?.remove(); } catch { /* ignore */ }
    playerRef.current = null;
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active") {
        stopVoice();
        if (listening) { setListening(false); void recorder.stop().catch(() => undefined); }
      }
    });
    return () => { sub.remove(); stopVoice(); };
  }, [listening]); // eslint-disable-line react-hooks/exhaustive-deps

  async function speakNatural(text: string) {
    stopVoice();
    setSpeaking(true);
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = await api.aiSpeak(text, settings.voice ?? "onyx");
      const p = createAudioPlayer({ uri });
      playerRef.current = p;
      const sub = p.addListener("playbackStatusUpdate", (st) => {
        if (st.didJustFinish) {
          sub.remove();
          stopVoice();
          if (continuousRef.current) void toggleMic();
        }
      });
      p.play();
    } catch {
      Speech.speak(text, {
        rate: 1.0,
        onDone: () => { setSpeaking(false); if (continuousRef.current) void toggleMic(); },
        onStopped: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
    }
  }

  async function toggleMic() {
    if (listening) {
      setListening(false);
      setTranscribing(true);
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) throw new Error("No audio captured");
        const res = await api.aiTranscribe(uri);
        if (res.text.trim()) {
          void send(res.text.trim());
        } else {
          Alert.alert("Didn't catch that", "Speak clearly and try again.");
        }
      } catch (e) {
        Alert.alert("Voice input unavailable", (e as Error).message);
      } finally {
        setTranscribing(false);
      }
      return;
    }
    stopVoice();
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Microphone access is off", "Turn on Microphone in iOS Settings → PatrolAssist to talk to the Assistant.");
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setListening(true);
  }

  useEffect(() => {
    if (voice === "1" && voiceRef.current !== "1") {
      voiceRef.current = "1";
      void toggleMic();
    }
  }, [voice]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(asked?: string) {
    const text = (asked ?? q).trim(); if (!text) return;
    setQ("");
    const history: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs(history);
    // Conversational AI with actions when a server is connected. Without one, quick routing and the
    // official text on this phone still answer.
    setBusy(true);
    try {
      const turn = await askAgent([...transcript, { role: "user", content: text }], lib, juris, pack.label);
      setTranscript(turn.transcript.slice(-60));
      setMsgs([...history, { role: "assistant", content: turn.text, laws: turn.laws, effects: turn.effects }]);
      if (settings.autoSpeak) void speakNatural(turn.text);
      const go = [...turn.effects].reverse().find((e) => e.go);
      if (go) router.push((go.params ? { pathname: go.href, params: go.params } : go.href) as never);
    } catch (e) {
      const offline = e instanceof OfflineError || e instanceof NetworkError;
      const local = route(text);
      if (local) return setMsgs([...history, local]);
      // Same search as Law Lookup. Nothing is paraphrased or invented: only official text from the phone.
      const laws = searchLaw(lib, lawQuery(text), juris).map((f) => f.entry).filter((x): x is NonNullable<typeof x> => !!x).slice(0, 3);
      const hits: LawHit[] = laws.map((l) => ({ key: `${l.current.jurisdiction}|${l.current.citation}`, citation: l.current.citation, title: l.current.title, jurisdiction: l.current.jurisdiction, excerpt: excerpt(l.current.official_text) }));
      const content = hits.length
        ? `${offline ? "No connection, so here's" : "The AI is unavailable right now, so here's"} what matches in your law library. The excerpts are the official text; open one to read all of it.`
        : offline ? "No connection right now. I couldn't find a matching law on this phone. Try the words the statute would use, or a citation." : `The assistant is unavailable: ${(e as Error).message}`;
      setMsgs([...history, { role: "assistant", content, laws: hits }]);
    } finally { setBusy(false); }
  }

  const c = usePalette();
  const visibleMsgs = msgs.slice(-30);
  const lastUser = [...msgs].reverse().find((m) => m.role === "user")?.content;
  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
        <Text style={{ color: c.muted, fontSize: 12.5, flex: 1 }} numberOfLines={1}>
          {juris.map(jName).join(" · ")}
        </Text>
        <Button small kind={settings.autoSpeak ? "primary" : "ghost"} icon="volume-high-outline" label={settings.autoSpeak ? "Voice on" : "Voice"} onPress={() => { const next = !settings.autoSpeak; setSettings({ autoSpeak: next, ...(next ? {} : { continuousVoice: false }) }); if (!next) stopVoice(); }} />
        <Button small kind={settings.continuousVoice ? "primary" : "ghost"} icon="infinite-outline" label="Hands-free" onPress={() => { const next = !settings.continuousVoice; setSettings({ continuousVoice: next, ...(next ? { autoSpeak: true } : {}) }); }} />
        {msgs.length > 0 && (
          <Button small kind="ghost" icon="add-outline" label="New chat" onPress={() => { stopVoice(); setMsgs([]); setTranscript([]); }} />
        )}
      </View>
      {msgs.length === 0 ? (
        <>
          <Empty icon="chatbubble-ellipses-outline" title="PatrolAssist Legal Reference" text="Ask in plain language. Answers are grounded in verified statutes and case law, and do not replace agency policy, supervisors, or legal counsel." />
          <Group title="Example queries">
            {SUGGEST.map((t) => (
              <GroupRow key={t} icon="sparkles-outline" hue="violet" title={t} titleLines={2} onPress={() => { void send(t); }} />
            ))}
          </Group>
        </>
      ) : visibleMsgs.map((m, i) => m.role === "user" ? (
        <View key={i} style={{ alignSelf: "flex-end", maxWidth: "86%", backgroundColor: c.accent, borderRadius: RADIUS.panel, paddingHorizontal: 14, paddingVertical: 10 }}>
          <Text style={{ color: c.onAccent, fontSize: 15.5, lineHeight: 21 }}>{m.content}</Text>
        </View>
      ) : (
        <View key={i} style={[{ alignSelf: "stretch", gap: 10, backgroundColor: c.card, borderRadius: RADIUS.panel, borderWidth: 1, borderColor: c.border, padding: 14 }, elevation(c)]}>
          <Text selectable style={{ color: c.text, fontSize: 15.5, lineHeight: 22 }}>{m.content}</Text>
          {m.laws?.map((l) => (
            <Pressable key={l.key} onPress={() => { tap(); router.push({ pathname: "/law", params: { cite: l.key } }); }} accessibilityRole="button" accessibilityLabel={`Open ${l.citation}`}
              style={({ pressed }) => ({ borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: 12, paddingVertical: 4, gap: 3, opacity: pressed ? 0.7 : 1 })}>
              <Text condensed style={{ color: c.text, fontSize: 17, fontWeight: "600" }}>{l.citation}</Text>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: "500" }}>{l.title}{juris.length > 2 ? `, ${jName(l.jurisdiction)}` : ""}</Text>
              <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 19 }}>{l.excerpt}</Text>
            </Pressable>
          ))}
          {m.cites?.length ? <Text style={{ color: c.muted, fontSize: 12.5, lineHeight: 18 }}>{`Sources:\n${m.cites.join("\n")}`}</Text> : null}
          <Row wrap>
            {m.action ? <Button small label={m.action.label} onPress={() => router.push(m.action!.href as never)} /> : null}
            {m.effects?.filter((e, k, a) => a.findIndex((x) => x.label === e.label) === k).map((e) => <Button key={e.label} small label={e.label} onPress={() => router.push((e.params ? { pathname: e.href, params: e.params } : e.href) as never)} />)}
            <Button small kind="ghost" icon="copy-outline" label="Copy" onPress={() => void Clipboard.setStringAsync(m.content)} />
            <Button small kind="ghost" icon="volume-high-outline" label="Speak" onPress={() => void speakNatural(m.content + (m.laws?.length ? " " + m.laws.map((l) => `${l.citation}, ${l.title}.`).join(" ") : ""))} />
            {i === visibleMsgs.length - 1 && lastUser && !busy ? (
              <Button small kind="ghost" icon="refresh-outline" label="Regenerate" onPress={() => { setMsgs(msgs.slice(0, -1)); void send(lastUser); }} />
            ) : null}
          </Row>
        </View>
      ))}
      {(busy || transcribing) && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
          <ActivityIndicator size="small" color={c.accent} />
          <Text style={{ color: c.muted, fontSize: 14 }}>{transcribing ? "Transcribing voice…" : "Working on it…"}</Text>
        </View>
      )}
      {speaking && (
        <Pressable onPress={() => { tap(); stopVoice(); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accent, borderRadius: RADIUS.control, padding: 10 }}>
          <Icon name="volume-high" size={18} color={c.accentText} />
          <Text style={{ color: c.accentText, fontSize: 13.5, fontWeight: "700", flex: 1 }}>Speaking… Tap to interrupt</Text>
          <Icon name="close-circle" size={18} color={c.accentText} />
        </Pressable>
      )}
      {listening && (
        <Pressable onPress={() => void toggleMic()} style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.dangerSoft, borderWidth: 1, borderColor: c.danger, borderRadius: RADIUS.control, padding: 12 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger }} />
          <Text style={{ color: c.danger, fontSize: 14, fontWeight: "700", flex: 1 }}>Listening… Describe what happened, then tap to send</Text>
          <Icon name="stop-circle" size={20} color={c.danger} />
        </Pressable>
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 4 }}>
        <Pressable onPress={() => { tap(); void toggleMic(); }} disabled={busy || transcribing} accessibilityRole="button" accessibilityLabel={listening ? "Stop recording and send" : "Talk to Assistant"}
          style={{ width: 50, height: 50, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", backgroundColor: listening ? c.danger : c.cardAlt, borderWidth: 1, borderColor: listening ? c.danger : c.border }}>
          <Icon name={listening ? "stop" : "mic"} size={22} color={listening ? "#FFFFFF" : c.accentText} />
        </Pressable>
        <TextInput value={q} onChangeText={setQ} multiline placeholder="Ask, or tap Mic to speak…" placeholderTextColor={c.faint} accessibilityLabel="Ask PatrolAssist" selectionColor={c.accent}
          onSubmitEditing={() => void send()} blurOnSubmit returnKeyType="send"
          style={{ flex: 1, minHeight: 50, maxHeight: 140, backgroundColor: c.card, color: c.text, borderWidth: 1, borderColor: c.border, borderRadius: RADIUS.control, paddingHorizontal: 13, paddingTop: 13, paddingBottom: 13, fontSize: 16, fontFamily: FONTS.regular }} />
        <Pressable onPress={() => { tap(); void send(); }} disabled={busy || transcribing || !q.trim()} accessibilityRole="button" accessibilityLabel="Send"
          style={{ width: 50, height: 50, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", backgroundColor: busy || transcribing || !q.trim() ? c.cardAlt : c.accent }}>
          <Icon name="arrow-up" size={22} color={busy || transcribing || !q.trim() ? c.faint : c.onAccent} />
        </Pressable>
      </View>
      {msgs.length > 0 && <Button small kind="ghost" label="Clear conversation" onPress={() => { Speech.stop(); setMsgs([]); setTranscript([]); }} />}
    </Screen>
  );
}
