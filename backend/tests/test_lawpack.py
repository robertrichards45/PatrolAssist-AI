import json

from scripts.build_lawpack import build
from tests.test_platform import PAGE, UCMJ, USLM, _zip


def test_lawpack_contains_official_text_for_every_starter_monitor(tmp_path):
    t18 = USLM.replace(b"/us/usc/t18/s1002", b"/us/usc/t18/s1003")
    pages = {"https://uscode.house.gov/download/download.shtml": PAGE.replace(b"</html>", b'<a href="releasepoints/us/pl/119/80/xml_usc21@119-80.zip">21</a></html>')}
    zips = {"xml_usc10@": UCMJ, "xml_usc18@": t18,
            "xml_usc21@": b'<uscDoc xmlns="http://xml.house.gov/schemas/uslm/1.0"><section identifier="/us/usc/t21/s841"><num>841.</num><heading>Prohibited acts A</heading><content>It shall be unlawful for any person knowingly or intentionally to manufacture, distribute, or dispense a controlled substance.</content></section></uscDoc>'}
    def fetch(url):
        if url in pages:
            return pages[url]
        return _zip(next(v for k, v in zips.items() if k in url))
    pack = build(fetch=fetch)
    by = {(v["jurisdiction"], v["citation"]) for v in pack["versions"]}
    assert ("US-MIL", "10 U.S.C. 831") in by and ("US-FED", "18 U.S.C. 1001") in by and ("US-FED", "21 U.S.C. 841") in by
    assert all(v["official_text"] and v["summary"] is None and v["official_source_url"].startswith("https://uscode.house.gov/") for v in pack["versions"])
    assert {s["release_point"] for s in pack["sources"]} == {"119-80"}
    json.dumps(pack)  # serializable
