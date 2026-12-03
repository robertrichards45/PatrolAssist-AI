import { Stack } from "expo-router";
import { ToolHero } from "../src/premium";
import { useState } from "react";
import { Alert, Pressable } from "react-native";
import { esc, sharePdf } from "../src/pdf";
import { SignaturePad, signatureSvg } from "../src/SignaturePad";
import { K, uid, useStored } from "../src/store";
import { elevation, HueKey, RADIUS, usePalette } from "../src/theme";
import { Button, Card, Chips, Empty, Field, Group, GroupRow, H, Item, P, Screen, Text, Icon, IconName } from "../src/ui";

type FieldDef = { key: string; label: string; type: "text" | "long" | "date" | "check" | "signature" };
const FORM_LOOK: Record<string, [IconName, HueKey]> = {
  Property: ["cube-outline", "amber"], Evidence: ["finger-print-outline", "violet"], Vehicles: ["car-sport-outline", "blue"], Persons: ["people-outline", "green"], Admin: ["time-outline", "cyan"],
};
type Template = { id: string; name: string; category: string; fields: FieldDef[]; source: "built-in" | "custom" | "imported"; version: number };
type Draft = { id: string; templateId: string; templateVersion: number; values: Record<string, string>; updatedAt: string };

const f = (label: string, type: FieldDef["type"] = "text"): FieldDef => ({ key: label.toLowerCase().replace(/\W+/g, "_"), label, type });
export const BUILT_IN_FORMS: Template[] = [
  { id: "property_receipt", name: "Property receipt", category: "Property", version: 1, source: "built-in", fields: [f("Case number"), f("Date", "date"), f("Received from"), f("Item description", "long"), f("Serial numbers"), f("Condition"), f("Received by"), f("Signature of person releasing", "signature")] },
  { id: "chain_of_custody", name: "Chain of custody log", category: "Evidence", version: 1, source: "built-in", fields: [f("Case number"), f("Item number"), f("Item description", "long"), f("Collected by"), f("Collected date/time"), f("Released by"), f("Received by"), f("Transfer date/time"), f("Purpose of transfer"), f("Receiver signature", "signature")] },
  { id: "vehicle_inventory", name: "Vehicle inventory", category: "Vehicles", version: 1, source: "built-in", fields: [f("Case number"), f("Date", "date"), f("Year / make / model / color"), f("Plate and state"), f("VIN"), f("Reason for tow / impound"), f("Tow company"), f("Visible damage", "long"), f("Items inventoried", "long"), f("Inventory per agency policy", "check"), f("Officer signature", "signature")] },
  { id: "witness_contact", name: "Witness contact sheet", category: "Persons", version: 1, source: "built-in", fields: [f("Case number"), f("Name"), f("Phone"), f("Email"), f("Best time to contact"), f("Summary of what they saw (their words)", "long"), f("Willing to give a statement", "check")] },
  { id: "use_of_time", name: "Overtime / court time slip", category: "Admin", version: 1, source: "built-in", fields: [f("Name"), f("Date", "date"), f("Start time"), f("End time"), f("Reason", "long"), f("Case or court number"), f("Supervisor")] },
];

