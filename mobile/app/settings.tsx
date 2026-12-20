import * as LocalAuthentication from "expo-local-authentication";
import { ToolHero } from "../src/premium";
import * as Sharing from "expo-sharing";
import * as Print from "expo-print";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { api, DEFAULT_SETTINGS } from "../src/api";
import { TOOLS } from "../src/tools";
import { useAgency, useSettings } from "../src/context";
import { BUILT_IN_PACKS, importPack, packForAgencyType } from "../src/core/agency";
import { emptyRuleFeedback, emptyStyle, RuleFeedback, StyleProfile } from "../src/core/learning";
import { clearProfile } from "../src/profile";
import { Directory, File, Paths } from "expo-file-system";
import { deleteAll, exportAll, K, useStored, writeKey } from "../src/store";
import { Button, Chips, Field, Group, GroupRow, P, Row, Screen } from "../src/ui";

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

  const [open, setOpen] = useState<"" | "server" | "feedback" | "pack" | "dashboard">("");
  const toggleOpen = (k: typeof open) => setOpen(open === k ? "" : k);
  const pad = { paddingHorizontal: 14, paddingVertical: 12, gap: 10 } as const;
  const activeTools = s.homeTools?.length ? s.homeTools : DEFAULT_SETTINGS.homeTools!;
  const toggleHomeTool = (id: string) => {
    const next = activeTools.includes(id) ? activeTools.filter((x) => x !== id) : [...activeTools, id];
    set({ homeTools: next.length ? next : ["law"] });
  };
  const moveHomeTool = (id: string, dir: -1 | 1) => {
    const idx = activeTools.indexOf(id);
    if (idx < 0 || idx + dir < 0 || idx + dir >= activeTools.length) return;
    const next = [...activeTools];
    [next[idx], next[idx + dir]] = [next[idx + dir], next[idx]];
    set({ homeTools: next });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="settings" />

      <Group title="Agency">
        <GroupRow icon="business-outline" title="Agency" value={pack.label} />
        <GroupRow icon="text-outline" title="Wording" value={`${pack.terms.officer} · ${pack.terms.report}`} />
        <GroupRow icon="swap-horizontal-outline" title="Change agency, jurisdictions or role" onPress={async () => { await clearProfile(); router.replace("/onboarding"); }} />
      </Group>

      <Group title="Writing" footer={learned.length ? undefined : "When you change the same wording twice, new drafts use your version."}>
        <View style={pad}>
          <Field label="Your name for third-person reports" value={s.officerName} onChangeText={(v) => set({ officerName: v })} placeholder="Optional" />
          <Field label="Unit or call sign" hint="Shown on your duty card on Home." value={s.callSign ?? ""} onChangeText={(v) => set({ callSign: v })} placeholder="Optional, e.g. 4-Adam-12" autoCapitalize="characters" />
          <Chips options={["first", "third"] as const} value={s.person} onChange={(v) => set({ person: v })} labels={{ first: "First person (I)", third: "Third person" }} />
          <Chips options={["24h", "12h"] as const} value={s.timeFormat} onChange={(v) => set({ timeFormat: v })} labels={{ "24h": "24-hour (1405 hours)", "12h": "12-hour (2:05 PM)" }} />
          <Chips options={["system", "dark", "light"] as const} value={s.theme ?? "system"} onChange={(v) => set({ theme: v })} labels={{ system: "System theme", dark: "Night (Dark)", light: "Daylight (Light)" }} />
          <Chips options={["steel", "slate", "amber", "green"] as const} value={s.accent ?? "steel"} onChange={(v) => set({ accent: v })} labels={{ steel: "Steel blue", slate: "Slate", amber: "Amber", green: "Emerald" }} />
          <Chips options={["comfortable", "compact"] as const} value={s.density ?? "comfortable"} onChange={(v) => set({ density: v })} labels={{ comfortable: "Comfortable", compact: "Compact" }} />
          <Chips options={["default", "large"] as const} value={s.textScale ?? "default"} onChange={(v) => set({ textScale: v })} labels={{ default: "Text: Standard", large: "Text: Large" }} />
          <Chips options={["home", "laws", "assistant", "tools"] as const} value={s.defaultTab ?? "home"} onChange={(v) => set({ defaultTab: v })} labels={{ home: "Start: Home", laws: "Start: Laws", assistant: "Start: Assistant", tools: "Start: Tools" }} />
          <Chips options={["concise", "detailed"] as const} value={s.aiDetail ?? "concise"} onChange={(v) => set({ aiDetail: v })} labels={{ concise: "AI: Concise", detailed: "AI: Detailed" }} />
          <Chips options={["onyx", "nova", "alloy", "echo", "sage"] as const} value={s.voice ?? "onyx"} onChange={(v) => set({ voice: v })} labels={{ onyx: "Voice: Onyx", nova: "Nova", alloy: "Alloy", echo: "Echo", sage: "Sage" }} />
        </View>
        <GroupRow icon="grid-outline" title="Customize Home tools" value={`${activeTools.length} shown`} onPress={() => toggleOpen("dashboard")} />
        {open === "dashboard" ? (
          <View style={pad}>
            <P muted small>Show, hide, or reorder tools on your Home dashboard.</P>
            {activeTools.map((id, i) => {
              const t = TOOLS.find((x) => x.id === id);
              if (!t) return null;
              return (
                <Row key={id} wrap>
                  <Button small kind="ghost" label="↑" disabled={i === 0} onPress={() => moveHomeTool(id, -1)} />
                  <Button small kind="ghost" label="↓" disabled={i === activeTools.length - 1} onPress={() => moveHomeTool(id, 1)} />
                  <Button small label={`✓ ${t.title}`} onPress={() => toggleHomeTool(id)} />
                </Row>
              );
            })}
            <Row wrap>
              {TOOLS.filter((t) => !activeTools.includes(t.id) && !["settings", "department", "policies", "plan"].includes(t.id)).map((t) => (
                <Button key={t.id} small kind="ghost" label={`+ ${t.title}`} onPress={() => toggleHomeTool(t.id)} />
              ))}
            </Row>
          </View>
        ) : null}
        <GroupRow icon="refresh-outline" title="Reset customization to defaults" onPress={() => Alert.alert("Reset customization?", "Resets theme, accent, layout, text size, startup tab, and Home shortcuts. Your reports, notes, and account stay untouched.", [
          { text: "Cancel", style: "cancel" },
          { text: "Reset", onPress: () => set({ theme: DEFAULT_SETTINGS.theme, accent: DEFAULT_SETTINGS.accent, density: DEFAULT_SETTINGS.density, textScale: DEFAULT_SETTINGS.textScale, hapticsOn: DEFAULT_SETTINGS.hapticsOn, reduceMotion: DEFAULT_SETTINGS.reduceMotion, aiDetail: DEFAULT_SETTINGS.aiDetail, homeTools: DEFAULT_SETTINGS.homeTools, defaultTab: DEFAULT_SETTINGS.defaultTab, person: DEFAULT_SETTINGS.person, timeFormat: DEFAULT_SETTINGS.timeFormat }) },
        ])} />
        <GroupRow icon="sparkles-outline" title="Learned wording" value={learned.length ? `${learned.length} change${learned.length === 1 ? "" : "s"}` : "None yet"}
          onPress={learned.length ? () => Alert.alert("Learned wording", learned.map(([k, v]) => `"${k}" becomes "${v.replacement}" (${v.count} times)`).join("\n"), [
            { text: "Keep", style: "cancel" }, { text: "Forget all", style: "destructive", onPress: () => setStyle(emptyStyle()) }]) : undefined} />
        {Object.keys(rules.dismissed).length > 0 ? <GroupRow icon="notifications-off-outline" title="Muted review checks" value={String(Object.keys(rules.dismissed).length)} onPress={() => setRules({ ...rules, dismissed: {} })} sub="Tap to turn them back on" /> : null}
      </Group>

      <Group title="Security">
        <GroupRow icon="finger-print-outline" title="Lock with Face ID or passcode" toggle={s.biometricLock} onToggle={async (v) => {
          if (v) {
            const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
            if (!ok) return Alert.alert("Not available", "Set up Face ID, Touch ID or a passcode on this phone first.");
            const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Turn on app lock" });
            if (!r.success) return;
          }
          set({ biometricLock: v });
        }} />
        <GroupRow icon="notifications-outline" title="Reminders and notifications" toggle={s.notificationsOn} onToggle={(v) => set({ notificationsOn: v })} />
        <GroupRow icon="phone-portrait-outline" title="Haptic feedback" toggle={s.hapticsOn !== false} onToggle={(v) => set({ hapticsOn: v })} />
        <GroupRow icon="eye-outline" title="Reduce motion" toggle={Boolean(s.reduceMotion)} onToggle={(v) => set({ reduceMotion: v })} />
      </Group>

      <Group title="Agency server" footer="Only needed for live law updates, AI writing and your department. Everything else works on the phone.">
        <GroupRow icon="cloud-outline" title={s.token ? "Signed in" : "Server and account"} value={s.token ? "Connected" : "PatrolAssist server"} onPress={() => toggleOpen("server")} />
        {open === "server" ? (
          <View style={pad}>
            <Field label="Server address" value={s.serverUrl} onChangeText={(v) => set({ serverUrl: v.trim() })} placeholder="Leave blank for the PatrolAssist server" autoCapitalize="none" keyboardType="url" />
            {!s.token ? <>
              <Field label="Email" value={creds.email} onChangeText={(v) => setCreds({ ...creds, email: v })} autoCapitalize="none" keyboardType="email-address" />
              <Field label="Password" value={creds.password} onChangeText={(v) => setCreds({ ...creds, password: v })} secureTextEntry />
              {needCode && <Field label="Authenticator code" value={creds.code} onChangeText={(v) => setCreds({ ...creds, code: v })} keyboardType="number-pad" />}
            </> : null}
            <Row wrap>
              {!s.token ? <Button small label="Sign in" disabled={!creds.email || !creds.password} onPress={async () => { try { const r = await api.login(creds.email, creds.password, creds.code); set({ token: r.token }); setCreds({ email: "", password: "", code: "" }); setNeedCode(false); Alert.alert("Signed in"); } catch (e) { if ((e as Error).message === "mfa_required") { setNeedCode(true); Alert.alert("Enter your authenticator code"); } else Alert.alert("Sign-in failed", (e as Error).message); } }} /> : null}
              {!s.token ? <Button small kind="ghost" label="Create account" disabled={!creds.email || creds.password.length < 10} onPress={async () => { try { const r = await api.register(creds.email, creds.password); set({ token: r.token }); setCreds({ email: "", password: "", code: "" }); Alert.alert("Account created"); } catch (e) { Alert.alert("Couldn't create account", (e as Error).message); } }} /> : null}
              <Button small kind="ghost" label="Test connection" onPress={async () => { try { await api.health(); Alert.alert("Connected"); } catch (e) { Alert.alert("No connection", (e as Error).message); } }} />
              {s.token ? <Button small kind="ghost" label="Sign out" onPress={async () => { try { await api.logout(); } catch { /* clear local token even if offline */ } set({ token: "" }); }} /> : null}
            </Row>
          </View>
        ) : null}
        {s.token ? <GroupRow icon="key-outline" title="Two-step sign-in" onPress={() => router.push("/mfa")} /> : null}
        {s.token ? <GroupRow icon="people-outline" title="Department" onPress={() => router.push("/department")} /> : null}
        {s.token ? <GroupRow icon="person-remove-outline" title="Delete my account" danger onPress={() => Alert.alert(
          "Delete your account?",
          "Your account on this server is deleted, with your sign-ins, AI usage history and department membership. Feedback you sent stays, without your name. Reports and notes on this phone aren't affected. Deleting your account does not automatically cancel an Apple App Store subscription; manage subscriptions in iOS Settings. This can't be undone.",
          [{ text: "Cancel", style: "cancel" },
           { text: "Delete account", style: "destructive", onPress: async () => { try { await api.deleteAccount(); set({ token: "" }); Alert.alert("Account deleted"); } catch (e) { Alert.alert("Couldn't delete the account", `${(e as Error).message} Try again, or ask your agency's administrator.`); } } }],
        )} /> : null}
      </Group>

      <Group title="Feedback">
        <GroupRow icon="chatbox-ellipses-outline" title="Send feedback" onPress={() => toggleOpen("feedback")} />
        {open === "feedback" ? (
          <View style={pad}>
            <Chips scroll options={["Feature request", "Incorrect law reference", "Outdated information", "Broken link", "Training feedback", "Accessibility", "Technical issue"] as const} value={fb.category as "Feature request"} onChange={(v) => setFb({ ...fb, category: v })} />
            <Field label="Message" value={fb.message} onChangeText={(v) => setFb({ ...fb, message: v })} multiline placeholder="Don't include real case details or personal information." />
            <Button small label="Send feedback" disabled={!fb.message.trim()} onPress={async () => { try { await api.feedback(fb.category, fb.message); setFb({ ...fb, message: "" }); Alert.alert("Thanks — sent."); } catch (e) { Alert.alert("Couldn't send", (e as Error).message); } }} />
          </View>
        ) : null}
      </Group>

      <Group title="Your data" footer="Reports, notes, training and settings are stored on this phone.">
        <GroupRow icon="shield-checkmark-outline" title="Privacy" onPress={() => router.push("/privacy")} />
        <GroupRow icon="download-outline" title="Export my data" onPress={async () => {
          const data = await exportAll();
          const { uri } = await Print.printToFileAsync({ html: `<pre style="font-size:8pt;white-space:pre-wrap">${JSON.stringify(data, null, 1).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]!))}</pre>` });
          await Sharing.shareAsync(uri, { mimeType: "application/pdf" });
        }} />
        <GroupRow icon="trash-outline" title="Delete all data on this phone" danger onPress={() => Alert.alert("Delete everything?", "Reports, notes, training progress and settings will be removed. This can't be undone.", [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: async () => { try { for (const f of new Directory(Paths.document).list()) if (f instanceof File && f.name.startsWith("scan-")) f.delete(); } catch { /* no scans */ } await deleteAll(); await clearProfile(); await writeKey(K.settings, {}); router.replace("/onboarding"); } },
        ])} />
      </Group>

      <Group title="Advanced">
        <GroupRow icon="code-slash-outline" title="Department wording pack" value={pack.source === "imported" ? "Imported" : "Built-in"} onPress={() => toggleOpen("pack")} />
        {open === "pack" ? (
          <View style={pad}>
            <P muted small>Your department can give you a pack that sets its wording, report sections and incident types. Paste it here.</P>
            <Field label="Pack" value={packJson} onChangeText={setPackJson} multiline autoCapitalize="none" placeholder='{"label":"Springfield PD", ...}' />
            <Row wrap>
              <Button small label="Import" disabled={!packJson.trim()} onPress={() => {
                try { const { pack: p, warnings } = importPack(packForAgencyType(profile?.agencyType ?? ""), JSON.parse(packJson)); setImported(p); setPackJson(""); Alert.alert("Pack imported", warnings.length ? warnings.join("\n") : p.label); }
                catch (e) { Alert.alert("Couldn't import", (e as Error).message); }
              }} />
              {imported && <Button small kind="ghost" label="Use built-in pack" onPress={() => setImported(null)} />}
            </Row>
          </View>
        ) : null}
      </Group>

      <P muted small>PatrolAssist AI · {BUILT_IN_PACKS.length} built-in agency packs. Not affiliated with or endorsed by any government agency.</P>
    </Screen>
  );
}
