import * as Clipboard from "expo-clipboard";
import Constants from "expo-constants";
import { Stack } from "expo-router";
import { Alert } from "react-native";
import { api } from "../src/api";
import { DiagnosticEvent, formatDiagnosticReport, pruneBuffer } from "../src/core/diagnostics";
import { useStored } from "../src/store";
import { Button, Card, Empty, Group, GroupRow, P, Row, Screen } from "../src/ui";

export default function Diagnostics() {
  const [events, setEvents] = useStored<DiagnosticEvent[]>("diagnostics_ring", []);
  const pruned = pruneBuffer(events);
  const version = Constants.expoConfig?.version ?? "1.2.0";
  const summary = formatDiagnosticReport(pruned, version);

  return (
    <Screen>
      <Stack.Screen options={{ title: "System diagnostics" }} />
      <Card
        icon="pulse-outline"
        title="Privacy-minimized Black Box"
        badge={`${pruned.length} events`}
        body="Retains only technical status codes, correlation IDs, and recovery outcomes from the last 5 minutes. Never stores report text, incident narratives, names, locations, or audio."
      />
      <Row wrap>
        <Button small kind="ghost" icon="copy-outline" label="Copy log" onPress={() => { void Clipboard.setStringAsync(summary); Alert.alert("Copied", "Sanitized diagnostic log copied."); }} />
        <Button small kind="ghost" icon="send-outline" label="Send to support" onPress={() => Alert.alert(
          "Send sanitized diagnostics?",
          "Only the technical event codes shown below will be sent. No report or case details are included.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Send", onPress: async () => { try { await api.feedback("Technical issue", summary); Alert.alert("Sent", "Sanitized diagnostics sent."); } catch (e) { Alert.alert("Couldn't send", (e as Error).message); } } },
          ],
        )} />
        <Button small kind="danger" icon="trash-outline" label="Clear" onPress={() => setEvents([])} />
      </Row>
      {pruned.length === 0 ? (
        <Empty icon="checkmark-circle-outline" title="No recent technical events" text="Technical events from the last 5 minutes appear here if an error or recovery occurs." />
      ) : (
        <Group title="Last 5 minutes">
          {[...pruned].reverse().map((e) => (
            <GroupRow
              key={e.id}
              icon={e.outcome === "error" ? "alert-circle-outline" : e.outcome === "recovered" ? "refresh-circle-outline" : "checkmark-circle-outline"}
              hue={e.outcome === "error" ? "rose" : e.outcome === "recovered" ? "amber" : "green"}
              title={`${e.subsystem}: ${e.action} (${e.outcome})`}
              sub={`${e.at.slice(11, 19)} · ${e.code ?? e.corrId}`}
            />
          ))}
        </Group>
      )}
      <P muted small>Events older than 5 minutes are automatically purged.</P>
    </Screen>
  );
}
