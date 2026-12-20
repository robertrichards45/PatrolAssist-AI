import assert from "node:assert/strict";
import { test } from "node:test";
import { applyUpdates, emptyLibrary, LawVersion, searchLocal } from "../src/core/lawSync";

const v = (jurisdiction: string, citation: string, title: string, official_text: string, legal_status = "in_effect"): LawVersion => ({
  jurisdiction, citation, title, official_text, version: 1, legal_status, official_source_url: "https://example.gov", effective_date: null, verified_at: "2026-11-28", summary: null,
} as unknown as LawVersion);

const lib = applyUpdates(emptyLibrary(), [
  v("US-FED", "18 U.S.C. 1661", "Robbery ashore", "Whoever, being engaged in any piratical cruise, commits robbery ashore shall be imprisoned for life. Robbery robbery."),
  v("US-TX", "Tex. Penal Code § 29.02", "Robbery", "A person commits an offense if, in the course of committing theft, he causes bodily injury."),
  v("US-TX", "Tex. Penal Code § 49.04", "Driving While Intoxicated", "A person commits an offense if the person is intoxicated while operating a motor vehicle in a public place."),
  v("US-TX", "Tex. Transp. Code § 524.001", "Definitions", "In this chapter alcohol concentration and driving while intoxicated mean as defined in the Penal Code. Intoxicated intoxicated."),
]).library;

test("a section titled exactly the search term comes first, ahead of federal law using the word more", () => {
  assert.equal(searchLocal(lib, "robbery", ["US-TX", "US-FED"])[0].current.citation, "Tex. Penal Code § 29.02");
});

test("plain-language synonyms find the statute by its title phrase", () => {
  assert.equal(searchLocal(lib, "dwi", ["US-TX", "US-FED"])[0].current.citation, "Tex. Penal Code § 49.04");
});

test("an exact citation always comes first, and only the officer's jurisdictions are searched", () => {
  assert.equal(searchLocal(lib, "18 U.S.C. 1661", ["US-TX", "US-FED"])[0].current.citation, "18 U.S.C. 1661");
  assert.ok(searchLocal(lib, "robbery", ["US-FED"]).every((e) => e.current.jurisdiction === "US-FED"));
});

import { commonNameHits } from "../src/core/lawSync";

test("common names point to the section officers mean, longest name first, only in their jurisdictions", () => {
  assert.deepEqual(commonNameHits("aggravated assault", ["US-TX"]).slice(0, 2), ["US-TX|Tex. Penal Code § 22.02", "US-TX|Tex. Penal Code § 22.01"]);
  assert.equal(commonNameHits("Possession of marijuana?", ["US-NC"])[0], "US-NC|N.C. Gen. Stat. § 90-95");
  assert.deepEqual(commonNameHits("possession of marijuana", ["US-FED"]), []);
  assert.equal(commonNameHits("battery", ["US-TX"])[0], "US-TX|Tex. Penal Code § 22.01"); // battery is charged as assault in Texas
  assert.deepEqual(commonNameHits("weather radar", ["US-TX"]), []); // words, not substrings: nothing about "theft" in "the ft"
});

test("every common-name citation exists in the shipped law packs", async () => {
  const { readFileSync } = await import("node:fs");
  const COMMON = JSON.parse(readFileSync("src/core/common_names.json", "utf8")) as Record<string, Record<string, string[]> | string>;
  const have = new Set<string>();
  for (const f of ["tx", "fl", "nc", "va", "wa", "az", "oh", "co", "mi", "pa", "mo", "wi", "mn"]) {
    try { for (const v of JSON.parse(readFileSync(`assets/law/${f}.lawpack`, "utf8")).versions) have.add(`${v.jurisdiction}|${v.citation}`); } catch { /* pack not built yet */ }
  }
  for (const [j, table] of Object.entries(COMMON)) {
    if (typeof table === "string") continue;
    for (const cites of Object.values(table)) for (const c of cites) assert.ok(have.has(`${j}|${c}`), `${j} ${c} is not in the law pack`);
  }
});

test("the section that defines the crime outranks procedure sections that mention it more", () => {
  const l = applyUpdates(emptyLibrary(), [
    v("US-TX", "Tex. Code Crim. Proc. art. 99.01", "Trespass Warnings and Records", "Trespass warnings. A trespass warning record shall list each trespass warning, trespass notice and trespass location. Trespass trespass."),
    v("US-TX", "Tex. Penal Code § 30.05", "Criminal Trespass", "A person commits an offense if the person enters or remains on property of another without effective consent."),
  ]).library;
  assert.equal(searchLocal(l, "trespass", ["US-TX"])[0].current.citation, "Tex. Penal Code § 30.05");
});


test("current lookup excludes repealed text but keeps active text searchable", () => {
  const l = applyUpdates(emptyLibrary(), [
    v("US-CO", "Colo. Rev. Stat. § 18-5-703", "Criminal possession of a financial transaction device", "Repealed text.", "repealed"),
    v("US-CO", "Colo. Rev. Stat. § 18-5-702", "Fraud by use of a financial transaction device", "A person commits an offense if the person uses a financial transaction device with intent to defraud."),
  ]).library;
  assert.equal(searchLocal(l, "financial transaction device", ["US-CO"])[0].current.citation, "Colo. Rev. Stat. § 18-5-702");
  assert.ok(searchLocal(l, "financial transaction device", ["US-CO"]).every((e) => e.current.legal_status === "in_effect"));
});
