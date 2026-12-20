/** Realistic Law Lookup accuracy tests across all 7 law enforcement roles and priority jurisdictions. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";
import { searchLaw } from "../src/core/lawSearch";

let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) {
  all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
}
const lib = applyUpdates(emptyLibrary(), all).library;

const topCitations = (q: string, juris: string[], n = 5) =>
  searchLaw(lib, q, juris)
    .slice(0, n)
    .map((f) => f.entry?.current.citation ?? f.curated?.entry.code ?? f.key);

test("civilian police officer (Georgia): core patrol calls rank accurately", () => {
  const ga = ["US-GA", "US-FED"];
  assert.ok(topCitations("drunk driver swerving", ga).includes("O.C.G.A. § 40-6-391"));
  assert.ok(topCitations("husband hit his wife", ga).includes("O.C.G.A. § 16-5-23"));
  assert.ok(topCitations("shoplifting at store", ga).includes("O.C.G.A. § 16-8-14"));
  assert.ok(topCitations("credit card fraud", ga).includes("O.C.G.A. § 16-9-33"));
  assert.ok(topCitations("trespassing refused to leave", ga).includes("O.C.G.A. § 16-7-21"));
});

test("military police (UCMJ + Georgia): distinguishes UCMJ and installation offenses", () => {
  const mil = ["US-GA", "US-MIL", "US-FED"];
  assert.ok(topCitations("soldier disobeyed direct order", mil).some((c) => c === "10 U.S.C. 892" || c === "Article 92"));
  assert.ok(topCitations("drug possession on duty", mil).some((c) => c === "10 U.S.C. 912a" || c === "Article 112a"));
  assert.ok(topCitations("damaged military property", mil).some((c) => c === "10 U.S.C. 908" || c === "Article 108"));
  assert.ok(topCitations("10 U.S.C. 831", mil).includes("10 U.S.C. 831"));
});

test("federal law enforcement: exact federal statutes and Assimilative Crimes Act resolve", () => {
  const fed = ["US-FED"];
  assert.equal(topCitations("18 U.S.C. 111", fed, 1)[0], "18 U.S.C. 111");
  assert.equal(topCitations("18 U.S.C. 1001", fed, 1)[0], "18 U.S.C. 1001");
  assert.equal(topCitations("18 U.S.C. 13", fed, 1)[0], "18 U.S.C. 13");
  assert.equal(topCitations("21 U.S.C. 841", fed, 1)[0], "21 U.S.C. 841");
});

test("patrol supervisor & traffic enforcement: arrest authority and traffic codes", () => {
  assert.ok(topCitations("arrest without a warrant", ["US-GA", "US-FED"]).includes("O.C.G.A. § 17-4-20"));
  assert.ok(topCitations("resisting arrest", ["US-GA", "US-FED"]).includes("O.C.G.A. § 16-10-24"));
  assert.ok(topCitations("hit and run", ["US-GA", "US-FED"]).includes("O.C.G.A. § 40-6-270"));
  assert.ok(topCitations("hit and run", ["US-TX", "US-FED"]).includes("Tex. Transp. Code § 550.021"));
  assert.ok(topCitations("dui", ["US-FL", "US-FED"]).includes("Fla. Stat. § 316.193"));
});

test("investigators & academy students: property crimes and no repealed results returned as current", () => {
  assert.ok(topCitations("burglary", ["US-TX", "US-FED"]).includes("Tex. Penal Code § 30.02"));
  assert.ok(topCitations("car stolen overnight", ["US-GA", "US-FED"]).includes("O.C.G.A. § 16-8-2"));
  const res = searchLaw(lib, "credit card fraud", ["US-CO", "US-FED"]).slice(0, 5);
  assert.ok(res.every((f) => !f.entry || f.entry.current.legal_status === "in_effect"));
});
