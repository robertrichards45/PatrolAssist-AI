import asyncio, sys
from playwright.async_api import async_playwright
TAG, W, H, DPR = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4])
U = "http://localhost:8765"
async def shot(pg, n): await pg.wait_for_timeout(900); await pg.screenshot(path=f"/tmp/store/raw/{TAG}-{n}.png")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": W, "height": H}, device_scale_factor=DPR, color_scheme="dark")
        pg = await ctx.new_page(); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(U+"/", wait_until="networkidle"); await pg.wait_for_timeout(1200)
        await pg.get_by_text("Municipal police").click(); await pg.get_by_text("Continue").click(); await pg.wait_for_timeout(300)
        await pg.get_by_text("Texas", exact=True).first.click(); await pg.get_by_text("Continue").click(); await pg.wait_for_timeout(300)
        await pg.get_by_role("checkbox").nth(1).click(); await pg.get_by_text("Finish").click()
        for _ in range(60):
            await pg.wait_for_timeout(1000)
            if not await pg.get_by_text("Loading the built-in law library", exact=False).count(): break
        # 1 law
        await pg.goto(U+"/law", wait_until="networkidle"); await pg.wait_for_timeout(1500)
        await pg.locator("input").first.fill("robbery"); await pg.wait_for_timeout(1500)
        await pg.get_by_text("Tex. Penal Code § 29.02", exact=True).first.click(); await shot(pg, 1)
        # 2 home, on duty
        await pg.goto(U+"/home", wait_until="networkidle")
        for _ in range(40):
            await pg.wait_for_timeout(1000)
            if not await pg.get_by_text("Loading the built-in law library", exact=False).count(): break
        if await pg.get_by_label("Start shift").count(): await pg.get_by_label("Start shift").click()
        await pg.wait_for_timeout(3200); await shot(pg, 2)
        # 3 assistant
        await pg.get_by_text("Assistant", exact=True).click(); await pg.wait_for_timeout(1200)
        await pg.get_by_text("What's the law on resisting arrest?").click(); await pg.wait_for_timeout(2800); await shot(pg, 3)
        # 4 report
        await pg.goto(U+"/reports", wait_until="networkidle"); await pg.wait_for_timeout(1200)
        await pg.get_by_text("Theft", exact=True).click(); await pg.wait_for_timeout(1500)
        async def field(label, val):
            loc = pg.get_by_label(label, exact=True)
            if not await loc.count(): loc = pg.get_by_placeholder(label)
            await loc.first.fill(val)
        await pg.get_by_placeholder("Address, intersection or landmark").fill("1400 block of Main Street, Northgate Plaza")
        for role, name in [("Victim", "Dana Ortiz"), ("Witness", "Sam Reyes")]:
            await pg.get_by_role("radio", name=role).first.click()
            await pg.get_by_placeholder("Leave blank if unknown").fill(name)
            await pg.get_by_role("button", name="Add person").click(); await pg.wait_for_timeout(200)
        facts = [("14:05", "Ortiz parked her gray Honda Civic in the north lot and locked it"),
                 ("14:40", "Ortiz returned and found the rear passenger window broken"),
                 ("", "A black laptop bag was missing from the back seat"),
                 ]
        for t, f in facts:
            await pg.get_by_placeholder("e.g. the rear passenger window was broken").fill(f)
            await pg.get_by_placeholder("14:05").fill(t)
            await pg.get_by_role("button", name="Add fact").click(); await pg.wait_for_timeout(200)
        await pg.get_by_text("Someone told me", exact=True).first.click(); await pg.wait_for_timeout(200)
        await pg.get_by_label("Who said it").fill("Reyes")
        await pg.get_by_placeholder("e.g. the rear passenger window was broken").fill("he saw a man in a red hoodie walk away from the car carrying a black bag")
        await pg.get_by_role("button", name="Add fact").click(); await pg.wait_for_timeout(200)
        await pg.get_by_placeholder("Report only, cited, arrested, referred…").fill("Report only. Case referred to investigations.")
        await pg.get_by_role("button", name="Next: build narrative").click(); await pg.wait_for_timeout(1500)
        await pg.evaluate("document.querySelectorAll('*').forEach(e=>{if(e.scrollTop)e.scrollTop=0})"); await shot(pg, 4)
        # 5 diagram
        await pg.goto(U+"/diagram", wait_until="networkidle"); await pg.wait_for_timeout(1200)
        await pg.get_by_role("button", name="New diagram").click(); await pg.wait_for_timeout(1200)
        for lab in ["Road, across", "Road, up and down", "Vehicle", "Vehicle", "Direction"]:
            await pg.get_by_label(f"Add {lab}").click(); await pg.wait_for_timeout(250)
        # Skid marks drawn freehand in red (what an Apple Pencil stroke looks like).
        await pg.get_by_label("Draw with finger").click(); await pg.get_by_label("Red ink").click()
        cv = await pg.locator("svg").first.bounding_box()
        for dy in (0.0, 0.035):
            await pg.mouse.move(cv["x"] + cv["width"] * 0.12, cv["y"] + cv["height"] * (0.40 + dy)); await pg.mouse.down()
            for i in range(1, 26):
                await pg.mouse.move(cv["x"] + cv["width"] * (0.12 + 0.013 * i), cv["y"] + cv["height"] * (0.40 + dy + 0.0016 * i * i / 6), steps=2)
            await pg.mouse.up()
        await pg.get_by_label("Draw with finger").click()
        await pg.evaluate("document.querySelectorAll('*').forEach(e=>{if(e.scrollTop)e.scrollTop=0})")
        await shot(pg, 5)
        print(TAG, errs[:4])
        await b.close()
asyncio.run(main())
