import assert from "node:assert/strict";
import { test } from "node:test";
import { applyUpdates, emptyLibrary, LawVersion, searchLocal } from "../src/core/lawSync";

const v = (jurisdiction: string, citation: string, title: string, official_text: string): LawVersion => ({
  jurisdiction, citation, title, official_text, version: 1, legal_status: "in_effect", official_source_url: "https://example.gov", effective_date: null, verified_at: "2026-11-28", summary: null,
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