export default function Forms() {
  const c = usePalette();
  const [custom, setCustom] = useStored<Template[]>(K.forms, []);
  const [drafts, setDrafts] = useStored<Draft[]>(K.formDrafts, []);
  const [openDraft, setOpenDraft] = useState<string | null>(null);
  const [builder, setBuilder] = useState<{ name: string; fields: string } | null>(null);
  const [importText, setImportText] = useState("");
  const all = [...BUILT_IN_FORMS, ...custom];
  const draft = drafts.find((d) => d.id === openDraft);
  const tpl = draft ? all.find((t) => t.id === draft.templateId) : undefined;

  const newDraft = (t: Template) => { const d: Draft = { id: uid(), templateId: t.id, templateVersion: t.version, values: {}, updatedAt: new Date().toISOString() }; setDrafts([d, ...drafts]); setOpenDraft(d.id); };
  const setVal = (k: string, v: string) => setDrafts(drafts.map((d) => (d.id === openDraft ? { ...d, values: { ...d.values, [k]: v }, updatedAt: new Date().toISOString() } : d)));

  if (draft && tpl) {
    return (
      <Screen>
        <Stack.Screen options={{ title: tpl.name }} />
        {draft.templateVersion !== tpl.version && <Card tone="warn" title="This form has a newer version" body="Your draft keeps the version you started. Start a new draft to use the updated form." />}
        {tpl.fields.map((fd) => fd.type === "signature" ? (
          <Card key={fd.key} title={fd.label}><SignaturePad value={draft.values[fd.key] ?? ""} onChange={(v) => setVal(fd.key, v)} /></Card>
        ) : fd.type === "check" ? (
          <Pressable key={fd.key} onPress={() => setVal(fd.key, draft.values[fd.key] === "yes" ? "" : "yes")} accessibilityRole="checkbox" accessibilityState={{ checked: draft.values[fd.key] === "yes" }}
            style={[{ flexDirection: "row", gap: 10, padding: 14, borderRadius: RADIUS.row, backgroundColor: c.card }, elevation(c)]}>
            <Icon name={draft.values[fd.key] === "yes" ? "checkbox" : "square-outline"} size={22} color={draft.values[fd.key] === "yes" ? c.accentText : c.muted} /><Text style={{ color: c.text, fontSize: 15 }}>{fd.label}</Text>
          </Pressable>
        ) : (
          <Field key={fd.key} label={fd.label} value={draft.values[fd.key] ?? ""} onChangeText={(v) => setVal(fd.key, v)} multiline={fd.type === "long"} placeholder={fd.type === "date" ? "YYYY-MM-DD" : undefined} />
        ))}
        <Button label="Share as PDF" onPress={() => sharePdf(tpl.name, `<table style="width:100%;border-collapse:collapse">${tpl.fields.map((fd) => `<tr><td style="border:1px solid #ccc;padding:6px;width:35%"><b>${esc(fd.label)}</b></td><td style="border:1px solid #ccc;padding:6px;white-space:pre-wrap">${fd.type === "signature" ? signatureSvg(draft.values[fd.key] ?? "") : fd.type === "check" ? (draft.values[fd.key] === "yes" ? "☑" : "☐") : esc(draft.values[fd.key] ?? "")}</td></tr>`).join("")}</table>`).catch((e) => Alert.alert("Couldn't share the PDF", String((e as Error)?.message ?? e)))} />
        <Button kind="ghost" label="Back to forms" onPress={() => setOpenDraft(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="forms" />
      <Group title="Templates">
        {all.map((t) => <GroupRow key={t.id} icon={FORM_LOOK[t.category]?.[0] ?? (t.source === "built-in" ? "document-outline" : "create-outline")} hue={FORM_LOOK[t.category]?.[1]} title={t.name} sub={`${t.category} · ${t.fields.length} fields${t.source === "built-in" ? "" : t.source === "imported" ? " · imported" : " · yours"}`} onPress={() => newDraft(t)}
          onLongPress={t.source === "built-in" ? undefined : () => Alert.alert("Delete template?", t.name, [{ text: "Cancel" }, { text: "Delete", style: "destructive", onPress: () => setCustom(custom.filter((x) => x.id !== t.id)) }])} />)}
      </Group>
      {drafts.length > 0 ? (
        <Group title="Drafts">
          {drafts.map((d) => <GroupRow key={d.id} icon="create-outline" title={all.find((t) => t.id === d.templateId)?.name ?? "Form"} sub={new Date(d.updatedAt).toLocaleString()} onPress={() => setOpenDraft(d.id)} onLongPress={() => setDrafts(drafts.filter((x) => x.id !== d.id))} />)}
        </Group>
      ) : null}
      <H>Build your own</H>
      {builder ? (
        <Card>
          <Field label="Form name" value={builder.name} onChangeText={(v) => setBuilder({ ...builder, name: v })} />
          <Field label="Fields, one per line" hint="End a line with *long, *date, *check or *signature to change its type." value={builder.fields} onChangeText={(v) => setBuilder({ ...builder, fields: v })} multiline />
          <Button small label="Save template" disabled={!builder.name.trim() || !builder.fields.trim()} onPress={() => {
            const fields = builder.fields.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(.*?)\s*\*(long|date|check|signature)$/); return m ? f(m[1], m[2] as FieldDef["type"]) : f(l); });
            setCustom([...custom, { id: uid(), name: builder.name.trim(), category: "Custom", fields, source: "custom", version: 1 }]); setBuilder(null);
          }} />
        </Card>
      ) : <Button kind="ghost" label="New template" onPress={() => setBuilder({ name: "", fields: "" })} />}
      <P muted small>Use your agency's official forms wherever they're required. You can rebuild them here as templates.</P>
      <Card title="Import a template from your agency" body="Paste the template your agency gave you.">
        <Field label="Template" value={importText} onChangeText={setImportText} multiline autoCapitalize="none" />
        <Button small label="Import" disabled={!importText.trim()} onPress={() => {
          try {
            const r = JSON.parse(importText);
            if (typeof r.name !== "string" || !Array.isArray(r.fields)) throw new Error("Needs name and fields");
            const fields = r.fields.map((x: { label: string; type?: string }) => f(String(x.label), (["text", "long", "date", "check", "signature"].includes(x.type ?? "") ? x.type : "text") as FieldDef["type"]));
            setCustom([...custom, { id: uid(), name: r.name, category: String(r.category ?? "Imported"), fields, source: "imported", version: Number(r.version ?? 1) }]); setImportText("");
          } catch (e) { Alert.alert("Couldn't import", (e as Error).message); }
        }} />
      </Card>
    </Screen>
  );
}
