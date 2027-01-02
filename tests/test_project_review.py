"""The pages "What to hand in" and "Check the project": right counts, fixes that reach Innoslate, and copies with the right rows."""
from __future__ import annotations

import csv
import io
import re

import samples
from playwright.async_api import expect
from page_list import go
from test_standard import APP
from project_pages import pages, save  # noqa: F401

FITS = "document.documentElement.scrollWidth <= innerWidth"
TITLES = "() => Object.fromEntries([...document.querySelectorAll('.ck')].map(s => [s.id.slice(3), s.querySelector('h3').textContent]))"
OPEN = "([view, params]) => dispatchEvent(new PopStateEvent('popstate', { state: { view, params } }))"


def messy(store) -> dict:
    """The sample project with one of each mistake."""
    i, a = samples.chain(store), store.add
    un, sr, sysdoc, vr = (("sourced by", i[k]) for k in ("un", "sr", "sys", "vr"))
    i["twin"] = a("Statement", "UN.1.4", "Night shift", "Night crews need louder alerts.", links=[un])
    i["blank"] = a("Requirement", "SR.1.4", "Alert log", "", links=[sr, ("traced from", i["n4"])])
    i["tbd"] = a("Requirement", "SYS.1.4", "Keep the log", "The system shall keep each alert for TBD days.", links=[sysdoc, ("traced from", i["r3"])])
    i["vague"] = a("Requirement", "SYS.1.5", "Fast screen", "The system should open the alert screen fast.", links=[sysdoc, ("traced from", i["r3"])])
    i["copy"] = a("Requirement", "SYS.1.6", "Weekly mail", "The system shall send each manager a downtime summary every Monday.", links=[sysdoc, ("traced from", i["r2"])])
    i["weak"] = a("Requirement", "VR.1.3", "Look at the screen", "Look at the screen.", links=[vr, ("verified by", i["r3"])])   # and the wrong way round
    i["bare"] = a("Test Case", "TC.3", "Screen looks right", "Open the screen.", attrs={"Status": "Passed"}, links=[("references", i["suite"]), ("verifies", i["weak"])])
    i["left"] = a("Action", "F.4", "New Action")
    i["part"] = a("Asset", "", "Phone")
    i["study"] = a("Artifact", "TS.3", "Stop sensor", "Camera or vibration sensor.", ["Trade Study"])
    i["calm"] = a("Risk", "R.2", "Sensor falls off", "The glue lets go.", links=[("caused by", i["p1"])])
    return i


async def rows_of(page, button) -> list[list[str]]:
    await button.click()
    async with page.expect_download() as got:
        await button.locator("xpath=..").get_by_role("button", name="CSV").click()
    text = open(await (await got.value).path(), encoding="utf-8-sig", newline="").read()
    return list(csv.reader(io.StringIO(text)))


async def test_every_mistake_is_found_once(pages):  # noqa: F811
    page, f, js = await pages(messy, "check")
    await expect(f.locator("#ck-wording")).to_be_visible()
    assert await js.evaluate(TITLES) == {
        "failed": "1 test failed", "risk": "1 high risk has nothing reducing it", "twice": "1 item has a number that is already taken", "empty": "1 requirement has no text",
        "source": "5 user needs have no source", "check": "4 requirements have no check",
        "need": "1 user need has no stakeholder requirement", "target": "1 stakeholder requirement has no system requirement", "doer": "3 system requirements have no function or part", "part": "1 function has no part",
        "how": "1 check does not say how to check or what counts as a pass", "expected": "1 test has no expected result", "bare": "1 test has a result but no record of what happened",
        "backwards": "1 link points the wrong way", "decision": "1 trade study has no decision", "unrated": "1 risk has no rating", "tbd": '1 item still says TBD or "to be decided"',
        "wording": "1 requirement has a wording problem", "leftover": "1 item was never given a real name",
        "number": "1 item has no number", "loose": "4 items are not linked to anything", "copy": "1 item repeats another one word for word"}
    # worst first, the reason under each title, and what is fine in one folded line
    assert await f.locator(".ck-tier > h2").all_text_contents() == ["Must fix", "Numbers and names", "Should fix", "Worth a look"]
    await expect(f.locator("#ck-how")).to_contain_text("No method. Does not say what counts as a pass.")
    await expect(f.locator("#ck-copy")).to_contain_text("Same text as SR.1.2")
    await expect(f.locator("#ck-tbd")).to_contain_text("each alert for TBD days")
    await expect(f.locator(".ck-clean summary")).to_have_text("45 other checks found nothing")
    # the same numbers as the pages of the stages
    for view, tab in (("needs", "No evidence (5)"), ("needs", "No stakeholder requirement (1)"), ("requirements", "No system requirement (1)"), ("system", "No function or part (3)"), ("functions", "No part (1)"), ("system", "Wording (1)")):
        await js.evaluate(OPEN, [view, {}])
        await expect(f.get_by_role("button", name=tab)).to_be_visible()
    await js.evaluate(OPEN, ["check", {}])
    rows = await rows_of(page, f.locator("#view > header").get_by_role("button", name="Download"))
    assert rows[0] == ["How serious", "Problem", "Number", "Name or text", "Type", "Document", "Note", "Suggestion"] and len(rows) == 35
    assert rows[1][:4] == ["Must fix", "test failed", "TC.2", "Summary against the log"]


