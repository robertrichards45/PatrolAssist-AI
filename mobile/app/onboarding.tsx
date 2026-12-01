import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { NightScene } from "../src/premium";
import { JURISDICTIONS } from "../src/jurisdictions";
import { STATES_WITH_PACKS } from "../src/lawPack";
import { AGENCY_TYPES, loadProfile, ROLES, OfficerProfile, saveProfile } from "../src/profile";
import { elevation, FONTS, Palette, RADIUS, usePalette } from "../src/theme";
import { Button, Glow, hueFor, Icon, IconName, tap, Text } from "../src/ui";

const BUILT_IN = new Set(["US-FED", "US-MIL", ...STATES_WITH_PACKS]);

type Step = 0 | 1 | 2;

export default function Onboarding() {
  const c = usePalette();
  const s = styles(c);
  const [step, setStep] = useState<Step>(0);
  const [agencyType, setAgency] = useState<OfficerProfile["agencyType"] | null>(null);
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);
  const [role, setRole] = useState<OfficerProfile["role"] | null>(null);
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState(false);
  const insets = useSafeAreaInsets();
  // Coming from Settings to change something: start from the current choices, not a blank form.
  useEffect(() => { void loadProfile().then((p) => { if (p) { setAgency(p.agencyType); setJurisdictions(p.jurisdictions); setRole(p.role); setEditing(true); } }); }, []);

  const visible = useMemo(
    () => JURISDICTIONS.filter((j) => j.name.toLowerCase().includes(filter.trim().toLowerCase())),
    [filter],
  );

  const toggle = (code: string) =>
    setJurisdictions((cur) => (cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code]));

  const canNext = step === 0 ? !!agencyType : step === 1 ? jurisdictions.length > 0 : !!role;

  async function next() {
    if (step < 2) return setStep((step + 1) as Step);
    await saveProfile({ agencyType: agencyType!, jurisdictions, role: role! }); // the tabs reload, which loads any newly added state's laws
    router.replace("/home");
  }

  return (
    <SafeAreaView style={s.screen}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0 }}><Glow height={420} /></View>
      {step === 0 && !editing ? (
        // Welcome: the night-patrol scene, full width, with the app's name over the street.
        <View style={{ marginHorizontal: -20, marginTop: -insets.top }}>
          <NightScene height={230 + insets.top}>
            <View style={{ position: "absolute", left: 20, right: 20, bottom: 14, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Image source={require("../assets/icon.png")} style={{ width: 52, height: 52, borderRadius: 14 }} />
              <View style={{ flex: 1 }}>
                <Text condensed style={{ color: c.scheme === "dark" ? "#FFFFFF" : c.text, fontSize: 30, fontWeight: "700", lineHeight: 32 }} accessibilityRole="header">PatrolAssist AI</Text>
                <Text style={{ color: c.scheme === "dark" ? "#C3CFE2" : c.muted, fontSize: 15 }}>Your partner on every shift</Text>
              </View>
            </View>
          </NightScene>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 }}>
          <Image source={require("../assets/icon.png")} style={{ width: 44, height: 44, borderRadius: 12 }} />
          <View>
            <Text condensed style={{ color: c.text, fontSize: 22, fontWeight: "600" }}>PatrolAssist AI</Text>
            <Text style={{ color: c.muted, fontSize: 14 }}>Your partner on every shift</Text>
          </View>
        </View>
      )}
      <View style={{ flexDirection: "row", gap: 6, marginTop: 18 }}>
        {[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? c.accent : c.border }} />)}
      </View>
      <Text style={s.kicker}>Step {step + 1} of 3</Text>
      <Text style={s.h1}>
        {step === 0 ? "What kind of agency?" : step === 1 ? "Which laws do you reference?" : "Your position"}
      </Text>
      {step === 1 && (
        <>
          <Text style={s.help}>
            Pick your primary jurisdiction first, then any others (for example Federal or Military).
            This tailors references only — it does not determine your enforcement authority.
          </Text>
          <TextInput
            placeholder="Search states and territories"
            placeholderTextColor={c.muted}
            value={filter}
            onChangeText={setFilter}
            style={s.input}
            accessibilityLabel="Search jurisdictions"
          />
        </>
      )}
      <ScrollView key={step} contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={s.panel}><View style={{ borderRadius: RADIUS.panel, overflow: "hidden" }}><View style={{ marginTop: -StyleSheet.hairlineWidth }}>
        {step === 0 &&
          AGENCY_TYPES.map((a) => <Option key={a} label={a} icon={AGENCY_ICONS[a]} selected={agencyType === a} onPress={() => setAgency(a)} c={c} />)}
        {step === 1 &&
          visible.map((j) => {
            const idx = jurisdictions.indexOf(j.code);
            return (
              <Option
                key={j.code}
                label={j.name}
                detail={[idx === 0 ? "Primary" : idx > 0 ? `Additional #${idx}` : "", BUILT_IN.has(j.code) ? "Laws built in" : ""].filter(Boolean).join(" · ") || undefined}
                selected={idx >= 0}
                onPress={() => toggle(j.code)}
                c={c}
              />
            );
          })}
        {step === 2 && ROLES.map((r) => <Option key={r} label={r} selected={role === r} onPress={() => setRole(r)} c={c} />)}
        </View></View></View>
        {step === 1 && visible.length === 0 ? <Text style={[s.help, { marginTop: 12 }]}>No match. Try a state name or abbreviation.</Text> : null}
      </ScrollView>
      <View style={s.footer}>
        {step > 0 && <Button kind="ghost" label="Back" onPress={() => setStep((step - 1) as Step)} />}
        <View style={{ flex: 1 }}>
          <Button label={step === 2 ? (editing ? "Save changes" : "Finish") : "Continue"} disabled={!canNext} onPress={() => void next()} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const AGENCY_ICONS: Record<(typeof AGENCY_TYPES)[number], IconName> = {
  "Municipal police": "business", "Sheriff's department": "star", "State police": "car-sport", "Highway patrol": "speedometer",
  "Federal law enforcement": "flag", "Military police": "shield", "DoD civilian police": "shield-half", "Tribal law enforcement": "people",
  "Campus police": "school", "Conservation law enforcement": "leaf", "Other law enforcement": "ellipsis-horizontal-circle",
};

