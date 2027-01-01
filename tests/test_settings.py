"""The standard as settings: what the pages use comes from extension/standard.json, and a project can differ from it."""
from __future__ import annotations

import json
from pathlib import Path

import samples_standard as standard
from project_pages import pages  # noqa: F401
from test_standard import APP

FILE = json.loads((Path(__file__).parents[1] / "extension" / "standard.json").read_text(encoding="utf-8"))


async def test_the_pages_read_the_standard_from_its_file(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    found = await js.evaluate("() => ({ links: Gaps.RULES.map(r => r.id), review: Kit.review.find(app).map(r => r.id), prefixes: Object.values(Chain.KINDS).map(k => k.prefix), words: Chain.CHECKS.B1.name(2) })")
    for which in ("links", "review"):
        assert set(found[which]) == {k for k, c in FILE["checks"].items() if c["list"] == which}, "a check is in the file and in the code, or in neither"
    assert found["prefixes"] == [k["prefix"] for k in FILE["kinds"].values()] and found["words"] == FILE["checks"]["B1"]["say"][1]
    assert {k["prefix"].split(".")[0] for k in FILE["kinds"].values() if k["prefix"] and not k.get("bare")} - {"DOC"} <= set(FILE["prefixes"])
    named = {label for k in [*FILE["kinds"].values(), *FILE["pages"].values()] for label in [*k.get("newLabels", []), *([k["label"]] if "label" in k else [])]}
    assert named <= set(FILE["labels"])
