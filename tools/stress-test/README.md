# Stress tests (web build)

Serve the web export on port 8765 (see tools/store-screenshots/README.md), then:

- `python3 crawl.py` — every screen at phone, small phone (320 px), iPad, dark and light: JS errors, console errors, content wider than the screen, load time.
- `python3 monkey.py` — seeds 500 notebook pages (one 20,000 characters, one with emoji/RTL/HTML) and 150 reports, then presses every safe button on every screen.
- `cd mobile && node --import tsx tools-eval/perf.ts` — law search speed on all 27,000 sections, including odd input.
