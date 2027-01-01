"""Builds the browser extension into extension/dist.

The writing screen comes from the demo page, the wording rules from lint.py, and the shared base
styles from page.html so every page in the extension shares one palette and typography.
    python extension/build.py [--for-tests] [--firefox]     (--for-tests also allows the practice copy on 127.0.0.1)
--firefox builds into build/innoslate-overview-firefox instead.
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


def for_firefox(manifest: dict) -> dict:
    """Firefox has no service worker for extensions, takes its ID from here, and wants to know what leaves the browser: the Jira sign-in, and the project text a student puts in a ticket."""
    rest = {k: v for k, v in manifest.items() if k not in ("key", "minimum_chrome_version")}
    return rest | {
        "background": {"scripts": [manifest["background"]["service_worker"]]},
        "browser_specific_settings": {"gecko": {"id": "innoslate-overview@zoosh.tech", "strict_min_version": "140.0", "data_collection_permissions": {"required": ["authenticationInfo", "websiteContent"]}}},
    }


def build(out: Path = HERE / "dist", for_tests: bool = False, jira: dict | None = None, firefox: bool = False) -> Path:
    """jira replaces values of jira.config.json, so a test can point the extension at a stand-in for Atlassian. A test build without it has no Jira, and opens without signing in."""
    page = (SRC / "innoslate_mcp" / "demo" / "page.html").read_text(encoding="utf-8")
    css = re.search(r"<style[^>]*>(.*?)</style>", page, re.S)
    js = re.search(r"<script[^>]*>(.*?)</script>", page, re.S)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)

    # Shared styles extracted once from page.html and reused by both pages.
    (out / "shared.css").write_text(css.group(1), encoding="utf-8")
    rules_js = f"const RULES = {json.dumps(RULES)}, UNIT = {json.dumps(UNIT.pattern)};\n"
    standard_js = f"const STANDARD = {json.dumps(json.loads((HERE / 'standard.json').read_text(encoding='utf-8')), ensure_ascii=False)};\n"
    connector_js = (HERE / "connector.js").read_text(encoding="utf-8")
    if for_tests:   # the scrambled form of listed@uni.example, which nobody has
        connector_js = connector_js.replace("LISTED = [", "LISTED = ['2c3446e6dab99cb3b2f1db3c2ad631e10e9f2ab61f052852989a358dc5f69433', ")
    nav_js = (HERE / "nav.js").read_text(encoding="utf-8")

    # 1. Write requirements page
    html = page.replace(js.group(0), '<script src="app.js"></script>\n')
    html = html.replace(css.group(0), '<link rel="stylesheet" href="shared.css">')
    (out / "page.html").write_text(html, encoding="utf-8")
    ui_js = js.group(1).replace("__TOKEN__", "").replace("__PRACTICE__", "")
    (out / "app.js").write_text(rules_js + "\n" + connector_js + "\n" + ui_js + "\n" + nav_js, encoding="utf-8")

    settings = json.loads((HERE / "jira.config.json").read_text(encoding="utf-8"))
    if firefox:   # Atlassian takes one return address per app, so Firefox has an app and a small server of its own
        settings |= json.loads((HERE / "jira.config.firefox.json").read_text(encoding="utf-8"))
    settings |= jira or {}
    if for_tests and jira is None:
        settings["clientId"] = ""
    settings = {k: v.rstrip("/") for k, v in settings.items()}

    # 2. Project overview page (reuses shared.css + rules + connector + modular overview/* + nav)
    overview_html = (HERE / "overview.html").read_text(encoding="utf-8")
    overview_parts = [
        (HERE / "overview" / name).read_text(encoding="utf-8")
        for name in ("ui.js", "icons.js", "chain.js", "settings.js", "flow.js", "totals.js", "graph.js", "naming.js", "draft.js", "kit.js", "shapes.js", "jira.js", "office.js", *PAGES, "main.js")
    ]
    (out / "overview.html").write_text(overview_html, encoding="utf-8")
    for f in ("overview.css", "project.css", "decide.css", "diagrams.css", "review.css", "write.css", "office.css", "jira.css", "gaps.css", "milestones.css", "report.css", "map.css", "settings.css", "windows.css"):
        shutil.copyfile(HERE / f, out / f)
    if (HERE / "vendor").is_dir():   # open-source libraries, each with its licence, loaded only when a file is made or read
        shutil.copytree(HERE / "vendor", out / "vendor")
    (out / "overview.js").write_text("\n".join([rules_js, standard_js, connector_js, *overview_parts, nav_js]), encoding="utf-8")

    # The background half of Jira, with the public client id and the address of the small server in front of it.
    background = [(HERE / name).read_text(encoding="utf-8") for name in ("background.js", "jira.js")]
    (out / "background.js").write_text("\n".join([f"const JIRA = {json.dumps(settings)};", *background]), encoding="utf-8")

    for f in ("launcher.js", "icon.png", "icon-16.png", "icon-32.png", "icon-48.png"):
        shutil.copyfile(HERE / f, out / f)
    if for_tests:   # the tests do not wait half a minute for an answer that never comes
        for f in (out / "launcher.js", out / "background.js"):
            f.write_text(f.read_text(encoding="utf-8").replace("WAIT = 25000", "WAIT = 4000"), encoding="utf-8")
    manifest = json.loads((HERE / "manifest.json").read_text(encoding="utf-8"))
    # A host pattern has no port, so only the scheme and the host are kept.
    manifest["host_permissions"] = sorted({re.sub(r"^(https?://[^/:]+).*$", r"\1/*", settings[k]) for k in ("api", "server") if settings.get(k)})
    if for_tests:
        for block in manifest["content_scripts"] + manifest["web_accessible_resources"]:
            block["matches"].append("http://127.0.0.1/*")
    if firefox:
        manifest = for_firefox(manifest)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return out


if __name__ == "__main__":
    where = {"out": HERE.parent / "build" / "innoslate-overview-firefox", "firefox": True} if "--firefox" in sys.argv else {}
    print("Built", build(for_tests="--for-tests" in sys.argv, **where))
