import { Stack } from "expo-router";
import { ToolHero } from "../src/premium";
import { useState } from "react";
import { Alert, Switch, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { api } from "../src/api";
import { Department, DEPT_KEY, POLICY_KEY, PolicyLibrary, syncDepartment } from "../src/department";
import { rank } from "../src/core/search";
import { useStored } from "../src/store";
import { Button, Card, Empty, Field, H, Item, P, Screen, Text, TwoPane, useLayout } from "../src/ui";
import { usePalette } from "../src/theme";

export default function Policies() {
  const [dept] = useStored<Department>(DEPT_KEY, null);
  const [lib, setLib] = useStored<PolicyLibrary>(POLICY_KEY, { lastSync: null, policies: [] });
  const [q, setQ] = useState("");
  const { split: wide } = useLayout();
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState({ number: "", title: "", category: "General", text: "", effective_date: "", change_note: "" });
  const canPublish = dept && (dept.role === "supervisor" || dept.role === "org_admin");
  const c = usePalette();
  // Importing a manual: the server splits it into drafts; the supervisor unticks or fixes, then publishes.
  const [drafts, setDrafts] = useState<{ number: string; title: string; text: string; on: boolean }[]>([]);
  const [busy, setBusy] = useState("");
  const pickManual = async () => {
    if (!dept) return;
    const pick = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"], copyToCacheDirectory: true });
    if (pick.canceled || !pick.assets?.[0]) return;
    setBusy("Reading the manual…");
    try { const r = await api.importPolicies(dept.id, pick.assets[0]); setDrafts(r.drafts.map((d) => ({ ...d, on: true }))); }
    catch (e) { Alert.alert("Couldn't import", (e as Error).message); }
    finally { setBusy(""); }
  };
  const publishDrafts = async () => {
    if (!dept) return;
    const chosen = drafts.filter((d) => d.on);
    let done = 0; const failed: string[] = [];
    for (const d of chosen) {
      setBusy(`Publishing ${done + 1} of ${chosen.length}…`);
      try { await api.publishPolicy(dept.id, { number: d.number, title: d.title, category: "General", text: d.text, effective_date: null, change_note: "Imported from the policy manual" }); done++; }
      catch { failed.push(d.number); }
    }
    setBusy(""); setDrafts(drafts.filter((d) => !d.on || failed.includes(d.number)));
    await syncDepartment();
    Alert.alert("Published", `${done} ${done === 1 ? "policy" : "policies"} published to your department.${failed.length ? ` Not published: ${failed.join(", ")}.` : ""}`);
  };
  const list = q.trim() ? rank(q, lib.policies.map((p) => ({ citation: p.number, title: p.title, text: p.text }))).map((r) => lib.policies[r.index]) : lib.policies;
  const p = lib.policies.find((x) => x.number === open);

  const detail = (p: (typeof lib.policies)[number]) => (
    <>
        <Card title={`${p.number} — ${p.title}`} badge={p.status === "rescinded" ? "Rescinded" : `Version ${p.version}`} body={`${p.category}${p.effective_date ? ` · effective ${p.effective_date}` : ""} · published ${p.published_at.slice(0, 10)}${p.change_note ? `\nWhat changed: ${p.change_note}` : ""}`} />
        <Card body={p.text} />
        {p.history.length > 1 && <Card title="History" body={p.history.map((h) => `v${h.version} · ${h.published_at.slice(0, 10)}${h.change_note ? ` · ${h.change_note}` : ""}`).join("\n")} />}
      <Button kind="ghost" label={wide ? "Mark read" : "Back"} onPress={() => { setLib({ ...lib, policies: lib.policies.map((x) => (x.number === p.number ? { ...x, unread: false } : x)) }); if (!wide) setOpen(null); }} />
    </>
  );

  if (p && !wide) return <Screen><Stack.Screen options={{ title: `${p.number}` }} />{detail(p)}</Screen>;

  const listPane = (
    <>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="policies" title={dept ? `${dept.name} policies` : "Policy Library"} />
      {!dept ? <Empty icon="shield-checkmark-outline" title="No department yet" text="Join your department with the code your supervisor gives you, under Tools, then Department." /> : (
        <>
          <P muted small>{lib.lastSync ? `Updated ${new Date(lib.lastSync).toLocaleString()}.` : "Not synced yet."} Your department's approved policies always take priority over general guidance in this app.</P>
          <Button small kind="ghost" label="Sync" onPress={() => syncDepartment()} />
          <Field label="Search policies" value={q} onChangeText={setQ} />
          {list.length === 0 ? <Empty icon="document-outline" title="No policies published" text="Policies your department publishes will appear here, with changes marked." /> : list.map((x) => <Item key={x.number} title={`${x.number} ${x.title}`} sub={`${x.category} · v${x.version}${x.status === "rescinded" ? " · rescinded" : ""}`} right={x.unread ? "Updated" : undefined} onPress={() => setOpen(x.number)} />)}
          {canPublish && (
            <>
              <H>Import your policy manual</H>
              <P muted small>Pick a PDF or Word file of your manual. PatrolAssist splits it into separate policies by their headings (like "300 Use of Force" or "General Order 4.02"), using your exact wording. Nothing is published until you review and tap Publish.</P>
              <Button kind="ghost" icon="document-attach-outline" label={busy || "Import from a file"} disabled={!!busy} onPress={pickManual} />
              {drafts.length ? (
                <Card title={`${drafts.length} policies found`} body="Untick any that were split wrong, or fix the number and title. Publishing an existing number adds a new version.">
                  {drafts.map((d, i) => (
                    <View key={i} style={{ gap: 6, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                        <Switch value={d.on} onValueChange={(on) => setDrafts(drafts.map((x, k) => (k === i ? { ...x, on } : x)))} accessibilityLabel={`Include ${d.number} ${d.title}`} />
                        <Text style={{ color: c.text, fontWeight: "600", flex: 1 }} numberOfLines={2}>{`${d.number}  ${d.title}`}</Text>
                      </View>
                      {d.on ? (
                        <>
                          <Field label="Number" value={d.number} onChangeText={(v) => setDrafts(drafts.map((x, k) => (k === i ? { ...x, number: v } : x)))} />
                          <Field label="Title" value={d.title} onChangeText={(v) => setDrafts(drafts.map((x, k) => (k === i ? { ...x, title: v } : x)))} />
                          <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 19 }} numberOfLines={4}>{d.text}</Text>
                        </>
                      ) : null}
                    </View>
                  ))}
                  <Button label={busy || `Publish ${drafts.filter((d) => d.on).length} to department`} disabled={!!busy || !drafts.some((d) => d.on && d.number.trim() && d.title.trim())} onPress={publishDrafts} />
                  <Button kind="ghost" label="Discard import" onPress={() => setDrafts([])} />
                </Card>
              ) : null}
              <H>Publish a policy or new version</H>
              <Field label="Number" value={draft.number} onChangeText={(v) => setDraft({ ...draft, number: v })} placeholder="e.g. 300.1" />
              <Field label="Title" value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} />
              <Field label="Category" value={draft.category} onChangeText={(v) => setDraft({ ...draft, category: v })} />
              <Field label="Effective date (optional)" value={draft.effective_date} onChangeText={(v) => setDraft({ ...draft, effective_date: v })} placeholder="YYYY-MM-DD" />
              <Field label="What changed" value={draft.change_note} onChangeText={(v) => setDraft({ ...draft, change_note: v })} />
              <Field label="Policy text" value={draft.text} onChangeText={(v) => setDraft({ ...draft, text: v })} multiline style={{ minHeight: 200 }} />
              <Button label="Publish to department" disabled={!draft.number || !draft.title || !draft.text} onPress={async () => {
                try { const r = await api.publishPolicy(dept.id, { ...draft, effective_date: draft.effective_date || null }); Alert.alert("Published", `Version ${r.version}`); setDraft({ number: "", title: "", category: "General", text: "", effective_date: "", change_note: "" }); await syncDepartment(); }
                catch (e) { Alert.alert("Couldn't publish", (e as Error).message); }
              }} />
            </>
          )}
        </>
      )}
    </>
  );
  // Unfolded / tablet: policy list on the left, the open policy on the right.
  if (wide) return <TwoPane left={listPane} right={p ? detail(p) : <Card title="Select a policy" body="Its full text, what changed and its version history appear here." />} />;
  return <Screen>{listPane}</Screen>;
}
