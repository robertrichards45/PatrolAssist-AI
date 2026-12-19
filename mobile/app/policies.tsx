import { Stack } from "expo-router";
import { ToolHero } from "../src/premium";
import { useState } from "react";
import { Alert } from "react-native";
import { api } from "../src/api";
import { Department, DEPT_KEY, POLICY_KEY, PolicyLibrary, syncDepartment } from "../src/department";
import { rank } from "../src/core/search";
import { useStored } from "../src/store";
import { Button, Card, Empty, Field, H, Item, P, Screen, TwoPane, useLayout } from "../src/ui";

export default function Policies() {
  const [dept] = useStored<Department>(DEPT_KEY, null);
  const [lib, setLib] = useStored<PolicyLibrary>(POLICY_KEY, { lastSync: null, policies: [] });
  const [q, setQ] = useState("");
  const { split: wide } = useLayout();
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState({ number: "", title: "", category: "General", text: "", effective_date: "", change_note: "" });
  const canPublish = dept && (dept.role === "supervisor" || dept.role === "org_admin");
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
