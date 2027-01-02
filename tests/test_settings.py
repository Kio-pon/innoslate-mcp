"""The standard as settings: what the pages use comes from extension/standard.json, and a project can differ from it."""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

import samples_standard as standard
from fake_innoslate import OTHER, PID, USER, Store
from page_list import go
import pytest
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


@pytest.fixture(autouse=True)
def an_owner_who_may_look_as_both(monkeypatch):
    """The one account that can switch between the two views. It owns the project, and there is a project it can only read."""
    first = Store.__init__

    def init(self, *a, **k):
        first(self, *a, **k)
        self.email, self.members[PID] = "listed@uni.example", {**self.members[PID], USER: 1}
        self.projects = [{"id": 44, "name": "Read Only Project"}]
        self.members[44] = {USER: 4}
    monkeypatch.setattr(Store, "__init__", init)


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
    await expect(f.locator("[data-key=SR] p")).to_have_text(re.compile(r"^\d+ items keep the old prefix\.$"))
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
    assert await f.locator("#view input, #view :is(.plain, .does)").count() == 0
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
    await expect(f.locator("[data-key=Scenario] p")).to_have_text("")
    await save(f)
    [label] = [x for x in page.store.schema["labels"] if x["id"] == 9001]
    assert label["name"] == "Use story" and written(document(page.store)[0]) == {"labels": {"Scenario": "Use story"}}
    assert await js.evaluate("() => app.ctx.g.lists.scenarios.length") == 2
    await f.get_by_role("button", name="Back to the standard: Scenario").click()
    await save(f)
    assert next(x for x in page.store.schema["labels"] if x["id"] == 9001)["name"] == "Scenario" and written(document(page.store)[0]) == {}


async def test_only_an_owner_changes_prefixes_and_labels(pages):  # noqa: F811
    def fill(store):
        store.may_change_schema = False
        return standard.clean(store)
    page, f, js = await pages(fill, "guide")
    await coach(f)
    await expect(f.get_by_text("How numbers start. Only an owner of the project can change them.")).to_be_visible()
    assert await f.locator("[data-key=Scenario] input").count() == 0 and await f.locator("[data-key=SR] input").count() == 0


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


FOUND = "() => JSON.stringify([Gaps.find(app).map(x => [x.rule.id, x.e.number, x.due]), Kit.review.find(app).map(f => [f.id, f.level, f.list.map(x => x[0].number)])])"


async def part(f, name):
    await f.get_by_role("group", name="Parts of the settings").get_by_role("button", name=name, exact=True).click()


async def test_a_check_gets_another_gate_or_severity_or_goes_off(pages):  # noqa: F811
    page, f, js = await pages(standard.faulty, "guide")
    await js.evaluate(APP)
    before = json.loads(await js.evaluate(FOUND))
    assert {"A15", "B7"} <= {r for r, *_ in before[0]} and next(x for x in before[1] if x[0] == "setup")[1:] and next(x for x in before[1] if x[0] == "harm")[2]
    await coach(f)
    await part(f, "Checks")
    assert await f.locator("[data-check]").count() == len(FILE["checks"])
    await f.locator("#set-c-A15").select_option("3")
    await expect(f.locator("[data-check=A15] p")).to_have_text("The standard says always.")
    await f.locator("#set-c-B7").select_option("off")
    await f.locator("#set-c-harm").select_option("1")
    await f.locator("#set-c-assumed").select_option("off")
    now = json.loads(await js.evaluate(FOUND))
    assert {d for r, _, d in now[0] if r == "A15"} == {3} and "B7" not in {r for r, *_ in now[0]}
    assert next(x for x in now[1] if x[0] == "harm")[1] == 1 and "assumed" not in [x[0] for x in now[1]]
    await save(f)
    assert written(document(page.store)[0]) == {"checks": {"A15": {"when": 3}, "B7": {"off": True}, "harm": {"level": 1}, "assumed": {"off": True}}}
    for name in ("A15", "B7", "harm", "assumed"):
        await f.locator(f"[data-check={name}] .does").click()
    assert json.loads(await js.evaluate(FOUND)) == before


