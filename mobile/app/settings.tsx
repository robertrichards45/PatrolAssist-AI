import * as LocalAuthentication from "expo-local-authentication";
import * as Sharing from "expo-sharing";
import * as Print from "expo-print";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert, Switch, View } from "react-native";
import { api } from "../src/api";
import { useAgency, useSettings } from "../src/context";
import { BUILT_IN_PACKS, importPack, packForAgencyType } from "../src/core/agency";
import { emptyRuleFeedback, emptyStyle, RuleFeedback, StyleProfile } from "../src/core/learning";
import { clearProfile } from "../src/profile";
import { Directory, File, Paths } from "expo-file-system";
import { deleteAll, exportAll, K, useStored, writeKey } from "../src/store";
import { usePalette } from "../src/theme";
import { Button, Card, Chips, Field, H, P, Row, Screen, Text } from "../src/ui";

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = usePalette();
  return <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6 }}><Text style={{ color: c.text, fontSize: 15, flex: 1 }}>{label}</Text><Switch value={value} onValueChange={onChange} /></View>;
}

export default function Settings() {
  const { profile, pack, imported, setImported } = useAgency();
  const [s, set] = useSettings();
  const [style, setStyle] = useStored<StyleProfile>(K.style, emptyStyle());
  const [rules, setRules] = useStored<RuleFeedback>(K.ruleFeedback, emptyRuleFeedback());
  const [packJson, setPackJson] = useState("");
  const [creds, setCreds] = useState({ email: "", password: "", code: "" });
  const [needCode, setNeedCode] = useState(false);
  const [fb, setFb] = useState({ category: "Feature request", message: "" });
  const learned = Object.entries(style.phrases).filter(([, v]) => v.count >= 2);

  return (
    <Screen>
      <Stack.Screen options={{ title: "Settings" }} />
      <H>Agency</H>
      <Card title={pack.label} body={`Wording: ${pack.terms.officer} · ${pack.terms.report} · ${pack.terms.supervisor}\nRights advisement reference: ${pack.rightsAdvisement}${pack.notes ? `\n${pack.notes}` : ""}`} badge={pack.source === "imported" ? "Department pack" : "Built-in"} />
      <Card title="Import your department's pack" body={'Your department can provide a JSON pack that sets its wording, report sections and incident types, e.g. {"label":"Springfield PD","terms":{"supervisor":"Watch Commander"}}'}>
        <Field label="Pack JSON" value={packJson} onChangeText={setPackJson} multiline autoCapitalize="none" />
        <Row wrap>
          <Button small label="Import" disabled={!packJson.trim()} onPress={() => {
            try { const { pack: p, warnings } = importPack(packForAgencyType(profile?.agencyType ?? ""), JSON.parse(packJson)); setImported(p); setPackJson(""); Alert.alert("Pack imported", warnings.length ? warnings.join("\n") : p.label); }
            catch (e) { Alert.alert("Couldn't import", (e as Error).message); }
          }} />
          {imported && <Button small kind="ghost" label="Use built-in pack" onPress={() => setImported(null)} />}
        </Row>
      </Card>
      <Button kind="ghost" label="Change agency, jurisdictions or role" onPress={async () => { await clearProfile(); router.replace("/onboarding"); }} />

      <H>Writing</H>
      <Field label="Your name for third-person reports (optional)" value={s.officerName} onChangeText={(v) => set({ officerName: v })} />
      <Chips options={["first", "third"] as const} value={s.person} onChange={(v) => set({ person: v })} labels={{ first: "First person (I)", third: "Third person" }} />
      <Chips options={["24h", "12h"] as const} value={s.timeFormat} onChange={(v) => set({ timeFormat: v })} labels={{ "24h": "24-hour (1405 hours)", "12h": "12-hour (2:05 PM)" }} />
      <Card title="What the app has learned from your edits" body={learned.length ? learned.map(([k, v]) => `"${k}" becomes "${v.replacement}" (${v.count} times)`).join("\n") : "Nothing yet. When you change the same wording at least twice, new drafts will use your version."}>
        <Row wrap>
          {learned.length > 0 && <Button small kind="ghost" label="Forget learned wording" onPress={() => setStyle(emptyStyle())} />}
          {Object.keys(rules.dismissed).length > 0 && <Button small kind="ghost" label="Un-mute review checks" onPress={() => setRules({ ...rules, dismissed: {} })} />}
        </Row>
      </Card>

      <H>Security</H>
      <Toggle label="Require Face ID / passcode to open" value={s.biometricLock} onChange={async (v) => {
        if (v) {
          const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
          if (!ok) return Alert.alert("Not available", "Set up Face ID, Touch ID or a passcode on this phone first.");
          const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Turn on app lock" });
          if (!r.success) return;
        }
        set({ biometricLock: v });
      }} />
      <Toggle label="Reminders and notifications" value={s.notificationsOn} onChange={(v) => set({ notificationsOn: v })} />

      <H>Server</H>
      <P muted small>Needed for AI writing, the assistant, law updates and the Updates feed. Everything else works offline.</P>
      <Field label="Server address" value={s.serverUrl} onChangeText={(v) => set({ serverUrl: v.trim() })} placeholder="https://your-patrolassist-server" autoCapitalize="none" keyboardType="url" />
      <Field label="Email" value={creds.email} onChangeText={(v) => setCreds({ ...creds, email: v })} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Password" value={creds.password} onChangeText={(v) => setCreds({ ...creds, password: v })} secureTextEntry />
      {needCode && <Field label="Authenticator code" value={creds.code} onChangeText={(v) => setCreds({ ...creds, code: v })} keyboardType="number-pad" />}
      <Row wrap>
        <Button small label="Sign in" disabled={!s.serverUrl || !creds.email || !creds.password} onPress={async () => { try { const r = await api.login(creds.email, creds.password, creds.code); set({ token: r.token }); setCreds({ email: "", password: "", code: "" }); setNeedCode(false); Alert.alert("Signed in"); } catch (e) { if ((e as Error).message === "mfa_required") { setNeedCode(true); Alert.alert("Enter your authenticator code"); } else Alert.alert("Sign-in failed", (e as Error).message); } }} />
        <Button small kind="ghost" label="Create account" disabled={!s.serverUrl || !creds.email || creds.password.length < 10} onPress={async () => { try { const r = await api.register(creds.email, creds.password); set({ token: r.token }); setCreds({ email: "", password: "", code: "" }); Alert.alert("Account created"); } catch (e) { Alert.alert("Couldn't create account", (e as Error).message); } }} />
        <Button small kind="ghost" label="Test connection" disabled={!s.serverUrl} onPress={async () => { try { await api.health(); Alert.alert("Connected"); } catch (e) { Alert.alert("No connection", (e as Error).message); } }} />
        {s.token ? <Button small kind="ghost" label="Sign out" onPress={() => set({ token: "" })} /> : null}
      </Row>
      {s.token ? <Row wrap><Button small kind="ghost" label="Plan & usage" onPress={() => router.push("/plan")} /><Button small kind="ghost" label="Two-step sign-in" onPress={() => router.push("/mfa")} /><Button small kind="ghost" label="Department" onPress={() => router.push("/department")} /></Row> : null}
      {s.token ? (
        <Button small kind="danger" label="Delete my account" onPress={() => Alert.alert(
          "Delete your account?",
          "Your account on this server is deleted, with your sign-ins, AI usage history and department membership. Feedback you sent stays, without your name. Reports and notes on this phone aren't affected. This can't be undone.",
          [{ text: "Cancel", style: "cancel" },
           { text: "Delete account", style: "destructive", onPress: async () => { try { await api.deleteAccount(); set({ token: "" }); Alert.alert("Account deleted"); } catch (e) { Alert.alert("Couldn't delete the account", `${(e as Error).message} Try again, or ask your agency's administrator.`); } } }],
        )} />
      ) : null}

      <H>Feedback</H>
      <Chips options={["Feature request", "Incorrect law reference", "Outdated information", "Broken link", "Training feedback", "Accessibility", "Technical issue"] as const} value={fb.category as "Feature request"} onChange={(v) => setFb({ ...fb, category: v })} />
      <Field label="Message" value={fb.message} onChangeText={(v) => setFb({ ...fb, message: v })} multiline placeholder="Don't include real case details or personal information." />
      <Button small label="Send feedback" disabled={!fb.message.trim()} onPress={async () => { try { await api.feedback(fb.category, fb.message); setFb({ ...fb, message: "" }); Alert.alert("Thanks — sent."); } catch (e) { Alert.alert("Couldn't send", (e as Error).message); } }} />

      <H>Your data</H>
      <P muted small>Your reports, notes, training and settings are stored on this phone.</P>
      <Button kind="ghost" icon="shield-outline" label="Privacy" onPress={() => router.push("/privacy")} />
      <Button kind="ghost" label="Export my data" onPress={async () => {
        const data = await exportAll();
        const { uri } = await Print.printToFileAsync({ html: `<pre style="font-size:8pt;white-space:pre-wrap">${JSON.stringify(data, null, 1).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]!))}</pre>` });
        await Sharing.shareAsync(uri, { mimeType: "application/pdf" });
      }} />
      <Button kind="danger" label="Delete all data on this phone" onPress={() => Alert.alert("Delete everything?", "Reports, notes, training progress and settings will be removed. This can't be undone.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: async () => { try { for (const f of new Directory(Paths.document).list()) if (f instanceof File && f.name.startsWith("scan-")) f.delete(); } catch { /* no scans */ } await deleteAll(); await clearProfile(); await writeKey(K.settings, {}); router.replace("/onboarding"); } },
      ])} />
      <P muted small>Built-in packs: {BUILT_IN_PACKS.length}. PatrolAssist AI is not affiliated with or endorsed by any government agency.</P>
    </Screen>
  );
}
