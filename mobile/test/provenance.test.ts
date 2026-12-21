import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyUpdates, emptyLibrary, type LawVersion } from "../src/core/lawSync";
import { searchLaw } from "../src/core/lawSearch";

describe("MCPD provenance & fail-closed fallback", () => {
  it("falls back to official primary packs when MCPD corpus is disabled", () => {
    const v: LawVersion = {
      citation: "O.C.G.A. § 16-8-2",
      jurisdiction: "US-GA",
      title: "Theft by taking",
      version: 1,
      official_text: "A person commits the offense of theft by taking when he unlawfully takes any property.",
      legal_status: "in_effect",
      effective_date: "2022-01-01",
      official_source_url: "https://www.legis.ga.gov/",
      verified_at: "2026-12-20T00:00:00Z",
    };
    const { library } = applyUpdates(emptyLibrary(["US-GA"]), [v]);
    const hits = searchLaw(library, "theft by taking", ["US-GA"], { allowMcpdCorpus: false });
    assert.equal(hits.length, 1);
    assert.equal(hits[0].provenance, "official_primary_pack");
    assert.equal(hits[0].entry?.current.citation, "O.C.G.A. § 16-8-2");
  });
});
