"""Builds the browser extension into extension/dist.

The writing screen comes from the demo page, the wording rules from lint.py, and the shared base
styles from page.html so every page in the extension shares one palette and typography.
    python extension/build.py [--for-tests]     (--for-tests also allows the practice copy on 127.0.0.1)
"""
import json
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE.parent / "src"
sys.path.insert(0, str(SRC))
from innoslate_mcp.lint import RULES, UNIT  # noqa: E402


PAGES = sorted(f"pages/{p.name}" for p in (HERE / "overview" / "pages").glob("*.js"))


def build(out: Path = HERE / "dist", for_tests: bool = False) -> Path:
    page = (SRC / "innoslate_mcp" / "demo" / "page.html").read_text(encoding="utf-8")
    css = re.search(r"<style[^>]*>(.*?)</style>", page, re.S)
    js = re.search(r"<script[^>]*>(.*?)</script>", page, re.S)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)

    # Shared styles extracted once from page.html and reused by both pages.
    (out / "shared.css").write_text(css.group(1), encoding="utf-8")
    rules_js = f"const RULES = {json.dumps(RULES)}, UNIT = {json.dumps(UNIT.pattern)};\n"
    connector_js = (HERE / "connector.js").read_text(encoding="utf-8")
    nav_js = (HERE / "nav.js").read_text(encoding="utf-8")

    # 1. Write requirements page
    html = page.replace(js.group(0), '<script src="app.js"></script>\n')
    html = html.replace(css.group(0), '<link rel="stylesheet" href="shared.css">')
    (out / "page.html").write_text(html, encoding="utf-8")
    ui_js = js.group(1).replace("__TOKEN__", "").replace("__PRACTICE__", "")
    (out / "app.js").write_text(rules_js + "\n" + connector_js + "\n" + ui_js + "\n" + nav_js, encoding="utf-8")

    # 2. Project overview page (reuses shared.css + rules + connector + modular overview/* + nav)
    overview_html = (HERE / "overview.html").read_text(encoding="utf-8")
    overview_parts = [
        (HERE / "overview" / name).read_text(encoding="utf-8")
        for name in ("ui.js", "icons.js", "chain.js", "graph.js", "naming.js", "draft.js", "kit.js", "office.js", *PAGES, "main.js")
    ]
    (out / "overview.html").write_text(overview_html, encoding="utf-8")
    for f in ("overview.css", "project.css", "decide.css", "diagrams.css", "review.css", "write.css", "office.css"):
        shutil.copyfile(HERE / f, out / f)
    if (HERE / "vendor").is_dir():   # open-source libraries, each with its licence, loaded only when a file is made or read
        shutil.copytree(HERE / "vendor", out / "vendor")
    (out / "overview.js").write_text("\n".join([rules_js, connector_js, *overview_parts, nav_js]), encoding="utf-8")

    for f in ("background.js", "launcher.js", "icon.png"):
        shutil.copyfile(HERE / f, out / f)
    if for_tests:   # the tests do not wait half a minute for an answer that never comes
        launcher = out / "launcher.js"
        launcher.write_text(launcher.read_text(encoding="utf-8").replace("WAIT = 25000", "WAIT = 4000"), encoding="utf-8")
    manifest = json.loads((HERE / "manifest.json").read_text(encoding="utf-8"))
    if for_tests:
        for block in manifest["content_scripts"] + manifest["web_accessible_resources"]:
            block["matches"].append("http://127.0.0.1/*")
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return out


if __name__ == "__main__":
    print("Built", build(for_tests="--for-tests" in sys.argv))
