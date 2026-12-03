import { Stack } from "expo-router";
import { ToolHero } from "../src/premium";
import { ReactElement, useState } from "react";
import { View } from "react-native";
import { addDays, daysBetween, feetPerSecond, feetToMeters, kphToMph, metersToFeet, minutesBetween, mphToKph, overtime, to24h } from "../src/core/calculators";
import { useStored } from "../src/store";
import { RADIUS, usePalette } from "../src/theme";
import { Chips, Field, P, Screen, Text } from "../src/ui";

const TOOLS = ["Shift", "Overtime", "Dates", "24-hour time", "Speed", "Distance"] as const;
type Tool = (typeof TOOLS)[number];

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z"));
const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (s: string) => (s.trim() === "" || isNaN(Number(s)) ? null : Number(s));

/** The answer, shown large like an instrument readout. `hint` replaces it while inputs are missing or invalid. */
function Readout({ label, value, lines, hint }: { label: string; value?: string; lines?: string[]; hint?: string }) {
  const c = usePalette();
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.card, borderRadius: RADIUS.panel, borderWidth: 1, borderColor: value ? c.accent : c.border, padding: 18, gap: 4, minHeight: 112, justifyContent: "center" }}>
      <Text style={{ color: c.muted, fontSize: 13 }}>{label}</Text>
      {value ? (
        <>
          <Text condensed selectable style={{ color: c.text, fontSize: 40, lineHeight: 46, fontWeight: "600" }} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
          {lines?.map((l) => <Text key={l} selectable style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{l}</Text>)}
        </>
      ) : <Text style={{ color: c.faint, fontSize: 16, lineHeight: 22, marginTop: 4 }}>{hint}</Text>}
    </View>
  );
}

export default function Calc() {
  const [tool, setTool] = useStored<Tool>("calc_tool", "Shift");
  const [shift, setShift] = useState({ start: "", end: "" });
  const [ot, setOt] = useState({ hours: "", threshold: "40", rate: "", mult: "1.5" });
  const [dates, setDates] = useState({ a: "", b: "", n: "" });
  const [t12, setT12] = useState("");
  const [speed, setSpeed] = useState("");
  const [dist, setDist] = useState("");

  let out: ReactElement;
  if (tool === "Shift") {
    let r: { value?: string; lines?: string[]; hint: string } = { hint: "Enter start and end times." };
    if (shift.start && shift.end) {
      try {
        const m = minutesBetween(shift.start, shift.end);
        r = { value: `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`, lines: [`${(m / 60).toFixed(2)} decimal hours${minutesBetween(shift.start, "23:59") < m ? ", crosses midnight" : ""}`], hint: "" };
      } catch { r = { hint: "Use 24-hour times like 06:00 and 18:30." }; }
    }
    out = (
      <>
        <Readout label="Shift length" {...r} />
        <Field label="Start (24-hour)" value={shift.start} onChangeText={(v) => setShift({ ...shift, start: v })} placeholder="06:00" keyboardType="numbers-and-punctuation" />
        <Field label="End (24-hour)" value={shift.end} onChangeText={(v) => setShift({ ...shift, end: v })} placeholder="18:30" keyboardType="numbers-and-punctuation" />
      </>
    );
  } else if (tool === "Overtime") {
    const h = num(ot.hours), th = num(ot.threshold), rate = num(ot.rate), mult = num(ot.mult);
    const r = h !== null && th !== null && rate !== null && mult !== null ? overtime(h, th, rate, mult) : null;
    out = (
      <>
        <Readout label="Total pay this period" value={r ? money(r.total) : undefined} hint="Enter hours worked and your hourly rate."
          lines={r ? [`Regular ${r.regular} h, ${money(r.regularPay)}`, `Overtime ${r.ot} h at ${mult}×, ${money(r.otPay)}`] : undefined} />
        <Field label="Hours worked this period" value={ot.hours} onChangeText={(v) => setOt({ ...ot, hours: v })} placeholder="86" keyboardType="decimal-pad" />
        <Field label="Hourly rate" value={ot.rate} onChangeText={(v) => setOt({ ...ot, rate: v })} placeholder="32.50" keyboardType="decimal-pad" />
        <Field label="Overtime after (hours)" value={ot.threshold} onChangeText={(v) => setOt({ ...ot, threshold: v })} keyboardType="decimal-pad" />
        <Field label="Overtime multiplier" value={ot.mult} onChangeText={(v) => setOt({ ...ot, mult: v })} keyboardType="decimal-pad" />
        <P muted small>Overtime rules vary by agency and contract. Set the threshold and multiplier your agreement uses.</P>
      </>
    );
  } else if (tool === "Dates") {
    const okA = isDate(dates.a), okB = isDate(dates.b), n = num(dates.n);
    const span = okA && okB ? daysBetween(dates.a, dates.b) : null;
    out = (
      <>
        <Readout label="Days between" value={span !== null ? `${span} ${Math.abs(span) === 1 ? "day" : "days"}` : undefined}
          hint={dates.a && !okA || dates.b && !okB ? "Use dates like 2026-03-14." : "Enter two dates."} />
        <Field label="From" value={dates.a} onChangeText={(v) => setDates({ ...dates, a: v })} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        <Field label="To" value={dates.b} onChangeText={(v) => setDates({ ...dates, b: v })} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        <Readout label="'From' plus a number of days" value={okA && n !== null ? addDays(dates.a, n) : undefined} hint="Enter a From date and a number of days, for example 10 or -30." />
        <Field label="Days to add" value={dates.n} onChangeText={(v) => setDates({ ...dates, n: v })} placeholder="10" keyboardType="numbers-and-punctuation" />
      </>
    );
  } else if (tool === "24-hour time") {
    let v: string | undefined, hint = "Enter a time like 2:45 PM.";
    if (t12) { try { v = to24h(t12); } catch { hint = "Use a time like 2:45 PM or 11:05 am."; } }
    out = (
      <>
        <Readout label="24-hour time" value={v ? `${v} hrs` : undefined} hint={hint} />
        <Field label="12-hour time" value={t12} onChangeText={setT12} placeholder="2:45 PM" autoCapitalize="characters" />
      </>
    );
  } else if (tool === "Speed") {
    const s = num(speed);
    out = (
      <>
        <Readout label="Miles per hour" value={s !== null ? `${mphToKph(s)} km/h` : undefined} hint="Enter a speed."
          lines={s !== null ? [`${s} mph is ${feetPerSecond(s)} feet per second`, `${s} km/h is ${kphToMph(s)} mph`] : undefined} />
        <Field label="Speed" value={speed} onChangeText={setSpeed} placeholder="45" keyboardType="decimal-pad" />
      </>
    );
  } else {
    const d = num(dist);
    out = (
      <>
        <Readout label="Feet to meters" value={d !== null ? `${feetToMeters(d)} m` : undefined} hint="Enter a distance."
          lines={d !== null ? [`${d} m is ${metersToFeet(d)} ft`] : undefined} />
        <Field label="Distance" value={dist} onChangeText={setDist} placeholder="120" keyboardType="decimal-pad" />
      </>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="calc" />
      <Chips scroll options={[...TOOLS]} value={tool} onChange={(t) => setTool(t as Tool)} />
      {out}
    </Screen>
  );
}
