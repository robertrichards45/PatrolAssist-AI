import { Text } from "react-native";
import { JURISDICTIONS } from "../../src/jurisdictions";
import { useProfile } from "../../src/profile";
import { usePalette } from "../../src/theme";
import { Card, Planned, Screen } from "../../src/ui";

export default function Home() {
  const c = usePalette();
  const { profile } = useProfile();
  const names = (profile?.jurisdictions ?? []).map((code) => JURISDICTIONS.find((j) => j.code === code)?.name ?? code);

  return (
    <Screen>
      <Text style={{ color: c.muted, fontSize: 14 }}>Your Partner on Every Shift.</Text>
      <Card
        title={names[0] ? `${names[0]} · ${profile?.agencyType}` : "No jurisdiction selected"}
        body={names.length > 1 ? `Also referencing: ${names.slice(1).join(", ")}` : undefined}
      />
      <Card
        title="Legal coverage status"
        badge="Not yet integrated"
        body="Official sources for your jurisdictions are being registered. Law Lookup will only show statutes once they have been retrieved from the official source and verified."
      />
      <Planned title="Ask PatrolAssist" body="Voice and text assistant grounded in verified sources." phase="Phase 4" />
      <Planned title="Report Writer" body="Turn your notes into a narrative without adding facts." phase="Phase 4" />
      <Planned title="Report Review" body="Find missing times, places and contradictions before you submit." phase="Phase 4" />
    </Screen>
  );
}
