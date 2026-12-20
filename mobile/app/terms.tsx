import { Stack } from "expo-router";
import { Card, H, P, Screen } from "../src/ui";

export default function Terms() {
  return (
    <Screen>
      <Stack.Screen options={{ title: "Terms & disclaimers" }} />
      <Card
        icon="alert-circle-outline"
        title="Independent Reference Tool"
        body="PatrolAssist AI is an independent reference and productivity application. It is not affiliated with, endorsed by, or an official publication of any government agency."
      />

      <H>No Legal Advice or Enforcement Authority</H>
      <P>Statutes, summaries, elements checklists, case law excerpts, and AI responses are provided for general educational and reference purposes only. They do not constitute legal advice, establish probable cause or reasonable suspicion, or determine your enforcement authority. Always verify current law and procedure against official publications, your agency's policies, your supervisor, and legal counsel.</P>

      <H>AI Limitations</H>
      <P>AI-generated explanations and draft narrative polish may contain errors or omissions. You are solely responsible for reviewing, verifying, and approving every report, citation, and decision before official use.</P>

      <H>Restricted Law Enforcement Data (CJIS / PII)</H>
      <P>PatrolAssist AI is not a CJIS-certified or agency-authorized records management system. Do not enter NCIC/CJIS records, criminal history records, classified information, or real personal identifying information into the AI Assistant or Feedback.</P>

      <H>Acceptable Use & Safety</H>
      <P>Do not interact with PatrolAssist AI while operating a motor vehicle or in any situation where device use would compromise officer or public safety.</P>

      <H>Availability & Changes</H>
      <P>Offline law packs are provided as-is based on official legislative releases at the dates shown in each section. Features may be updated or modified to maintain accuracy and security.</P>
    </Screen>
  );
}
