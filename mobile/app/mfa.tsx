import * as Clipboard from "expo-clipboard";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking } from "react-native";
import { api } from "../src/api";
import { Button, Card, Field, P, Screen } from "../src/ui";

export default function Mfa() {
  const [on, setOn] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = useState("");
  useEffect(() => { api.me().then((m) => setOn(m.mfa_enabled)).catch((e) => Alert.alert("Couldn't load two-step sign-in", (e as Error).message)); }, []);
  const act = async (f: () => Promise<void>) => { try { await f(); } catch (e) { Alert.alert("Couldn't complete", (e as Error).message); } };

  return (
    <Screen>
      <Stack.Screen options={{ title: "Two-step sign-in" }} />
      <P muted small>Adds a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) when you sign in on a new phone.</P>
      {on === null ? null : on ? (
        <>
          <Card tone="accent" title="Two-step sign-in is on" />
          <Field label="Current code (to turn off)" value={code} onChangeText={setCode} keyboardType="number-pad" />
          <Button kind="danger" label="Turn off" disabled={code.length < 6} onPress={() => act(async () => { await api.mfaDisable(code); setOn(false); setCode(""); })} />
        </>
      ) : setup ? (
        <>
          <Card title="1. Add PatrolAssist to your authenticator app" body={`Tap the button, or enter this key manually:\n${setup.secret}`}>
            <Button small label="Open authenticator app" onPress={() => Linking.openURL(setup.otpauth_uri).catch(() => Alert.alert("No authenticator app found", "Copy the key and add it manually."))} />
            <Button small kind="ghost" label="Copy key" onPress={() => Clipboard.setStringAsync(setup.secret)} />
          </Card>
          <Field label="2. Enter the 6-digit code it shows" value={code} onChangeText={setCode} keyboardType="number-pad" />
          <Button label="Turn on" disabled={code.length < 6} onPress={() => act(async () => { await api.mfaEnable(code); setOn(true); setSetup(null); setCode(""); Alert.alert("Two-step sign-in is on"); })} />
        </>
      ) : <Button label="Set up two-step sign-in" onPress={() => act(async () => setSetup(await api.mfaSetup()))} />}
    </Screen>
  );
}
