import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import * as Clipboard from "expo-clipboard";
import { api } from "../src/api";
import { useAgency, useSettings } from "../src/context";
import { Department, DEPT_KEY, syncDepartment } from "../src/department";
import { K, useStored, writeKey } from "../src/store";
import { Button, Card, Field, H, P, Screen } from "../src/ui";

export default function DepartmentScreen() {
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
      <Stack.Screen options={{ title: "Department" }} />
      {!ready && <Card tone="warn" title="Sign in first" body="Department features need a server account (Settings, then Server)."><Button small label="Open Settings" onPress={() => router.push("/settings")} /></Card>}
      {dept ? (
        <>
          <Card title={dept.name} body={`Your role: ${dept.role.replace("_", " ")}\nWording pack: ${pack.source === "imported" ? pack.label : "built-in"}${pack.requiredItems?.length ? `\nRequired in every report: ${pack.requiredItems.join(", ")}` : ""}`} tone="accent" />
          <Button label="Policy library" onPress={() => router.push("/policies")} />
          <Button kind="ghost" label={busy ? "Syncing…" : "Sync now"} disabled={busy} onPress={() => run(syncDepartment)} />
          <Button kind="danger" label="Leave department" onPress={() => Alert.alert("Leave department?", "Its policies and wording pack will be removed from this phone.", [{ text: "Cancel" }, { text: "Leave", style: "destructive", onPress: () => run(async () => { await api.orgLeave(dept.id); setDept(null); await writeKey(K.pack, null); await writeKey("policy_library", { lastSync: null, policies: [] }); }) }])} />
        </>
      ) : (
        <>
          <P muted small>Join your department with the code your supervisor gives you. You'll get its policies and report wording automatically. Your reports stay on your phone.</P>
          <Field label="Department code" value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ABCD-EFGH-JKLM" />
          <Button label="Join" disabled={!ready || busy || code.trim().length < 6} onPress={() => run(async () => { await api.orgJoin(code.trim()); setCode(""); await syncDepartment(); })} />
          <H>Set up your department</H>
          <P muted small>For chiefs, sheriffs, commanders and training staff. You'll get a code to share and can publish policies and your department's report wording.</P>
          <Field label="Department name" value={name} onChangeText={setName} />
          <Button kind="ghost" label="Create department" disabled={!ready || busy || name.trim().length < 2} onPress={() => run(async () => {
            const r = await api.orgCreate(name.trim(), profile?.agencyType ?? "");
            await Clipboard.setStringAsync(r.invite_code);
            Alert.alert("Department created", `Invite code (copied): ${r.invite_code}\n\nIt's shown only once.`);
            setName(""); await syncDepartment();
          })} />
        </>
      )}
    </Screen>
  );
}
