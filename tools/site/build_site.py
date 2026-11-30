"""Builds docs/ (GitHub Pages) from PRIVACY.md: docs/privacy.html and a short docs/index.html."""
import pathlib, markdown
ROOT = pathlib.Path(__file__).resolve().parents[2]
CSS = """
:root{--bg:#0F1720;--ink:#ECE7DC;--muted:#A2ADBA;--line:#2A3644;--amber:#F2A541;--panel:#141E29}
@media (prefers-color-scheme: light){:root{--bg:#E9EDF0;--ink:#16202A;--muted:#4B5763;--line:#C9D1D8;--amber:#9A5B00;--panel:#F4F6F8}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 "Barlow",system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:46rem;margin:0 auto;padding:3rem 1.25rem 4rem}
.mark{display:inline-block;width:2.2rem;height:.3rem;border-radius:3px;background:var(--amber);margin-bottom:1rem}
h1{font:600 2.2rem/1.15 "Barlow Condensed","Barlow",system-ui,sans-serif;margin:0 0 .5rem}
h2{font:600 1.45rem/1.25 "Barlow Condensed","Barlow",system-ui,sans-serif;margin:2.4rem 0 .6rem;padding-top:1.2rem;border-top:1px solid var(--line)}
p,li{color:var(--ink)} em{color:var(--muted);font-style:normal}
a{color:var(--amber)} a:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
table{width:100%;border-collapse:collapse;margin:1rem 0;font-size:.95rem;display:block;overflow-x:auto}
th,td{text-align:left;vertical-align:top;padding:.55rem .6rem;border-bottom:1px solid var(--line)}
th{color:var(--muted);font-weight:600}
code{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:.05rem .3rem}
footer{margin-top:3rem;color:var(--muted);font-size:.9rem}
"""
FONTS = ""  # no third-party font requests on the privacy page


def page(title, body):
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>{FONTS}<style>{CSS}</style></head><body><main><span class="mark" aria-hidden="true"></span>
{body}
<footer>PatrolAssist AI · <a href="privacy.html">Privacy policy</a> · <a href="https://github.com/robertrichards45/PatrolAssist-AI/issues">Support</a></footer></main></body></html>
"""


md = (ROOT / "PRIVACY.md").read_text(encoding="utf-8").replace("# PatrolAssist AI — Privacy Policy", "# Privacy policy", 1)
(ROOT / "docs").mkdir(exist_ok=True)
(ROOT / "docs/privacy.html").write_text(page("PatrolAssist AI privacy policy", markdown.markdown(md, extensions=["tables"])), encoding="utf-8")
(ROOT / "docs/index.html").write_text(page("PatrolAssist AI", """<h1>PatrolAssist AI</h1>
<p>A field reference and report assistant for law enforcement officers. State law, built into the phone and searchable with no signal; report narratives built only from the facts you record; crash and scene diagrams; training and qualification tracking.</p>
<h2>Privacy</h2><p>Without an agency server, nothing leaves your phone. No ads, no tracking, no analytics. Read the <a href="privacy.html">privacy policy</a>.</p>
<h2>Support</h2><p>Report a problem or ask a question on <a href="https://github.com/robertrichards45/PatrolAssist-AI/issues">the support page</a>.</p>"""), encoding="utf-8")
(ROOT / "docs/.nojekyll").write_text("", encoding="utf-8")
print("built docs/")