function Option(props: { label: string; detail?: string; selected: boolean; onPress: () => void; c: Palette; icon?: IconName }) {
  const { c } = props;
  return (
    <Pressable
      onPress={() => { tap(); props.onPress(); }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.selected }}
      style={({ pressed }) => ({
        minHeight: 56, paddingHorizontal: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border,  paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12,
        backgroundColor: pressed ? c.border : props.selected ? c.accentSoft : "transparent",
      })}
    >
      {props.icon ? (
        <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: c.hues[hueFor(props.icon)].soft }}>
          <Icon name={props.icon} size={18} color={c.hues[hueFor(props.icon)].ink} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: props.selected ? "600" : "400" }}>{props.label}</Text>
        {props.detail ? <Text style={{ color: props.selected ? c.accentText : c.muted, fontSize: 13, marginTop: 2 }}>{props.detail}</Text> : null}
      </View>
      <Icon name={props.selected ? "checkmark-circle" : "ellipse-outline"} size={22} color={props.selected ? c.accentText : c.border} />
    </Pressable>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg, paddingHorizontal: 20, width: "100%", maxWidth: 760, alignSelf: "center" },
    kicker: { color: c.muted, fontSize: 13, marginTop: 12 },
    h1: { color: c.text, fontSize: 32, fontFamily: FONTS.condSemibold, lineHeight: 36, marginVertical: 10 },
    help: { color: c.muted, fontSize: 14, marginBottom: 10, lineHeight: 20 },
    panel: { backgroundColor: c.card, borderRadius: RADIUS.panel, ...elevation(c) },
    input: { backgroundColor: c.card, color: c.text, borderRadius: RADIUS.control, borderWidth: 1, borderColor: c.border, padding: 14, marginBottom: 12, fontSize: 16, fontFamily: FONTS.regular },
    footer: { flexDirection: "row", gap: 10, paddingVertical: 12 },
    btn: { minHeight: 54, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
    btnGhost: { borderWidth: 1, borderColor: c.border },
    btnText: { color: c.onAccent, fontSize: 17, fontWeight: "600" },
  });
