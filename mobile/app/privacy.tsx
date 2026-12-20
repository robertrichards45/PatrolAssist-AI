import { Stack } from "expo-router";
import { Card, H, P, Screen } from "../src/ui";

/** Plain-language privacy summary. The full policy is PRIVACY.md and served at /privacy. */
export default function Privacy() {
  return (
    <Screen>
      <Stack.Screen options={{ title: "Privacy" }} />
      <Card icon="phone-portrait-outline" title="Your work stays on your phone" body="Reports, notes, statements, diagrams, scans, training progress and settings are stored on this phone. The built-in law library works offline." />
      <Card icon="eye-off-outline" title="No ads, tracking or analytics" body="PatrolAssist doesn't use advertising IDs or third-party analytics, and never sells data." />
      <Card icon="lock-closed-outline" title="Statements are never sent to an AI service" />
      <H>When features connect to the PatrolAssist server</H>
      <P>AI Assistant, AI narrative polish, Case Law search, law-pack update checks, and Feedback connect to the PatrolAssist server (or your agency's server if configured in Settings). To enforce daily AI limits without requiring sign-in, the app registers an anonymous device identifier stored in your phone's Keychain.</P>
      <P>Text you send to the Assistant or AI polish is forwarded to the server's AI provider (OpenAI) to generate a response. Case law searches are sent to CourtListener. If you create an account, your email, hashed password, department membership, and push token are stored on the server.</P>
      <P muted small>Do not enter real criminal justice information (NCIC/CJIS), witness PII, or sensitive case details into the AI Assistant or Feedback unless your agency has explicitly authorized it.</P>
      <H>Deleting your data</H>
      <P>Settings → Your data: delete everything on this phone. Settings → Server: delete your server account, including sign-ins, AI usage history, department membership and push tokens. Deleting an account does not automatically cancel any Apple App Store subscription.</P>
      <P muted small>Face ID and Touch ID are handled by the phone; the app never receives biometric data. The camera and photo library are used only when you scan a document.</P>
    </Screen>
  );
}
