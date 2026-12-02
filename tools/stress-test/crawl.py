"""Stress test 1: every screen, phone + iPad, dark + light. Collects JS errors, console errors, horizontal overflow, load time."""
import asyncio, json, sys, time
from playwright.async_api import async_playwright
U = "http://localhost:8765"
ROUTES = ["/home", "/tools", "/assistant", "/updates", "/profile", "/activity", "/calc", "/department", "/diagram", "/forms",
          "/incidents", "/law", "/notebook", "/plan", "/policies", "/privacy", "/quals", "/reports", "/scanner", "/settings",
          "/statements", "/training", "/training/lessons", "/mfa"]
async def onboard(pg):
    await pg.goto(U + "/", wait_until="networkidle"); await pg.wait_for_timeout(1200)
    await pg.get_by_text("Municipal police").click(); await pg.get_by_role("button", name="Continue").click(); await pg.wait_for_timeout(300)
    await pg.get_by_text("Texas", exact=True).first.click(); await pg.get_by_role("button", name="Continue").click(); await pg.wait_for_timeout(300)
    await pg.get_by_role("checkbox").nth(1).click(); await pg.get_by_role("button", name="Finish").click(); await pg.wait_for_timeout(3500)
async def run(name, w, h, scheme, out):
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": w, "height": h}, color_scheme=scheme)
        pg = await ctx.new_page(); errs = []; cons = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: cons.append(m.text[:200]) if m.type == "error" else None)
        await onboard(pg)
        for r in ROUTES:
            e0, c0 = len(errs), len(cons); t = time.time()
            await pg.goto(U + r, wait_until="networkidle"); await pg.wait_for_timeout(700)
            ms = int((time.time() - t) * 1000)
            ov = await pg.evaluate("""() => { const W = innerWidth; const bad = [];
              for (const el of document.querySelectorAll('div,span,input,img,svg')) { const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0 && (r.right > W + 1 || r.left < -1) && getComputedStyle(el).position !== 'fixed') {
                  let p = el.parentElement, scrolls = false; while (p) { const s = getComputedStyle(p); if (s.overflowX === 'auto' || s.overflowX === 'scroll' || s.overflowX === 'hidden') { scrolls = true; break; } p = p.parentElement; }
                  if (!scrolls) bad.push((el.innerText || el.tagName).slice(0, 40)); } }
              return [...new Set(bad)].slice(0, 4); }""")
            out.append({"cfg": name, "route": r, "ms": ms, "errors": errs[e0:], "console": [c for c in cons[c0:] if "favicon" not in c][:3], "overflow": ov})
            await pg.screenshot(path=f"./out/{name}{r.replace('/', '_')}.png")
        await b.close()
async def main():
    __import__("os").makedirs("out", exist_ok=True)
    out = []
    for cfg in [("phone-dark", 390, 844, "dark"), ("phone-light", 390, 844, "light"), ("small-dark", 320, 640, "dark"), ("ipad-dark", 1032, 1376, "dark")]:
        await run(*cfg, out)
    json.dump(out, open("./out/crawl.json", "w"), indent=1)
    for o in out:
        if o["errors"] or o["console"] or o["overflow"] or o["ms"] > 4000: print(o["cfg"], o["route"], o["ms"], o["errors"][:1], o["console"][:2], o["overflow"])
    print("checked", len(out), "screens")
if __name__ == "__main__": asyncio.run(main())