async def test_fixes_reach_innoslate(pages):  # noqa: F811
    page, f, js = await pages(messy, "check")
    ids, E, rel = page.ids, page.store.E, page.store.rel
    links = lambda e: {(r["relationId"], r["targetId"]) for r in E[e]["rels"]}  # noqa: E731
    sheet = f.locator("dialog.sheet[open]")
    # a check that is missing, already linked to its requirement
    await f.get_by_role("button", name="Add check: SYS.1.4").click()
    await sheet.get_by_label("How will you check it, and what counts as a pass?").fill("Read the log after a week. Pass if every alert is there.")
    await sheet.get_by_role("button", name="Add check", exact=True).click()
    await expect(f.locator("#ck-check h3")).to_have_text("3 requirements have no check")
    # a number: the form opens on it, with the next free one filled in
    await f.get_by_role("button", name="Change number: UN.1.4").click()
    await expect(sheet.get_by_label("Number", exact=True)).to_be_focused()
    await expect(sheet.get_by_label("Number", exact=True)).to_have_value("UN.1.5")
    await sheet.get_by_role("button", name="Save to draft").click()
    await expect(f.locator("#ck-twice")).to_have_count(0)
    # a link the wrong way round, in one press
    await f.get_by_role("button", name="Turn it round").click()
    await expect(f.locator("#ck-backwards")).to_have_count(0)
    # what a test should show, and a source for a need when the project has no notes yet
    await f.get_by_role("button", name="Add expected result").click()
    await expect(sheet.get_by_label("Expected result")).to_be_focused()
    await page.keyboard.type("The machine name is on the screen.")
    await sheet.get_by_role("button", name="Save to draft").click()
    await f.get_by_role("button", name="Link a source: UN.1.1").click()
    await sheet.get_by_label("What did the source say?").fill("I only hear about a stop when I walk past.")
    await sheet.get_by_role("button", name="Add note").click()
    await expect(f.locator("#ck-source h3")).to_have_text("4 user needs have no source")
    await save(f)
    made = {e["name"]: e for e in E.values()}
    new = next(e for e in E.values() if "Read the log after a week" in (e["description"] or ""))
    assert (rel["verifies"], ids["tbd"]) in links(new["id"])
    assert sorted(E[k]["number"] for k in (ids["n4"], ids["twin"])) == ["UN.1.4", "UN.1.5"]
    assert (rel["verifies"], ids["r3"]) in links(ids["weak"]) and (rel["verified by"], ids["r3"]) not in links(ids["weak"])
    assert "The machine name is on the screen." in str(E[ids["bare"]]["attrs"])
    note = next(e for n, e in made.items() if n.startswith("I only hear"))
    assert (rel["traced from"], note["id"]) in links(ids["n1"])


async def test_leave_a_finding_and_open_a_long_one(pages):  # noqa: F811
    page, f, js = await pages(messy, "check")
    await expect(f.locator("#ck-source li")).to_have_count(3)
    await f.get_by_role("button", name="Show all 5: 5 user needs have no source").click()
    await expect(f.locator("#ck-source li")).to_have_count(5)
    await expect(f.locator("#ck-source-h")).to_be_focused()
    await f.get_by_role("button", name="Leave UN.1.2").click()
    sheet = f.locator("dialog[open]")
    await sheet.get_by_role("button", name="Leave it").click()
    await expect(sheet.get_by_role("alert")).to_have_text("Write why it can stay.")
    await sheet.get_by_role("button", name="Cancel").click()
    await expect(f.locator("#ck-source h3")).to_have_text("5 user needs have no source")
    await f.get_by_role("button", name="Leave UN.1.2").click()
    await sheet.get_by_label("Why it can stay").fill("The sponsor wrote it in the brief.")
    await sheet.get_by_role("button", name="Leave it").click()
    await expect(f.locator("#ck-source h3")).to_have_text("4 user needs have no source")
    await expect(f.locator("#ck-source-h")).to_be_focused()
    # still so after the page is opened again, and only for that finding
    await page.goto(page.url)
    _, f, js = await pages.again("check")
    await expect(f.locator("#ck-source h3")).to_have_text("4 user needs have no source")
    left = f.locator("#ck-left")
    await expect(left.locator("summary")).to_have_text("You left 1 Must fix as it is")
    await left.locator("summary").click()
    await expect(left.locator("li")).to_contain_text("Why: The sponsor wrote it in the brief.")
    await left.get_by_role("button", name="Show again: UN.1.2").click()
    await expect(left).to_have_count(0)
    await expect(f.locator("#ck-source h3")).to_have_text("5 user needs have no source")


