"""The standard as settings: what the pages use comes from extension/standard.json, and a project can differ from it."""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_report import LATER
from test_standard import APP, ready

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


NAME = "Silsila settings"


def document(store):
    return [e for e in store.E.values() if e["name"] == NAME]


def written(e) -> dict:
    text = html.unescape(re.sub("<[^>]+>", "\n", e["description"]))
    return json.loads(text[text.index("{"):text.rindex("}") + 1])


def holding(value, *more):
    """A project on the standard with a settings document in it."""
    def fill(store):
        i = standard.clean(store)
        for text in (value, *more):
            store.add("Artifact", "", NAME, text if isinstance(text, str) else json.dumps(text))
        return i
    return fill


async def coach(f):
    await f.locator("#view-as").select_option("instructor")
    await go(f, "settings")


async def test_a_prefix_is_changed_for_everybody_and_nothing_gets_a_new_number(pages):  # noqa: F811
    page, f, js, make = await ready(pages, standard.clean)
    await js.evaluate("() => { window.before = Object.values(app.ctx.g.lists).map(l => l.length).join(); window.found = Gaps.find(app).length; window.named = Naming.study(app.ctx.g).findings.length; window.wrong = Kit.review.find(app).flatMap(x => x.list).length; }")
    await coach(f)
    box = f.get_by_label("Stakeholder requirements", exact=True)
    for typed, said in (("SYS", "SYS is already the prefix of system requirements."), ("R2", "Use 1 to 8 capital letters."), ("FR", "FR already means something else in numbers.")):
        await box.fill(typed)
        await box.press("Tab")
        await expect(f.locator("[data-key=SR] p")).to_have_text(said)
    await box.fill("req")
    await box.press("Tab")
    await expect(f.locator("[data-key=SR] p")).to_have_text(re.compile(r"^The standard says SR\. \d+ items keep the old prefix\.$"))
    assert await js.evaluate("() => Object.values(app.ctx.g.lists).map(l => l.length).join() === before && Gaps.find(app).length === found && Kit.review.find(app).flatMap(x => x.list).length === wrong"), "the old numbers still say what they said"
    await f.locator("#save").click()
    await expect(f.locator("dialog .list li")).to_have_text([re.compile("SettingsPrefix of stakeholder requirements: SR to REQ")])
    await f.get_by_role("button", name="Save to Innoslate").click()
    await f.get_by_role("heading", name="Saved", exact=True).wait_for()
    await f.get_by_role("button", name="Done", exact=True).click()
    [doc] = document(page.store)
    assert written(doc) == {"prefixes": {"SR": "REQ"}} and not doc["number"] and not doc["labelIds"]
    await expect(f.locator("#set-who")).to_have_text(re.compile("^Changed last by .+ on "))
    last = max(int(e["number"].split(".")[2]) for e in page.store.E.values() if re.fullmatch(r"SR\.1\.\d+", e["number"]))
    await js.evaluate(APP)
    assert await make("requirements", "n1", words="The system shall wait.") == f"REQ.1.{last + 1}", "the count goes on in the same document"
    assert await js.evaluate("() => app.ctx.g.lists.requirements.some(e => e.number.startsWith('REQ.1.')) && !app.ctx.items.some(e => e.name === 'Silsila settings') ")
    assert await js.evaluate("() => Naming.study(app.ctx.g).findings.length === named")
    # a teammate who only reads
    await f.locator("#view-as").select_option("student")
    await go(f, "settings")
    assert await f.locator("#view input, #view .plain").count() == 0
    await expect(f.locator("[data-key=SR] .set-now")).to_have_text("REQ")


async def test_a_label_keeps_its_items_under_a_new_name(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await coach(f)
    box = f.get_by_label("Scenario", exact=True)
    await box.fill("Activity")
    await box.press("Tab")
    await expect(f.locator("[data-key=Scenario] p")).to_have_text("Innoslate already has a label with this name.")
    await box.fill("Use story")
    await box.press("Tab")
    await expect(f.locator("[data-key=Scenario] p")).to_have_text("The standard says Scenario.")
    await save(f)
    [label] = [x for x in page.store.schema["labels"] if x["id"] == 9001]
    assert label["name"] == "Use story" and written(document(page.store)[0]) == {"labels": {"Scenario": "Use story"}}
    assert await js.evaluate("() => app.ctx.g.lists.scenarios.length") == 2
    await f.get_by_role("button", name="Back to the standard: Scenario").click()
    await save(f)
    assert next(x for x in page.store.schema["labels"] if x["id"] == 9001)["name"] == "Scenario" and written(document(page.store)[0]) == {}


async def test_only_an_owner_renames_a_label(pages):  # noqa: F811
    def fill(store):
        store.may_change_schema = False
        return standard.clean(store)
    page, f, js = await pages(fill, "guide")
    await coach(f)
    await expect(f.get_by_text("Only an owner of the project can rename a label in Innoslate.")).to_be_visible()
    assert await f.locator("[data-key=Scenario] input").count() == 0 and await f.locator("[data-key=SR] input").count() == 1


async def test_what_cannot_be_used_is_told_and_the_rest_holds(pages):  # noqa: F811
    page, f, js = await pages(holding({"prefixes": {"SR": "REQ", "VR": "SYS", "XX": "Y"}, "labels": {"Scenario": 7}, "colour": {"a": 1}, "checks": {"B7": {"when": 9}}}, "second one"), "guide")
    await js.evaluate(APP)
    await go(f, "settings")
    said = await f.locator("#set-faults li").all_inner_texts()
    assert len(said) == 6 and "prefixes, VR: SYS is already the prefix of system requirements." in said and "2 settings documents" in said[-1]
    assert await js.evaluate("() => [Chain.own('SR.1'), Chain.own('VR.1')]") == ["REQ.1", "VR.1"]


async def test_a_document_somebody_wrote_in_is_no_blank_page(pages):  # noqa: F811
    page, f, js = await pages(holding("we do not need this"), "settings")
    await expect(f.locator("#set-faults li")).to_have_text(["The settings document can't be read, so the standard holds. Saving here writes it again."])
    await coach(f)
    await f.get_by_label("Risks", exact=True).fill("RISK")
    await f.get_by_label("Risks", exact=True).press("Tab")
    await save(f)
    assert written(document(page.store)[0]) == {"prefixes": {"RSK": "RISK"}} and await f.locator("#set-faults").count() == 0


async def test_two_coaches_change_different_values(pages):  # noqa: F811
    page, f, js = await pages(holding({"prefixes": {"SR": "REQ"}}), "guide")
    await js.evaluate(APP)
    await coach(f)
    await f.get_by_label("Risks", exact=True).fill("RISK")
    await f.get_by_label("Risks", exact=True).press("Tab")
    [doc] = document(page.store)
    page.store.rewrite(doc["id"], LATER, description=f"<p>{html.escape(json.dumps({'prefixes': {'SR': 'REQ', 'DEC': 'CHOICE'}}))}</p>")
    await f.locator("#save").click()
    await f.get_by_role("button", name="Save to Innoslate").click()
    await f.get_by_role("heading", name="Saved", exact=True).wait_for()
    assert written(document(page.store)[0]) == {"prefixes": {"SR": "REQ", "DEC": "CHOICE", "RSK": "RISK"}}