async def test_a_line_that_is_not_asked_is_not_missed(pages):  # noqa: F811
    page, f, js, make = await ready(pages, standard.faulty)
    has = "id => Kit.review.find(app).find(x => x.id === id).list.length"
    assert await js.evaluate(has, "harm") and await js.evaluate(has, "opening")
    await coach(f)
    await part(f, "Forms")
    await f.locator("[data-form=risks]").get_by_label("What happens if it goes wrong").uncheck()
    for box in await f.locator("[data-form=scenarios] input, [data-form=checks] input, [data-form=parts] input, [data-form=documents] input").all():
        await box.uncheck()
    await f.locator("[data-form=requirements]").get_by_label("Why? (or where this number comes from)").uncheck()
    assert not await js.evaluate(has, "harm") and not await js.evaluate(has, "opening")
    assert 'Form of risks: no longer asks "What happens if it goes wrong"' in await js.evaluate("() => Settings.waiting(app)")
    assert await js.evaluate("() => [Chain.KINDS.requirements.fields, Chain.KINDS.system.fields, Chain.PAGES.subsystem.fields]") == [[], [], []]
    await js.evaluate("() => app.create('risks')")
    assert await f.locator("dialog[open]").get_by_label("Probability (%)").is_visible() and not await f.locator("dialog[open]").get_by_label("What happens if it goes wrong").is_visible()


