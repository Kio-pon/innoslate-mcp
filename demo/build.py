"""Builds the demo into build/demo: the extension's own pages, with a stand-in for Innoslate and Jira in front and the guides around them.
    python demo/build.py        then: python -m http.server -d build/demo 8000
Plain files with relative addresses, so they work from any folder of any web server.
"""
from __future__ import annotations

import importlib.util
import json
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import project  # noqa: E402

spec = importlib.util.spec_from_file_location("extension_build", HERE.parent / "extension" / "build.py")   # this file is called build too
extension = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extension)

# The browser itself refuses every request to another address.
ONLY_HERE = ("<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self' data: blob: 'unsafe-inline'; form-action 'none'\">")


def build(out: Path = HERE.parent / "build" / "demo") -> Path:
    with tempfile.TemporaryDirectory() as tmp:
        made = extension.build(Path(tmp) / "extension")
        shutil.rmtree(out, ignore_errors=True)
        shutil.copytree(made, out, ignore=shutil.ignore_patterns("manifest.json", "background.js", "launcher.js"))
    (out / "practice.js").write_text(f"const PRACTICE = {json.dumps(project.project(), separators=(',', ':'))};\n" + "\n".join((HERE / f).read_text(encoding="utf-8") for f in ("screens.js", "standin.js")), encoding="utf-8")
    for page, first in (("overview.html", '<script src="overview.js">'), ("page.html", '<script src="app.js">')):
        html = (out / page).read_text(encoding="utf-8")
        assert html.count(first) == 1 and html.count('<meta charset="utf-8">') == 1, page
        (out / page).write_text(html.replace(first, '<script src="practice.js"></script>\n' + first).replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + ONLY_HERE + '\n<link rel="stylesheet" href="screens.css">'), encoding="utf-8")
    guides = sorted((HERE / "guides").glob("*.js"))
    index = (HERE / "index.html").read_text(encoding="utf-8").replace("<!-- only here -->", ONLY_HERE).replace("<!-- guides -->", "\n".join(f'<script src="guides/{g.name}"></script>' for g in guides))
    (out / "index.html").write_text(index, encoding="utf-8")
    shutil.copytree(HERE / "guides", out / "guides")
    for f in ("player.js", "player.css", "screens.css"):
        shutil.copyfile(HERE / f, out / f)
    return out


if __name__ == "__main__":
    print("Built", build())
