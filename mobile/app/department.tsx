import { router, Stack } from "expo-router";
import { useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Alert, TextInput, View } from "react-native";
import { BadgeEmblem, MiniAction, ToolHero } from "../src/premium";
import { elevation, FONTS, usePalette } from "../src/theme";
import * as Clipboard from "expo-clipboard";
import { api } from "../src/api";
import { useAgency, useSettings } from "../src/context";
import { Department, DEPT_KEY, syncDepartment } from "../src/department";
import { K, useStored, writeKey } from "../src/store";
import { Button, Card, Field, Glyph, Icon, Screen, Text } from "../src/ui";

export default function DepartmentScreen() {
  const c = usePalette();
  const [settings] = useSettings();
  const { profile, pack } = useAgency();
  const [dept, setDept] = useStored<Department>(DEPT_KEY, null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = !!settings.serverUrl && !!settings.token;
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { Alert.alert("Couldn't complete", (e as Error).message); } finally { setBusy(false); } };

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="department" />
      {!ready && <Card tone="warn" title="Sign in first" body="Department features need a server account (Settings, then Server)."><Button small label="Open Settings" onPress={() => router.push("/settings")} /></Card>}
      {dept ? (
        <>
          {/* Your department: a blue identity card with what it gives you. */}
          <View style={{ borderRadius: 26, shadowColor: "#1D5FE0", shadowOpacity: 0.4, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
            <LinearGradient colors={["#2B6CF0", "#1A47B8", "#14306F"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 26, padding: 20, gap: 12, overflow: "hidden" }}>
              <View style={{ position: "absolute", right: -30, bottom: -34, opacity: 0.12 }}><Icon name="shield" size={170} color="#FFFFFF" /></View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <BadgeEmblem size={50} />
                <View style={{ flex: 1 }}>
                  <Text condensed style={{ color: "#FFFFFF", fontSize: 28, fontWeight: "700", lineHeight: 31 }} numberOfLines={2} accessibilityRole="header">{dept.name}</Text>
                  <Text style={{ color: "#CFE0FF", fontSize: 14, fontWeight: "600" }}>{dept.role.replace("_", " ").replace(/^./, (x) => x.toUpperCase())}</Text>
                </View>
              </View>
              <Text style={{ color: "#E4EDFF", fontSize: 14, lineHeight: 20 }}>
                {`Report wording: ${pack.source === "imported" ? pack.label : "built-in"}${pack.requiredItems?.length ? `\nRequired in every report: ${pack.requiredItems.join(", ")}` : ""}`}
              </Text>
            </LinearGradient>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <MiniAction label="Policy library" icon="shield-checkmark" hue="cyan" onPress={() => router.push("/policies")} />
            <MiniAction label={busy ? "Syncing…" : "Sync now"} icon="sync" hue="green" onPress={() => { if (!busy) void run(syncDepartment); }} />
          </View>
          <Button kind="ghost" icon="exit-outline" label="Leave department" onPress={() => Alert.alert("Leave department?", "Its policies and wording pack will be removed from this phone.", [{ text: "Cancel" }, { text: "Leave", style: "destructive", onPress: () => run(async () => { await api.orgLeave(dept.id); setDept(null); await writeKey(K.pack, null); await writeKey("policy_library", { lastSync: null, policies: [] }); }) }])} />
        </>
      ) : (
        <>
          <View style={[{ backgroundColor: c.card, borderRadius: 24, padding: 18, gap: 14 }, elevation(c)]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Glyph icon="people" hue="blue" size={44} />
              <View style={{ flex: 1 }}>
                <Text condensed style={{ color: c.text, fontSize: 21, fontWeight: "700" }} accessibilityRole="header">Join your department</Text>
                <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 18 }}>Get its policies and report wording automatically. Your reports stay on your phone.</Text>
              </View>
            </View>
            <TextInput value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} placeholder="ABCD-EFGH-JKLM" placeholderTextColor={c.faint}
              accessibilityLabel="Department code" selectionColor={c.accent}
              style={{ backgroundColor: c.bg, color: c.text, borderRadius: 16, borderWidth: 1.5, borderColor: code.trim().length >= 6 ? c.hues.blue.solid[0] : c.border, paddingVertical: 16, textAlign: "center", fontSize: 24, letterSpacing: 3, fontFamily: FONTS.condBold }} />
            <Button icon="enter-outline" label="Join" disabled={!ready || busy || code.trim().length < 6} onPress={() => run(async () => { await api.orgJoin(code.trim()); setCode(""); await syncDepartment(); })} />
          </View>
          <View style={[{ backgroundColor: c.card, borderRadius: 24, padding: 18, gap: 14 }, elevation(c)]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Glyph icon="business" hue="violet" size={44} />
              <View style={{ flex: 1 }}>
                <Text condensed style={{ color: c.text, fontSize: 21, fontWeight: "700" }} accessibilityRole="header">Set up a department</Text>
                <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 18 }}>For chiefs, sheriffs, commanders and training staff. Share a code, publish policies and your report wording.</Text>
              </View>
            </View>
            <Field label="Department name" value={name} onChangeText={setName} />
            <Button kind="ghost" icon="add" label="Create department" disabled={!ready || busy || name.trim().length < 2} onPress={() => run(async () => {
              const r = await api.orgCreate(name.trim(), profile?.agencyType ?? "");
              await Clipboard.setStringAsync(r.invite_code);
              Alert.alert("Department created", `Invite code (copied): ${r.invite_code}\n\nIt's shown only once.`);
              setName(""); await syncDepartment();
            })} />
          </View>
        </>
      )}
    </Screen>
  );
}