async def test_a_must_fix_that_was_left_never_counts_as_nothing_found(pages):  # noqa: F811
    page, f, js = await pages(messy, "check")
    clean = await f.locator(".ck-clean summary").inner_text()
    # every finding is left, in the way it was kept before a reason was asked. One has a reason
    keys = "() => Kit.review.find(app).flatMap(x => x.list.map(([e]) => [x.level, `${x.id}:${e.id}`]))"
    await js.evaluate(APP)
    keys = await js.evaluate(keys)
    must = [k for level, k in keys if level == 1]
    assert must and len(must) < len(keys)
    await js.evaluate("([home, l]) => localStorage.setItem('project-left:' + home, JSON.stringify(l))", [await js.evaluate("() => app.ctx.home"), [k if i else [k, "Agreed with the sponsor."] for i, (_, k) in enumerate(sorted(keys, key=lambda x: x[1] != must[0]))]])
    await go(f, "check")
    await expect(f.locator("#ck-left summary")).to_have_text(f"You left {len(must)} Must fix as they are")
    await expect(f.get_by_role("heading", name="Nothing else to fix now")).to_be_visible()
    assert await f.get_by_role("heading", name="No problems found").count() == 0
    await f.locator("#ck-left summary").click()
    assert await f.locator("#ck-left li").count() == len(must)
    assert await f.locator("#ck-left li", has_text="No reason written.").count() == len(must) - 1
    await expect(f.locator("#ck-left li", has_text="Why: Agreed with the sponsor.")).to_have_count(1)
    rows = await rows_of(page, f.get_by_role("button", name=re.compile("^Download")))
    assert ["Must fix, left as it is"] in rows and sum("Agreed with the sponsor." in r for r in rows) == 1, "the copy says what was left, and why"
    # the others come back together, and the Must fix stay left
    await f.get_by_role("button", name="Show again", exact=True).last.click()
    await expect(f.locator("#ck-left summary")).to_have_text(f"You left {len(must)} Must fix as they are")
    await expect(f.locator(".ck-clean summary")).to_have_text(clean)


async def test_nothing_to_find(pages):  # noqa: F811
    page, f, js = await pages(samples.empty, "check")
    await expect(f.get_by_role("heading", name="Nothing to check yet")).to_be_visible()
    await go(f, "handin")
    await expect(f.locator(".hi .status").first).to_have_text("Not started")
    assert set(await f.locator(".hi .status").all_text_contents()) == {"Not started"}
    assert await f.get_by_role("button", name="Print").count() == 0
    await f.get_by_role("button", name="List stakeholders").click()
    sheet = f.locator("dialog[open]")
    await sheet.locator("textarea").fill("Night crews who hear the alerts\nMaintenance staff")
    await sheet.get_by_role("button", name=re.compile("^Add 2 ")).click()
    await expect(f.locator("[data-id='1.1']")).to_contain_text("2 stakeholders")
    await expect(f.locator("[data-id='1.1'] .status")).to_have_text("Partly there")


async def test_a_project_with_no_mistakes(pages):  # noqa: F811
    def clean(store):
        i, a = {}, store.add
        doc, suite = a("Artifact", "UN.1", "User Needs Document", labels=["Requirements Document"]), a("Artifact", "TS.1", "Validation with Users", labels=["Test Suite"])
        note = a("Statement", "EX.1", "Visit", "I only hear about a stop when I walk past.")
        i["n"] = a("Statement", "UN.1.1", "Know about a stop", "Supervisors need to know when a machine stops.", links=[("sourced by", doc), ("traced from", note)])
        a("Test Case", "VAL.1", "One shift", "Two supervisors use it.", attrs={"Expected Result": "They stop walking the floor.", "Status": "Not Run"}, links=[("references", suite), ("traced from", i["n"])])
        return i
    _, f, _ = await pages(clean, "check")
    await expect(f.get_by_role("heading", name="No problems found")).to_be_visible()
    await expect(f.locator("#view > header").get_by_role("button", name="Download")).to_be_hidden()


