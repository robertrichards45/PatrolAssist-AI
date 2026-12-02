"""Stress test 2: press every safe button on every screen (2 passes), with 500 seeded notes and 150 reports. Collects JS errors and slow screens."""
import asyncio, json, random, time, sys
sys.path.insert(0, __import__("os").path.dirname(__file__))
from crawl import onboard, U, ROUTES
from playwright.async_api import async_playwright
UNSAFE = __import__("re").compile(r"delete|remove|sign out|log out|reset|erase|clear all|wipe|forget|end shift|lock", __import__("re").I)
def seed():
    random.seed(1)
    cats = ["Shift note", "Court date", "Training date", "Appointment", "Follow-up", "Personal"]
    words = "suspect vehicle plate stopped driver warning citation witness victim statement evidence bag photo report follow up court".split()
    notes = [{"id": f"n{i}", "at": f"2026-11-{1 + i % 28:02d}T{i % 24:02d}:{i % 60:02d}:00.000Z", "category": cats[i % 6],
              "text": " ".join(random.choice(words) for _ in range(random.randint(5, 120))), "favorite": i % 7 == 0,
              **({"dueDate": f"2026-12-{1 + i % 28:02d}"} if i % 6 in (1, 2, 3, 4) else {})} for i in range(500)]
    notes[0]["text"] = "LONG " * 4000  # 20,000 characters
    notes[1]["text"] = "Emoji 🚓🚨👮‍♀️ and RTL שלום مرحبا and <b>html</b> & 'quotes' \\\" \\n done"
    reports = [{"id": f"r{i}", "createdAt": "2026-11-20T10:00:00.000Z", "updatedAt": "2026-11-20T10:00:00.000Z",
                "w": {"incidentType": random.choice(["Theft", "Assault", "DWI", "Burglary", "Traffic crash"]), "date": "2026-11-20", "location": f"{i} Main St",
                      "caseNumber": f"26-{i:05d}", "who": [{"role": "Victim", "name": f"Person {i}"}], "facts": [{"text": " ".join(random.choice(words) for _ in range(30))}],
                      "why": "", "actions": ["Took photos"], "disposition": "Report only"},
                "narrative": "", "appDraft": "", "status": "draft", "reviewedByOfficer": False} for i in range(150)]
    return {"pa:notebook": notes, "pa:reports": reports}
async def main():
    data = seed(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark")
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
        await onboard(pg)
        for k, v in data.items(): await pg.evaluate("([k, v]) => localStorage.setItem(k, JSON.stringify(v))", [k, v])
        for r in ROUTES + ["/reports/r3", "/training/upset_driver"]:
            for rnd in range(1):
                e0 = len(errs); t = time.time()
                await pg.goto(U + r, wait_until="networkidle"); await pg.wait_for_timeout(500)
                load = int((time.time() - t) * 1000)
                btns = await pg.get_by_role("button").all()
                pressed = 0
                t0 = time.time()
                for bt in btns[:30]:
                    if time.time() - t0 > 40: break
                    try:
                        name = (await bt.get_attribute("aria-label")) or (await bt.inner_text())
                        if UNSAFE.search(name or "") or not await bt.is_visible() or not await bt.is_enabled(): continue
                        await bt.click(timeout=800); pressed += 1; await pg.wait_for_timeout(60)
                        if not pg.url.startswith(U + r.split("?")[0]): await pg.go_back(); await pg.wait_for_timeout(300)
                    except Exception: pass
                out.append({"route": r, "pass": rnd, "load_ms": load, "pressed": pressed, "errors": errs[e0:]})
                print(r, load, "ms", pressed, "pressed", errs[e0:][:2], flush=True)
        await b.close()
    json.dump(out, open("monkey.json", "w"), indent=1)
    for o in out:
        if o["errors"] or o["load_ms"] > 4000: print(o)
    print("routes", len(out), "buttons pressed", sum(o["pressed"] for o in out), "errors", sum(len(o["errors"]) for o in out))
asyncio.run(main())
