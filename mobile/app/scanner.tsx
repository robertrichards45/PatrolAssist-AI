import { File, Paths } from "expo-file-system";
import { ToolHero } from "../src/premium";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Stack } from "expo-router";
import { useState } from "react";
import { Alert, Image, View } from "react-native";
import { esc, sharePdf } from "../src/pdf";
import { uid, useStored } from "../src/store";
import { Button, Card, Empty, Field, Item, P, Row, Screen } from "../src/ui";

type Page = { uri: string; width: number; height: number };
type Scan = { id: string; title: string; createdAt: string; pages: Page[]; notes?: string };
const KEY = "scans";

/** Process an image (rotate, trim margins, shrink for PDF) and keep the result in the app's documents folder. */
async function process(uri: string, w: number, h: number, rotate = 0, trimPct = 0): Promise<Page> {
  let ctx = ImageManipulator.manipulate(uri);
  if (rotate) ctx = ctx.rotate(rotate);
  const rw = rotate % 180 ? h : w, rh = rotate % 180 ? w : h;
  if (trimPct) ctx = ctx.crop({ originX: Math.round(rw * trimPct), originY: Math.round(rh * trimPct), width: Math.round(rw * (1 - 2 * trimPct)), height: Math.round(rh * (1 - 2 * trimPct)) });
  const fw = trimPct ? Math.round(rw * (1 - 2 * trimPct)) : rw;
  if (fw > 1700) ctx = ctx.resize({ width: 1700 });
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ compress: 0.6, format: SaveFormat.JPEG });
  const dest = new File(Paths.document, `scan-${uid()}.jpg`);
  new File(out.uri).copy(dest);
  return { uri: dest.uri, width: out.width, height: out.height };
}

export default function Scanner() {
  const [scans, setScans] = useStored<Scan[]>(KEY, []);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scan = scans.find((s) => s.id === openId);
  const save = (pages: Page[], title?: string, notes?: string) => setScans(scans.map((s) => (s.id === openId ? { ...s, pages, title: title ?? s.title, notes: notes ?? s.notes } : s)));

  async function add(source: "camera" | "library") {
    try {
      if (source === "camera") {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) return Alert.alert("Camera access is off", "Turn it on in Settings, then PatrolAssist.");
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.9, allowsEditing: source === "camera", allowsMultipleSelection: source === "library", selectionLimit: 20 };
      const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled) return;
      setBusy(true);
      const pages = [...(scan?.pages ?? [])];
      for (const a of res.assets) pages.push(await process(a.uri, a.width, a.height));
      save(pages);
    } catch (e) { Alert.alert("Couldn't add page", (e as Error).message); } finally { setBusy(false); }
  }

  async function edit(i: number, rotate: number, trim: number) {
    setBusy(true);
    try {
      const pg = scan!.pages[i];
      const next = await process(pg.uri, pg.width, pg.height, rotate, trim);
      try { new File(pg.uri).delete(); } catch { /* already gone */ }
      save(scan!.pages.map((p, j) => (j === i ? next : p)));
    } catch (e) { Alert.alert("Couldn't edit page", (e as Error).message); } finally { setBusy(false); }
  }

  async function exportPdf() {
    try {
    const imgs = scan!.pages.map((p) => `data:image/jpeg;base64,${new File(p.uri).base64Sync()}`);
    const noteHtml = scan!.notes?.trim() ? `<div style="page-break-before:always"><h3>Transcribed Notes</h3><p style="white-space:pre-wrap;line-height:1.5">${esc(scan!.notes)}</p></div>` : "";
    await sharePdf(scan!.title, imgs.map((src, i) => `<div style="page-break-after:${i < imgs.length - 1 ? "always" : "auto"};text-align:center"><img src="${src}" style="max-width:100%;max-height:9.5in"/><p style="font-size:9pt;color:#666">${esc(scan!.title)} — page ${i + 1} of ${imgs.length}</p></div>`).join("") + noteHtml);
    } catch (e) { Alert.alert("Couldn't share the PDF", (e as Error).message); }
  }

  if (scan) {
    return (
      <Screen>
        <Stack.Screen options={{ title: scan.title }} />
        <Field label="Title" value={scan.title} onChangeText={(t) => save(scan.pages, t)} />
        <Row><View style={{ flex: 1 }}><Button label="Take photo" disabled={busy} onPress={() => add("camera")} /></View><View style={{ flex: 1 }}><Button kind="ghost" label="From photos" disabled={busy} onPress={() => add("library")} /></View></Row>
        {busy && <P muted small>Processing…</P>}
        {scan.pages.length === 0 ? <Empty text="No pages yet. Lay the document flat in good light." /> : scan.pages.map((p, i) => (
          <Card key={p.uri} title={`Page ${i + 1}`}>
            <Image source={{ uri: p.uri }} style={{ width: "100%", aspectRatio: p.width / p.height, borderRadius: 8 }} resizeMode="contain" />
            <Row wrap>
              <Button small kind="ghost" label="Rotate" disabled={busy} onPress={() => edit(i, 90, 0)} />
              <Button small kind="ghost" label="Trim edges" disabled={busy} onPress={() => edit(i, 0, 0.04)} />
              {i > 0 && <Button small kind="ghost" label="Move up" onPress={() => { const ps = [...scan.pages]; [ps[i - 1], ps[i]] = [ps[i], ps[i - 1]]; save(ps); }} />}
              <Button small kind="danger" label="Remove" onPress={() => { try { new File(p.uri).delete(); } catch { /* ignore */ } save(scan.pages.filter((_, j) => j !== i)); }} />
            </Row>
          </Card>
        ))}
        <Button label="Share as PDF" disabled={!scan.pages.length || busy} onPress={() => exportPdf().catch((e) => Alert.alert("Export failed", String(e)))} />
        <Field label="Transcribed notes (optional, on-device)" value={scan.notes ?? ""} onChangeText={(t) => save(scan.pages, scan.title, t)} multiline placeholder="Type or dictate any text you want included in the PDF. No cloud OCR is used." />
        <Button kind="ghost" label="All scans" onPress={() => setOpenId(null)} />
        <P muted small>Scans and notes stay on this phone and are never sent to an AI service. Follow your agency's rules before scanning documents with personal or case information.</P>
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "" }} />
      <ToolHero id="scanner" />
      <Button label="New scan" onPress={() => { const s: Scan = { id: uid(), title: `Scan ${new Date().toLocaleDateString()}`, createdAt: new Date().toISOString(), pages: [] }; setScans([s, ...scans]); setOpenId(s.id); }} />
      {scans.length === 0 ? <Empty icon="scan-outline" title="No scans yet" text="Tap New scan to photograph a document. Pages are combined into one PDF you can share." /> : scans.map((s) => (
        <Item key={s.id} title={s.title} sub={`${s.pages.length} page(s) · ${new Date(s.createdAt).toLocaleDateString()}`} onPress={() => setOpenId(s.id)}
          onLongPress={() => Alert.alert("Delete scan?", s.title, [{ text: "Cancel" }, { text: "Delete", style: "destructive", onPress: () => { s.pages.forEach((p) => { try { new File(p.uri).delete(); } catch { /* ignore */ } }); setScans(scans.filter((x) => x.id !== s.id)); } }])} />
      ))}
    </Screen>
  );
}
