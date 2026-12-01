/**
 * Handwriting ink: strokes of points with pen pressure, smoothed into curves whose width
 * follows the pressure, so an Apple Pencil signature looks like a pen signature.
 *
 * Saved form (compact text, safe to store and put in a PDF):
 *   "v2:" + strokes joined by "|", each stroke "x,y,p x,y,p …" (p = pressure 0–1).
 * Older signatures were a single SVG path ("M10,10 L…"); they still render as-is.
 */
export type InkPoint = { x: number; y: number; p: number };
export type Stroke = InkPoint[];
export type InkSegment = { d: string; w: number };

/** Finger touches have no pressure; they draw at a steady medium weight. */
export const FINGER_PRESSURE = 0.5;
const r1 = (n: number) => Math.round(n * 10) / 10;

export function widthFor(p: number, base = 2.6): number {
  const q = Math.max(0, Math.min(1, Number.isFinite(p) ? p : FINGER_PRESSURE));
  return Math.round(base * (0.45 + 1.1 * q) * 100) / 100;
}

export function serialize(strokes: Stroke[]): string {
  const kept = strokes.filter((s) => s.length > 0);
  if (!kept.length) return "";
  return "v2:" + kept.map((s) => s.map((pt) => `${r1(pt.x)},${r1(pt.y)},${Math.round(pt.p * 100) / 100}`).join(" ")).join("|");
}

export function parse(value: string): { strokes: Stroke[]; legacy?: string } {
  if (!value) return { strokes: [] };
  if (!value.startsWith("v2:")) return { strokes: [], legacy: value };
  const strokes = value.slice(3).split("|").map((s) => s.trim().split(/\s+/).filter(Boolean).map((t) => {
    const [x, y, p] = t.split(",").map(Number);
    return { x, y, p: Number.isFinite(p) ? p : FINGER_PRESSURE };
  }).filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y)));
  return { strokes: strokes.filter((s) => s.length) };
}

/**
 * Turns one stroke into short curve pieces. Each piece runs midpoint-to-midpoint through a
 * sample point (a quadratic curve), so joins are smooth; each carries its own width.
 */
export function segments(stroke: Stroke, base = 2.6): InkSegment[] {
  if (!stroke.length) return [];
  if (stroke.length === 1) {
    const { x, y, p } = stroke[0];
    return [{ d: `M${r1(x)},${r1(y)} L${r1(x + 0.1)},${r1(y)}`, w: widthFor(p, base) }];
  }
  if (stroke.length === 2) {
    const [a, b] = stroke;
    return [{ d: `M${r1(a.x)},${r1(a.y)} L${r1(b.x)},${r1(b.y)}`, w: widthFor((a.p + b.p) / 2, base) }];
  }
  const mid = (a: InkPoint, b: InkPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const out: InkSegment[] = [];
  let start = { x: stroke[0].x, y: stroke[0].y };
  for (let i = 1; i < stroke.length - 1; i++) {
    const m = mid(stroke[i], stroke[i + 1]);
    out.push({ d: `M${r1(start.x)},${r1(start.y)} Q${r1(stroke[i].x)},${r1(stroke[i].y)} ${r1(m.x)},${r1(m.y)}`, w: widthFor(stroke[i].p, base) });
    start = m;
  }
  const last = stroke[stroke.length - 1];
  out.push({ d: `M${r1(start.x)},${r1(start.y)} L${r1(last.x)},${r1(last.y)}`, w: widthFor(last.p, base) });
  return out;
}

/** A standalone SVG of the ink, for PDFs. Older single-path signatures render unchanged. */
export function inkSvg(value: string, width = 320, height = 140, color = "#000"): string {
  const { strokes, legacy } = parse(value);
  if (legacy) return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" style="border:1px solid #ccc"><path d="${legacy.replace(/[^MLQ0-9.,\s-]/g, "")}" stroke="${color}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const paths = strokes.flatMap((s) => segments(s)).map((g) => `<path d="${g.d}" stroke="${color}" stroke-width="${g.w}" fill="none" stroke-linecap="round"/>`).join("");
  return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" style="border:1px solid #ccc">${paths}</svg>`;
}

/** Drops points closer than `min` to the previous one, so a slow pencil doesn't bloat the saved signature. */
export function addPoint(stroke: Stroke, pt: InkPoint, min = 1.2): Stroke {
  const last = stroke[stroke.length - 1];
  if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < min) return stroke;
  return [...stroke, pt];
}
