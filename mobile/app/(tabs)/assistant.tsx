import { Planned, Screen } from "../../src/ui";

export default function Assistant() {
  return (
    <Screen>
      <Planned
        title="PatrolAssist Assistant"
        body="Answers will cite the official source, jurisdiction, effective date and last verification date. The microphone only listens when you tap it."
        phase="Phase 4"
      />
    </Screen>
  );
}
