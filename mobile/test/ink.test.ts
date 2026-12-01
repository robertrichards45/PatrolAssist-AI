import { test } from "node:test";
import assert from "node:assert/strict";
import { addPoint, FINGER_PRESSURE, inkSvg, parse, segments, serialize, widthFor } from "../src/core/ink";

test("harder pencil pressure draws a thicker line; finger is medium", () => {
  assert.ok(widthFor(0.1) < widthFor(FINGER_PRESSURE));
  assert.ok(widthFor(FINGER_PRESSURE) < widthFor(0.95));
  assert.equal(widthFor(NaN), widthFor(FINGER_PRESSURE));
  assert.equal(widthFor(5), widthFor(1));
});

test("strokes survive saving and loading", () => {
  const strokes = [[{ x: 10, y: 20, p: 0.3 }, { x: 15.26, y: 22, p: 0.8 }], [{ x: 40, y: 40, p: 0.5 }]];
  const back = parse(serialize(strokes)).strokes;
  assert.equal(back.length, 2);
  assert.deepEqual(back[0][1], { x: 15.3, y: 22, p: 0.8 });
  assert.equal(serialize([]), "");
});

test("older single-path signatures still render", () => {
  const old = "M10,10 L20,20 L30,15";
  assert.equal(parse(old).legacy, old);
  assert.match(inkSvg(old), /d="M10,10 L20,20 L30,15"/);
});

test("a stroke becomes smooth curve pieces, each with its own width", () => {
  const s = [0, 1, 2, 3, 4].map((i) => ({ x: i * 10, y: i * 5, p: i / 4 }));
  const segs = segments(s);
  assert.equal(segs.length, 4);
  assert.ok(segs.some((g) => g.d.includes("Q")));
  assert.ok(segs[0].w < segs[segs.length - 1].w);
  assert.equal(segments([{ x: 1, y: 1, p: 0.5 }]).length, 1); // a dot still shows
});

test("tiny pencil jitters aren't saved as extra points", () => {
  let s = addPoint([], { x: 0, y: 0, p: 0.5 });
  s = addPoint(s, { x: 0.5, y: 0.5, p: 0.5 });
  s = addPoint(s, { x: 3, y: 0, p: 0.5 });
  assert.equal(s.length, 2);
});
