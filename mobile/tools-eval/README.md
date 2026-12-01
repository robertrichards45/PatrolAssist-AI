# Law search evaluation (dev only)

Run from `mobile/`:

- `node --import tsx tools-eval/accuracy.ts [-v]` — every call-type phrasing, every state: is the right statute first?
- `node --import tsx tools-eval/accuracy2.ts [--2] [-v]` — held-out everyday phrasings (`heldout.ts`).
- `node --import tsx tools-eval/probe.ts US-TX "hit and run"` — top results for one query.
- `node --import tsx tools-eval/verify.ts US-TX` — every citation in `data/offense-maps/US-TX.json` exists in the pack.
- `node --import tsx tools-eval/build-offenses.ts` — rebuild `src/core/offenses.json` after editing `concepts.ts`, `extra-aliases.ts` or a state map.

Keep `test/heldout-queries.ts` in step with `heldout.ts`.
