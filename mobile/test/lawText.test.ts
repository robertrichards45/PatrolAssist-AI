import { test } from "node:test";
import assert from "node:assert/strict";
import { lawParagraphs } from "../src/core/lawText";

test("subsection markers get outline levels and the text is kept word for word", () => {
  const t = "(a) A person commits an offense if:\n(1) the person does X; or\n(A) under Y;\n(i) first;\n(ii) second;\n(B) under Z.\n(b) An offense is a felony.";
  const p = lawParagraphs(t);
  assert.deepEqual(p.map((x) => [x.marker, x.level]), [["(a)", 0], ["(1)", 1], ["(A)", 2], ["(i)", 3], ["(ii)", 3], ["(B)", 2], ["(b)", 0]]);
  assert.equal(p.map((x) => `${x.marker} ${x.body}`).join("\n"), t);
});

test("a lone lowercase (i) at the top level is a subsection letter, not a roman numeral", () => {
  const p = lawParagraphs("(h) Eighth.\n(i) Ninth.");
  assert.deepEqual(p.map((x) => x.level), [0, 0]);
});

test("stacked markers and unmarked lines", () => {
  const p = lawParagraphs("Sec. 1. Intro text.\n(a)(1) First.\n(2) Second.");
  assert.deepEqual(p.map((x) => [x.marker, x.level]), [["", 0], ["(a)(1)", 1], ["(2)", 1]]);
});
