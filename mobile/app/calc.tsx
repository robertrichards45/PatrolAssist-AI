import { Stack } from "expo-router";
import { useState } from "react";
import { addDays, daysBetween, feetPerSecond, feetToMeters, hoursText, kphToMph, metersToFeet, minutesBetween, mphToKph, overtime, to24h } from "../src/core/calculators";
import { Card, Field, P, Screen } from "../src/ui";

const safe = (f: () => string) => { try { return f(); } catch (e) { return (e as Error).message; } };

export default function Calc() {
  const [shift, setShift] = useState({ start: "", end: "" });
  const [ot, setOt] = useState({ hours: "", threshold: "40", rate: "", mult: "1.5" });
  const [dates, setDates] = useState({ a: "", b: "", n: "" });
  const [t12, setT12] = useState("");
  const [speed, setSpeed] = useState("");
  const [dist, setDist] = useState("");

  return (
    <Screen>
      <Stack.Screen options={{ title: "Calculators" }} />
      <Card title="Shift length">
        <Field label="Start (HH:MM, 24-hour)" value={shift.start} onChangeText={(v) => setShift({ ...shift, start: v })} keyboardType="numbers-and-punctuation" />
        <Field label="End" value={shift.end} onChangeText={(v) => setShift({ ...shift, end: v })} keyboardType="numbers-and-punctuation" />
        {shift.start && shift.end ? <P>{safe(() => hoursText(minutesBetween(shift.start, shift.end)))}</P> : null}
      </Card>
      <Card title="Overtime" body="Overtime rules vary by agency and contract — set your own threshold and multiplier.">
        <Field label="Hours worked this period" value={ot.hours} onChangeText={(v) => setOt({ ...ot, hours: v })} keyboardType="decimal-pad" />
        <Field label="Overtime after (hours)" value={ot.threshold} onChangeText={(v) => setOt({ ...ot, threshold: v })} keyboardType="decimal-pad" />
        <Field label="Hourly rate" value={ot.rate} onChangeText={(v) => setOt({ ...ot, rate: v })} keyboardType="decimal-pad" />
        <Field label="Overtime multiplier" value={ot.mult} onChangeText={(v) => setOt({ ...ot, mult: v })} keyboardType="decimal-pad" />
        {ot.hours && ot.rate ? (() => { const r = overtime(+ot.hours, +ot.threshold, +ot.rate, +ot.mult); return <P>{`Regular ${r.regular} h = $${r.regularPay}\nOvertime ${r.ot} h = $${r.otPay}\nTotal $${r.total}`}</P>; })() : null}
      </Card>
      <Card title="Dates">
        <Field label="From (YYYY-MM-DD)" value={dates.a} onChangeText={(v) => setDates({ ...dates, a: v })} />
        <Field label="To" value={dates.b} onChangeText={(v) => setDates({ ...dates, b: v })} />
        {dates.a && dates.b ? <P>{safe(() => `${daysBetween(dates.a, dates.b)} days`)}</P> : null}
        <Field label="Add days to 'From'" value={dates.n} onChangeText={(v) => setDates({ ...dates, n: v })} keyboardType="numbers-and-punctuation" />
        {dates.a && dates.n ? <P>{safe(() => addDays(dates.a, Number(dates.n)))}</P> : null}
      </Card>
      <Card title="12-hour to 24-hour time">
        <Field label="Time (e.g. 2:45 PM)" value={t12} onChangeText={setT12} />
        {t12 ? <P>{safe(() => `${to24h(t12)} hours`)}</P> : null}
      </Card>
      <Card title="Speed">
        <Field label="Speed" value={speed} onChangeText={setSpeed} keyboardType="decimal-pad" />
        {speed ? <P>{`${speed} mph = ${mphToKph(+speed)} km/h · ${feetPerSecond(+speed)} ft/s\n${speed} km/h = ${kphToMph(+speed)} mph`}</P> : null}
      </Card>
      <Card title="Distance">
        <Field label="Distance" value={dist} onChangeText={setDist} keyboardType="decimal-pad" />
        {dist ? <P>{`${dist} ft = ${feetToMeters(+dist)} m\n${dist} m = ${metersToFeet(+dist)} ft`}</P> : null}
      </Card>
    </Screen>
  );
}
