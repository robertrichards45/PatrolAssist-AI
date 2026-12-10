import type { FiveW } from "../../src/core/narrative";

export const sample: FiveW = {
  incidentType: "theft", date: "2026-03-04", location: "1200 Main Street", who: [{ id: "1", role: "Victim", name: "Dana Ruiz" }],
  facts: [
    { id: "2", text: "the bicycle was missing from the rack", attribution: "reported", source: "Ruiz", time: "14:20" },
    { id: "1", text: "a cut cable lock on the ground", attribution: "observed", time: "14:05" },
  ],
  actions: ["photographed the lock", "provided a case number"], disposition: "Report only; forwarded to investigations",
};
