import { Stack } from "expo-router";
import { Card, H, P, Screen } from "../src/ui";

/** Plain-language privacy summary. The full policy is PRIVACY.md in the repository (also used for the store listings). */
export default function Privacy() {
  return (
    <Screen>
      <Stack.Screen options={{ title: "Privacy" }} />
      <Card icon="phone-portrait-outline" title="Without a server, nothing leaves your phone" body="Reports, notes, statements, diagrams, scans, training progress and settings stay on this phone. The law library is built into the app." />
      <Card icon="eye-off-outline" title="No ads, tracking or analytics" body="PatrolAssist doesn't use advertising IDs or third-party analytics, and never sells data." />
      <Card icon="lock-closed-outline" title="Statements are never sent to an AI service" />
      <H>If your agency connects a server</H>
      <P>When you sign in, the server receives only what's needed: your email and a hashed password, your department membership, a push token and your jurisdictions for notices, and text you choose to send to the Assistant or the narrative polish. That text goes to the server's AI provider to produce an answer.</P>
      <P muted small>Don't put real case details or personal information about members of the public into the Assistant unless your agency has approved it.</P>
      <H>Deleting your data</H>
      <P>Settings, then Your data: delete everything on this phone. Settings, then Server: delete your account, with its sign-ins, usage history, department membership and push tokens.</P>
      <P muted small>Face ID and Touch ID are handled by the phone; the app never receives biometric data. The camera is used only when you scan a document.</P>
    </Screen>
  );
}
