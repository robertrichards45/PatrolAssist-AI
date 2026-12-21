import { router, Stack } from "expo-router";
import { Linking } from "react-native";
import { Button, Card, Group, GroupRow, H, P, Row, Screen } from "../src/ui";

export default function HelpCenter() {
  return (
    <Screen>
      <Stack.Screen options={{ title: "Help center" }} />
      <Card
        icon="help-buoy-outline"
        title="PatrolAssist AI Field Guide"
        body="PatrolAssist AI is an independent legal reference and productivity tool for law enforcement officers. Every core tool works offline."
      />

      <H>Getting started</H>
      <P>Choose your agency type, primary and secondary jurisdictions (such as Federal or Military), and role during setup. You can change these anytime in Profile → Change agency or jurisdictions.</P>

      <H>Law Lookup & Legal Sources</H>
      <P>Search by statute number (e.g. "49.04" or "16-5-23"), offense name, or plain patrol phrasing (e.g. "swerving and smelled like beer"). Built-in offline packs include U.S. Code (Titles 18 and 21), UCMJ, and 14 states (AZ, CO, FL, GA, MI, MN, MO, NC, OH, PA, TX, VA, WA, WI). Other states are marked as not yet integrated.</P>
      <P muted small>Every section displays its official source, effective or retrieval date, and current/repealed status. Downloaded packs refresh automatically when online. Always verify against official agency or state publications.</P>

      <H>AI Assistant & Limitations</H>
      <P>The Assistant grounds answers in your downloaded statutes and case law results, checking citations before displaying them. It is educational reference information only — it does not give legal advice, establish probable cause, make enforcement decisions, or replace your supervisor, agency policy, or legal counsel.</P>
      <P muted small>Never enter real criminal justice information (NCIC/CJIS), witness PII, or active investigative details into the AI Assistant.</P>

      <H>Productivity Tools & Offline Access</H>
      <P>Reports, notes, diagrams, forms, document scans, and training work completely offline and stay on your phone. Statements start in practice mode and are watermarked until your agency approves real use. AI Assistant, Case Law search, and live law-pack updates require an internet connection.</P>

      <H>Account & Data Deletion</H>
      <P>You do not need an account to use PatrolAssist. If you create a server account, you can delete it anytime in Settings → Agency server → Delete my account. To wipe all local data, go to Settings → Your data → Delete all data on this phone. Deleting an account does not automatically cancel an Apple App Store subscription.</P>

      <Group title="Support & legal">
        <GroupRow icon="pulse-outline" title="System diagnostics" sub="Privacy-minimized 5-minute event log" onPress={() => router.push("/diagnostics")} />
        <GroupRow icon="chatbox-ellipses-outline" title="Report an issue or incorrect law" sub="Send feedback in Settings" onPress={() => router.push("/settings")} />
        <GroupRow icon="shield-checkmark-outline" title="Privacy policy" onPress={() => router.push("/privacy")} />
        <GroupRow icon="document-text-outline" title="Terms & disclaimers" onPress={() => router.push("/terms")} />
        <GroupRow icon="swap-horizontal-outline" title="Revisit setup" onPress={() => router.push("/onboarding")} />
      </Group>

      <Row wrap>
        <Button small kind="ghost" label="Online support" onPress={() => void Linking.openURL("https://github.com/robertrichards45/PatrolAssist-AI/issues")} />
      </Row>
    </Screen>
  );
}