async def test_an_own_check_is_made_and_finds_at_once(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Own checks")
    await f.locator("#own-add").click()
    await f.get_by_label("About").select_option("scenarios")
    await f.get_by_label("Kind", exact=True).select_option("risks")
    await expect(f.locator(".set-found p").first).to_have_text(re.compile(r"^Finds \d+ items? in this project\.$"))
    await f.get_by_role("button", name="Add check").click()
    await expect(f.locator("#own-say")).to_have_text("Write what the page says about it, in 120 characters or less.")
    await f.get_by_label("What the page says").fill("nobody asked what can go wrong")
    await f.get_by_label("How serious").select_option("1")
    await f.get_by_role("button", name="Add check").click()
    await expect(f.locator("[data-own] h3")).to_have_text("nobody asked what can go wrong")
    await save(f)
    assert list(written(document(page.store)[0])["own"].values()) == [{"of": "scenarios", "no": "risks", "say": "nobody asked what can go wrong", "level": 1}]
    await go(f, "check")
    await expect(f.get_by_role("heading", name="2 scenarios: nobody asked what can go wrong")).to_be_visible()
    await go(f, "settings")
    await part(f, "Own checks")
    await f.get_by_role("button", name="Edit check: nobody asked what can go wrong").click()
    await f.get_by_label("Wrong when").select_option("words")
    await f.get_by_label("Words, with commas").fill("day, truck at night")
    await expect(f.locator(".set-found p").first).to_have_text("Finds 2 items in this project.")
    await f.get_by_role("button", name="Change check").click()
    await f.get_by_role("button", name="Remove check: nobody asked what can go wrong").click()
    await f.locator("dialog[open]").get_by_role("button", name="Remove check").click()
    assert await js.evaluate("() => Settings.now().set") == {}


async def test_an_own_check_counts_and_waits_for_its_gate(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Own checks")
    await f.locator("#own-add").click()
    await f.get_by_label("About").select_option("needs")
    await f.get_by_label("Wrong when").select_option("fewer")
    said = f.locator(".set-found p")
    n = await js.evaluate("() => app.ctx.g.lists.needs.length")
    await expect(said).to_have_text(f"Finds nothing: {n} user needs now.")
    await f.get_by_label("Number", exact=True).fill("")
    await f.get_by_label("What the page says").fill("ask the people who will use it")
    await f.get_by_role("button", name="Add check").click()
    await expect(f.locator("#own-say")).to_have_text("Write a whole number from 1 to 9999.")
    await f.get_by_label("Number", exact=True).fill("50")
    await expect(said).to_have_text(f"Found: {n} user needs now.")
    await f.get_by_label("Counted in").select_option("SR.1")
    await expect(said).to_have_text("Found: 0 user needs now.")
    await f.get_by_label("Counted in").select_option("UN.1")
    await f.get_by_label("Due").select_option("3")
    await f.get_by_label("How serious").select_option("1")
    await f.get_by_role("button", name="Add check").click()
    await expect(f.locator("[data-own] p").first).to_have_text("Fewer than 50 user needs in UN.1. By gate 3. Must fix.")
    await save(f)
    assert list(written(document(page.store)[0])["own"].values()) == [{"of": "needs", "fewer": 50, "say": "ask the people who will use it", "level": 1, "in": "UN.1", "when": 3}]
    await js.evaluate("() => { window.stage = 1; Progress.now = () => stage; }")
    title = f.get_by_role("heading", name="Fewer than 50 user needs in UN.1: ask the people who will use it")
    await go(f, "check")
    await expect(f.get_by_text("1 own check is due at a later gate.")).to_be_visible()
    assert await title.count() == 0
    for stage, tier in ((2, "By gate 3"), (3, "Must fix")):
        await js.evaluate("n => { stage = n; app.refresh(); }", stage)
        await expect(f.locator(".ck-tier").filter(has=title).locator("h2")).to_have_text(tier)
    await f.get_by_role("button", name="Open user needs: UN.1").click()
    assert await js.evaluate("() => [document.getElementById('view').dataset.view, app.state.needs.doc]") == ["needs", str(page.ids["un"])]


async def test_an_own_check_counts_in_the_whole_project(pages):  # noqa: F811
    own = {"of": "risks", "more": 0, "say": "settle them", "level": 2}
    page, f, js = await pages(holding({"own": {"a": own, "b": {**own, "of": "requirements", "label": "Functional Requirement"}, "c": {**own, "more": 99}, "d": {"of": "needs", "fewer": 1, "in": "UN.9", "say": "x", "level": 3}}}), "check")
    await js.evaluate(APP)
    await go(f, "check")
    for name, n, button, view in (("More than 0 risks: settle them", "lists.risks.length", "Open risks", "risks"), ("More than 0 Functional Requirement stakeholder requirements: settle them", "lists.requirements.filter(e => app.ctx.g.labels(e).includes('Functional Requirement')).length", "Open stakeholder requirements", "requirements")):
        box = f.locator("section.ck").filter(has=f.get_by_role("heading", name=name))
        await expect(box.locator(".ck-item p")).to_have_text(re.compile(f"^{await js.evaluate('() => app.ctx.g.' + n)} .+ now\\.$"))
        await box.get_by_role("button", name=button).click()
        assert await js.evaluate("() => document.getElementById('view').dataset.view") == view
        await go(f, "check")
    await expect(f.locator("#ck-own-d p").last).to_have_text('0 user needs now. There is no document "UN.9" in this project.')
    assert await f.locator("#ck-own-c").count() == 0


async def test_an_own_check_nobody_can_use_is_left_out(pages):  # noqa: F811
    ok = {"of": "parts", "empty": "Text", "say": "no words", "level": 2}
    page, f, js = await pages(holding({"own": {"a": ok, "b": {**ok, "say": "b", "of": "cars"}, "c": {**ok, "say": "c", "no": "risks"}, "d": {**ok, "say": "d", "level": 9}, "e": {**ok, "say": "e", "run": "alert(1)"}, "f": {**ok, "say": "f", "when": 1}, "g": {**ok, "say": "g", "in": "UN.1"}, "h": {"of": "parts", "more": 1.5, "say": "h", "level": 2}, "i": 3}}), "settings")
    assert await f.locator("#set-faults li").all_inner_texts() == [
        'Own check "b": "of" is "cars". Pick what it is about.', 'Own check "c": Keep only one of "no" and "empty".', 'Own check "d": "level" is 9. Pick how serious it is.', 'Own check "e": "run" is no part of a check.',
        'Own check "f": "when" is 1. Pick when it is due.', 'Own check "g": "in" is no part of a check that does not count.', 'Own check "h": "more" is 1.5. Write a whole number from 0 to 9999.', "own, i: This is no check."]


async def test_the_settings_go_into_a_file_and_come_back(pages, tmp_path):  # noqa: F811
    page, f, js = await pages(holding({"prefixes": {"SR": "REQ"}, "own": {"a": {"of": "parts", "empty": "Text", "say": "no words", "level": 2}}}), "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Other projects")
    async with page.expect_download() as got:
        await f.get_by_role("button", name="Save as file").click()
    d = await got.value
    assert d.suggested_filename == "Silsila settings of Dashboard Mini Project.json"
    kept = json.loads(Path(await d.path()).read_text(encoding="utf-8"))
    guide = kept.pop("guide")
    assert kept == written(document(page.store)[0]), "beside the guide, the file holds the settings"
    file = tmp_path / "mine.json"
    for text, said in (("no settings", "mine.json can't be read as settings. It needs the whole JSON of a file that was saved here."), (json.dumps({"guide": guide, **kept}), "These are the settings this project has.")):
        file.write_text(text, encoding="utf-8")
        await f.locator("#set-file").set_input_files(file)
        await expect(f.locator("#set-file-say p")).to_have_text(said)
    file.write_text(json.dumps({"prefixes": {"SR": "STAKE", "VR": "1"}}), encoding="utf-8")
    await f.locator("#set-file").set_input_files(file)
    await expect(f.locator("#set-look-h")).to_be_focused()
    await expect(f.locator("#set-look-faults li")).to_have_text("prefixes, VR: Use 1 to 8 capital letters.")
    await expect(f.locator("#view [data-at] .set-pick")).to_have_text(["Prefix of stakeholder requirements: REQ to STAKE", "no words"])
    assert await js.evaluate("() => Settings.waiting(app).length") == 0, "nothing counts before the button"
    await f.get_by_label("no words").check()
    await f.get_by_role("button", name="Put 2 in draft").click()
    await expect(f.locator("#set-file-say")).to_have_text("2 settings in your draft.")
    await save(f)
    assert written(document(page.store)[0]) == {"prefixes": {"SR": "STAKE"}}


async def test_a_loaded_file_is_looked_at_before_it_counts(pages, tmp_path):  # noqa: F811
    ok = {"of": "parts", "empty": "Text", "say": "no words", "level": 2}
    mine = {"own": {"a": ok, "b": {**ok, "say": "stays"}}, "prefixes": {"SR": "REQ", "DEC": "CHOICE"}}
    page, f, js = await pages(holding(mine), "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Other projects")
    file = tmp_path / "new.json"

    async def load(set):
        file.write_text(json.dumps(set), encoding="utf-8")
        await f.locator("#set-file").set_input_files(file)
    await load({"own": {"a": {**ok, "level": 1}, "n": {"of": "needs", "fewer": 1, "say": "write one", "level": 1}, "left": {**ok, "say": "not this"}, "bad": {**ok, "say": "bad one", "level": 9}}, "checks": {"source": {"level": 3}, "wording": {"level": FILE["checks"]["wording"]["level"]}}, "prefixes": {"SR": "CHOICE", "DEC": "PICK"}})
    row = lambda at: f.locator(f"[data-at='{at}']")  # noqa: E731
    assert await f.locator("section:has(#set-look-h) h3").all_text_contents() == ["Can't be used", "New", "Changed", "Not in the file"]
    await expect(f.locator("#set-look-faults")).to_contain_text('Own check "bad one": "level" is 9. Pick how serious it is.')
    await expect(row("own n")).to_contain_text("Fewer than 1 user need. Must fix.")
    await expect(row("own n")).to_contain_text("Finds nothing: ")
    await expect(row("own a")).to_contain_text("Parts: says nothing under text. Must fix.")
    await expect(row("own a")).to_contain_text("Now in this project: no words. Parts: says nothing under text. Should fix.")
    await expect(row("checks source")).to_contain_text("must fix to worth a look")
    await expect(row("checks source")).to_contain_text(re.compile("Finds (nothing|[0-9]+ items?) in this project"))
    await expect(row("checks wording")).to_have_count(0)   # as the standard has it
    assert not await row("own b").locator("input").is_checked()
    # one that is changed in the form, and one that is left out
    await f.get_by_role("button", name="Edit check: write one").click()
    await expect(f.locator("#set-use")).to_be_disabled()
    await f.get_by_label("Number", exact=True).fill("7")
    await f.get_by_role("button", name="Change check").click()
    await expect(row("own n")).to_contain_text("Fewer than 7 user needs. Must fix.")
    await f.get_by_role("checkbox", name="not this").uncheck()
    # a prefix that is free only when the other one goes too
    await row("prefixes DEC").locator("input").uncheck()
    await f.locator("#set-use").click()
    await expect(f.locator("#set-look-say")).to_contain_text("CHOICE is already the prefix of")
    await row("prefixes SR").locator("input").uncheck()
    await f.get_by_role("button", name="Put 3 in draft").click()
    await save(f)
    assert written(document(page.store)[0]) == {"own": {"a": {**ok, "level": 1}, "b": {**ok, "say": "stays"}, "n": {"of": "needs", "fewer": 7, "say": "write one", "level": 1}}, "checks": {"source": {"level": 3}}, "prefixes": {"SR": "REQ", "DEC": "CHOICE"}}
    # Cancel leaves everything
    await load({})
    await f.get_by_role("button", name="Cancel", exact=True).click()
    await expect(f.locator("#set-load")).to_be_focused()
    assert await js.evaluate("() => Settings.waiting(app).length") == 0


async def test_every_check_a_file_changes_says_what_it_finds(pages, tmp_path):  # noqa: F811
    def fill(store):
        i = standard.faulty(store)
        store.add("Artifact", "", NAME, json.dumps({"checks": {k: {"off": True} for k in FILE["checks"]}}))
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Other projects")
    file = tmp_path / "all.json"
    file.write_text("{}", encoding="utf-8")
    await f.locator("#set-file").set_input_files(file)
    rows = f.locator("[data-at]")
    await expect(rows).to_have_count(len(FILE["checks"]))
    silent = [t for t in await rows.all_text_contents() if "in this project." not in t]
    assert len(silent) <= 1, silent   # "linked to nothing" hangs on what the other searches found


async def test_the_guide_in_the_file_only_says_what_can_be_used(pages):  # noqa: F811
    page, f, js = await pages(holding({"labels": {"Functional Requirement": "What it does"}}), "settings")
    await js.evaluate(APP)
    guide = json.loads(await js.evaluate("() => Settings.file(app)"))["guide"]
    assert guide["kinds"]["requirements"]["label"]["Functional Requirement"] == "What it does" and guide["documents"]["UN.1"] == "User Needs Document"
    checks = [*guide["examples"].values()]
    assert len(checks) == 2
    for of, kind in guide["kinds"].items():
        checks += [{"of": of, "empty": e, "say": "x", "level": 1} for e in kind["empty"]] + [{"of": of, "label": n, "more": 2, "in": "UN.1", "say": "x", "level": 1} for n in kind.get("label", {})]
    checks += [{"of": "parts", s: to, "say": "x", "level": 2, "when": 5} for to in guide["links"] for s in ("no", "many")] + [{"of": "parts", "words": ["maybe"], "say": "x", "level": 2}]
    assert set().union(*checks) == set(guide["fields"]), "every field is told, and no other"
    assert await js.evaluate("l => l.map(c => Shapes.wrong(c)).filter(Boolean)", checks) == []
    assert set(guide["others"]["names"]) == set(FILE["checks"])


async def test_an_answer_of_an_ai_is_read_with_the_words_around_it(pages):  # noqa: F811
    page, f, js = await pages(holding({}), "settings")
    ok = {"of": "needs", "fewer": 1, "say": "write one {or two}", "level": 1}
    good = json.dumps({"guide": {"examples": {"x": 1}}, "own": {"a": ok}}, indent=2)
    read = lambda text: js.evaluate("t => { const { set, faults, unread } = Settings.read(t); return [set, faults, !!unread]; }", text)  # noqa: E731
    for text in (good, f"Here is the {{new}} file, with {{\"fewer\": 1}}:\n```json\n{good}\n```\nIt uses {{}} braces.", f"```\n{good}\n```"):
        assert await read(text) == [{"own": {"a": ok}}, [], False]
    assert (await read(good[:-20]))[2] and (await read(good.replace('"level": 1', '"level": 1,')))[2], "broken settings are not read in part"
    wrong = {"own": {"a": {**ok, "levle": 1}, "b": {"of": "need", "fewer": 1, "say": "b", "level": 1}, "c": {"of": "parts", "say": "c", "level": 1}, "d": {"of": "parts", "no": "files", "say": "d"}, "e-1": ok}, "check": {}, "forms": []}
    assert (await read(json.dumps(wrong)))[1] == [
        'Own check "write one {or two}": "levle" is no part of a check.', 'Own check "b": "of" is "need". Pick what it is about. Did you mean "needs"?', 'Own check "c": It needs one of "no", "empty", "words", "many", "fewer" and "more".',
        'Own check "d": "level" is missing. Pick how serious it is.', 'Own check "write one {or two}": Its short name can only have letters and digits, 16 at most.', '"check" is no part of the settings. Did you mean "checks"?', '"forms" has to be written as { "name": ... }.']
    misspelt = {k: v for k, v in ok.items() if k != "level"} | {"levle": 1}
    assert (await read(json.dumps({"own": {"a": misspelt}})))[1] == ['Own check "write one {or two}": "levle" is no part of a check. Did you mean "level"?']


async def test_a_file_changes_no_prefix_for_somebody_who_is_no_owner(pages, tmp_path):  # noqa: F811
    def fill(store):
        store.may_change_schema = False
        return holding({"prefixes": {"SR": "REQ"}})(store)
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Other projects")
    file = tmp_path / "theirs.json"
    file.write_text(json.dumps({"prefixes": {"SR": "STAKE"}, "own": {"a": {"of": "parts", "empty": "Text", "say": "no words", "level": 2}}}), encoding="utf-8")
    await f.locator("#set-file").set_input_files(file)
    await expect(f.locator("#view")).to_contain_text("Prefixes and labels stay as they are. Only an owner of the project can change them.")
    await expect(f.locator("[data-at]")).to_have_count(1)
    await f.get_by_role("button", name="Put 1 in draft").click()
    await expect(f.locator("#set-file-say")).to_have_text("1 setting in your draft.")
    assert await js.evaluate("() => Chain.own('SR')") == "REQ"


async def test_other_projects_get_the_settings_after_a_look_at_what_changes(pages):  # noqa: F811
    mine, theirs = {"prefixes": {"SR": "REQ"}, "labels": {"Scenario": "Use story"}}, {"prefixes": {"DEC": "CHOICE"}}

    def fill(store):
        i = holding(mine)(store)
        store.E[store.add("Artifact", "", NAME, json.dumps(theirs))]["projectId"] = OTHER
        store.members[OTHER][USER] = 1
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    await coach(f)
    assert await js.evaluate("() => [Chain.own('SR'), Chain.own('DEC')]") == ["REQ", "DEC"], "settings of another project say nothing here"
    await part(f, "Other projects")
    await f.get_by_role("button", name="Show my other projects").click()
    await expect(f.locator("[data-project]")).to_have_text(["Second Mini Project"])
    await f.get_by_label("Second Mini Project").check()
    await expect(f.locator("[data-project] li")).to_have_text(["Prefix of decisions: CHOICE to DEC", "Prefix of stakeholder requirements: SR to REQ", 'Label "Scenario" to "Use story"'])
    other = next(e for e in document(page.store) if e["projectId"] == OTHER)
    assert written(other) == theirs, "nothing is written before the button"
    await f.get_by_role("button", name="Change 1 project").click()
    await expect(f.locator("[data-project] p")).to_contain_text("Changed")
    other = next(e for e in document(page.store) if e["projectId"] == OTHER)
    assert written(other) == mine and len(document(page.store)) == 2
    await f.get_by_label("Second Mini Project").check()
    await expect(f.locator("[data-project] p")).to_have_text("It has the same settings.")
    assert await f.locator("#set-go").is_disabled()


async def test_a_project_of_somebody_else_keeps_its_prefixes_and_labels(pages):  # noqa: F811
    own = {"a": {"of": "parts", "empty": "Text", "say": "no words", "level": 2}}

    def fill(store):
        i = holding({"prefixes": {"SR": "REQ"}, "own": own})(store)
        store.E[store.add("Artifact", "", NAME, json.dumps({"prefixes": {"DEC": "CHOICE"}}))]["projectId"] = OTHER
        store.members[OTHER][USER] = 2
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Other projects")
    await f.get_by_role("button", name="Show my other projects").click()
    await f.get_by_label("Second Mini Project").check()
    await expect(f.locator("[data-project] li")).to_have_count(1)
    await f.get_by_role("button", name="Change 1 project").click()
    await expect(f.locator("[data-project] p")).to_have_text("Changed, except prefixes and labels. Only an owner of that project can change those.")
    other = next(e for e in document(page.store) if e["projectId"] == OTHER)
    assert written(other) == {"prefixes": {"DEC": "CHOICE"}, "own": own}


async def test_a_project_without_settings_gets_the_document(pages):  # noqa: F811
    def fill(store):
        store.members[OTHER][USER] = 1
        return holding({"prefixes": {"SR": "REQ"}})(store)
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    await coach(f)
    await part(f, "Other projects")
    await f.get_by_role("button", name="Show my other projects").click()
    await f.get_by_label("Second Mini Project").check()
    await f.get_by_role("button", name="Change 1 project").click()
    await expect(f.locator("[data-project] p")).to_have_text("Changed.")
    [new] = [e for e in document(page.store) if e["projectId"] == OTHER]
    assert written(new) == {"prefixes": {"SR": "REQ"}} and new["classId"] == page.store.class_id["Artifact"]
    await part(f, "Prefixes and labels")
    await f.get_by_label("Risks", exact=True).fill("RISK")
    await f.get_by_label("Risks", exact=True).press("Tab")
    await part(f, "Other projects")
    await expect(f.locator("#set-o-43")).to_be_disabled()
    await expect(f.get_by_text("Save the settings in your draft first.")).to_be_visible()


async def test_an_owner_gives_the_labels_the_names_that_are_still_missing(pages):  # noqa: F811
    page, f, js = await pages(holding({"labels": {"Scenario": "Use story"}}), "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => app.ctx.g.lists.scenarios.length") == 2, "the old name still finds it"
    await coach(f)
    await expect(f.locator("[data-key=Scenario] p")).to_have_text('Still "Scenario" in Innoslate.')
    await f.get_by_role("button", name="Rename 1 label in Innoslate").click()
    await expect(f.locator("[data-key=Scenario] p")).to_have_text("")
    assert next(x for x in page.store.schema["labels"] if x["id"] == 9001)["name"] == "Use story"
    assert await f.locator("#set-late").count() == 0 and await js.evaluate("() => app.ctx.g.lists.scenarios.length") == 2


@pytest.mark.parametrize("sample", [standard.clean, standard.faulty])
async def test_a_project_with_all_its_own_prefixes_reads_like_one_on_the_standard(pages, sample):  # noqa: F811
    """Every prefix is another one, in the settings and in every number. The pages find the same items and the same problems."""
    def own(number):
        head = re.match(r"[A-Z]*", number).group()
        return f"Z{number}" if head in FILE["prefixes"] else number

    see = """() => { const s = n => Chain.std(n ?? ''), { g } = app.ctx; return { lists: Object.fromEntries(Object.entries(g.lists).map(([k, l]) => [k, l.map(e => s(e.number) || e.name).sort()])),
      gaps: Gaps.find(app).map(x => `${x.rule.id} ${s(x.e.number) || x.e.name} ${x.due}`).sort(), review: Kit.review.find(app).map(f => [f.id, f.list.map(x => s(x[0].number) || x[0].name).sort()]),
      next: ['needs', 'requirements', 'system', 'checks', 'tests', 'scenarios', 'functions', 'parts', 'risks', 'issues', 'decisions', 'files'].map(k => s(g.nextNumber(k))) }; }"""
    page, f, js = await pages(sample, "guide")
    await js.evaluate(APP)
    got = [await js.evaluate(see)]
    for e in page.store.E.values():
        e["number"] = own(e["number"])
    page.store.add("Artifact", "", NAME, json.dumps({"prefixes": {p: f"Z{p}" for p in FILE["prefixes"]}}))
    await js.evaluate("() => app.load(true)")
    got.append(await js.evaluate(see))
    assert (await js.evaluate("() => app.ctx.g.nextNumber('risks')")).startswith("ZRSK.")
    for k in got[0]:
        assert got[0][k] == got[1][k], k


async def test_no_other_page_shows_the_settings_document(pages):  # noqa: F811
    """Nor does a name that every object in JavaScript has make a page fail."""
    page, f, js = await pages(holding({"prefixes": {"SR": "REQ", "constructor": "A"}, "checks": {"toString": {"off": True}}, "constructor": {"a": 1}, "forms": {"valueOf": []}}), "guide")
    await js.evaluate(APP)
    [doc] = document(page.store)
    page.store.rewrite(doc["id"], LATER, description=doc["description"] + " ")
    await js.evaluate("() => app.load(true)")
    seen = await js.evaluate("""async () => { const out = []; for (const p of [...document.querySelectorAll('[data-page]')].flatMap(b => (Flow.TABS[b.dataset.page] ?? [[b.dataset.page]]).map(t => t[0]))) {
      app.go(p); await new Promise(r => setTimeout(r, 150)); const t = document.getElementById('view').innerText; if (t.includes('Silsila settings') || t.includes("Couldn't open this page")) out.push(p); } return out; }""")
    assert seen == []
    await go(f, "settings")
    assert await f.locator("#set-faults li").count() == 4