async def test_what_the_next_gate_needs(pages):  # noqa: F811
    page, f, js = await pages(messy, "handin")
    at = lambda n: f.locator(f"[data-id='{n}']")  # noqa: E731
    assert await f.locator(".hi-gates .small").all_text_contents() == ["Week 2. Nothing to hand in from here", "Week 6. 0 of 5 ready", "Week 10. 0 of 4 ready", "Week 14. 1 of 7 ready"]
    await expect(f.get_by_role("heading", name="Gate 2: requirements and functions")).to_be_visible()
    await expect(at("1.1")).to_contain_text("5 user needs have no source.")
    await expect(at("1.1")).to_contain_text("No stakeholders listed yet.")
    await expect(at("1.2").locator(".status")).to_have_text("Not started")
    await expect(at("1.5")).to_contain_text("3 of 4 stakeholder requirements have a check")
    # a gap opens the page where it is fixed, already filtered
    await at("1.1").get_by_role("button", name="Show them: 5 user needs have no source").click()
    await expect(f.locator(".filter-tabs [aria-pressed=true]")).to_have_text("No evidence (5)")
    await go(f, "handin")
    await at("1.3").get_by_role("button", name="Show it: 1 requirement has no text").click()
    await expect(f.locator("#ck-empty-h")).to_be_focused()
    # the gate stays where it was put
    await go(f, "handin")
    await f.get_by_role("button", name="Gate 3").click()
    await expect(f.get_by_role("heading", name="Gate 3: system concept")).to_be_visible()
    await expect(at("2.5").locator(".status")).to_have_text("Check it yourself")
    await page.goto(page.url)
    _, f, js = await pages.again("handin")
    await expect(f.get_by_role("heading", name="Gate 3: system concept")).to_be_visible()
    # some items of a longer finding: only those, and a way to the rest
    await f.locator("[data-id='2.4']").get_by_role("button", name="Show it: 1 test failed").click()
    await expect(f.locator("#ck-failed li")).to_have_count(1)


async def test_copies_to_hand_in(pages):  # noqa: F811
    page, f, js = await pages(messy, "handin")
    rows = await rows_of(page, f.get_by_role("button", name="Download Verification plan for stakeholder requirements"))
    assert rows[0] == ["Requirement", "Text", "Check", "Method", "What counts as a pass", "Test", "Status", "Result"]
    assert rows[1] == ["SR.1.1", "The system shall alert the supervisor within 5 seconds of a machine stopping.", "VR.1.1", "Test", "Pass if it arrives within 5 seconds in 10 of 10 tries.", "TC.1 Alert time after a stop", "Passed", "Longest time was 4.1 seconds."]
    assert [r[0] for r in rows[1:]] == ["SR.1.1", "SR.1.2", "SR.1.3", "SR.1.4"] and rows[4][2:] == [""] * 6
    needs = await rows_of(page, f.get_by_role("button", name="Download Stakeholders and user needs"))
    assert needs[0] == ["Number", "User need", "Comes from", "Goes to"], "a table with nothing in it is left out"
    assert next(r for r in needs if r[0] == "UN.1.1")[3].startswith("SR.1.1")
    assert [r[0] for r in needs if r and r[0].startswith("UN.")] == ["UN.1.1", "UN.1.2", "UN.1.3", "UN.1.4", "UN.1.4"]
    await js.evaluate("void (window.print = () => { window.printed = document.querySelector('#print').cloneNode(true); })")
    await f.get_by_role("button", name="Print Stakeholder requirements").click()
    await js.wait_for_function("window.printed")
    assert await js.evaluate("[printed.querySelector('h1').textContent, [...printed.querySelector('tbody').rows].map(r => r.cells[0].textContent + ' from ' + r.cells[3].textContent)]") == ["Stakeholder requirements", ["SR.1.1 from UN.1.1", "SR.1.2 from UN.1.2", "SR.1.3 from UN.1.3", "SR.1.4 from UN.1.4"]]
    await f.get_by_role("button", name="Gate 3").click()
    blank = await rows_of(page, f.get_by_role("button", name="Download blank tables"))
    assert ["Attack-Response Table"] in blank and ["5.", "", "", ""] in blank


async def test_big_project_is_quick_and_nothing_scrolls_sideways(pages):  # noqa: F811
    page, f, js = await pages(samples.big, "check")
    await expect(f.locator("#ck-check h3")).to_have_text(re.compile(r"9\d\d requirements have no check"))
    for view in ("check", "handin"):
        took = await js.evaluate("view => { const t = performance.now(); dispatchEvent(new PopStateEvent('popstate', { state: { view, params: {} } })); document.body.offsetHeight; return performance.now() - t; }", view)
        assert took < 700, (view, took)
        for width in (390, 800, 1360, 2304):
            await page.set_viewport_size({"width": width, "height": 860})
            for gate in (2, 3, 4) if view == "handin" else (None,):
                if gate:
                    await f.locator(f"#gate-{gate}").click()
                assert await js.evaluate(FITS), (view, width, gate)
    # a long list comes in parts
    await js.evaluate(OPEN, ["check", {"filter": "check"}])
    await expect(f.locator("#ck-check li")).to_have_count(60)
    await f.get_by_role("button", name=re.compile("^Show 60 more")).click()
    await expect(f.locator("#ck-check li")).to_have_count(120)
