"""Missing links: a project with one fault for each row of the standard shows each of them once, and a clean one shows none."""
from __future__ import annotations

import re

import samples
import samples_standard as standard
from playwright.async_api import expect
from page_list import GO, go
from project_pages import pages, save  # noqa: F401
from test_project_pages import by_number, linked
from test_standard import APP

FOUND = "() => Gaps.find(app).map(x => [x.rule.id, x.e.id, x.block, x.due])"


async def test_a_clean_project_shows_nothing(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    assert await js.evaluate("() => Gaps.find(app).map(x => [x.rule.id, Kit.title(x.e)])") == []
    await go(f, "gaps")
    await f.get_by_role("button", name=re.compile("^By the final")).click()
    await expect(f.locator(".gp-list")).to_contain_text("Nothing is missing by the final architecture.")
    assert await f.locator(".gp-block:not(.clean)").count() == 0 and await f.locator(".gp-block.clean").count() == 13


async def test_every_row_finds_its_own_fault_once(pages):  # noqa: F811
    page, f, js = await pages(standard.faulty, "guide")
    await js.evaluate(APP)
    faults, found = page.ids["faults"], await js.evaluate(FOUND)
    assert {r: sorted(e for x, e, *_ in found if x == r) for r in {x[0] for x in found}} == {r: [e] for r, e in faults.items()} | {"B12": sorted([faults["A9"], faults["B12"]])}   # a TBD nobody asks about is still a TBD
    assert {*faults, "lead"} == set(await js.evaluate("() => Gaps.RULES.map(r => r.id)")), "a row without a fault is not tested"   # lead needs Jira: test_components.py
    where = {r: (b, d) for r, _, b, d in found}
    assert where["B4"] == ("level1", 2) and where["B6"] == ("connections", 4) and where["B8"] == ("level2", 4) and where["A5"] == ("level3", 0)

    # the same on the page: a tab for each gate, a block for each kind, and the items under them
    await go(f, "gaps")
    now, everything = [r for r in faults if r.startswith("A")], f.locator(".gp-list [data-rule]")
    await expect(f.locator("#gp-h")).to_have_text(f"Everything: {len(now)} missing links due now")
    assert await everything.count() == len(now)
    await f.get_by_role("button", name=f"By the final architecture ({len(faults) + 1})").click()
    assert sorted(await js.evaluate("[...document.querySelectorAll('.gp-list [data-rule]')].map(n => `${n.dataset.rule} ${n.dataset.id}`)")) == sorted([*(f"{r} {e}" for r, e in faults.items()), f"B12 {faults['A9']}"])
    await f.locator("#gp-parts").click()
    assert set(await js.evaluate("[...document.querySelectorAll('.gp-list [data-rule]')].map(n => n.dataset.rule)")) == {"A10", "A14", "M7", "M9"}
    await expect(f.locator("#gp-parts")).to_have_attribute("aria-pressed", "true")
    await expect(f.locator("#gp-h")).to_be_in_viewport()   # what the block opened is not left below the edge of the window
    await f.get_by_role("button", name="Show every kind").click()
    await f.locator("#gp-q").fill("acme")
    await expect(everything).to_have_count(2)
    await f.locator("#gp-q").fill("zebra")
    await expect(f.locator(".gp-list")).to_contain_text("Nothing missing matches that search.")


async def test_each_button_opens_what_closes_the_gap(pages):  # noqa: F811
    page, f, js = await pages(standard.faulty, "gaps")
    bad, i = page.ids["faults"], page.ids
    await f.get_by_role("button", name=re.compile("^By the final")).click()
    sheet = f.locator("dialog.sheet[open]")

    async def press(rule):
        await f.locator(f"#gp-fix-{rule}-{bad[rule]}").click()
        await expect(sheet).to_be_visible()
    for rule, number in (("A5", "AST.1.2"), ("A15", "ACT.1.1"), ("B10", "ART.4"), ("A14", "AST.1.2")):   # pick the item, and the row is gone
        await press(rule)
        if rule == "A14":
            await sheet.get_by_role("combobox", name=re.compile("^Inside:")).fill(number)
        else:
            await page.keyboard.type(number)
        await page.keyboard.press("Enter")
        await sheet.get_by_role("button", name="Save to draft").click()
        await expect(f.locator(f"[data-rule={rule}]")).to_have_count(0)
    for rule, words, add in (("B3", "The system shall close the door in a storm.", "Add stakeholder requirement"), ("B6", "The power line shall carry 2 A.", "Add subsystem requirement"), ("B9", "The record keeping shall keep it.", "Add subsystem requirement"), ("M9", "The mounting shall hold 5 kg.", "Add subsystem requirement")):
        await press(rule)
        await sheet.locator(".main-text").fill(words)
        await sheet.get_by_role("button", name=add, exact=True).click()
        await expect(f.locator(f"[data-rule={rule}][data-id='{bad[rule]}']")).to_have_count(0)
    await save(f)
    s, made = page.store, {e["description"]: e for e in page.store.E.values()}
    storm, wire = made["<p>The system shall close the door in a storm.</p>"], made["<p>The power line shall carry 2 A.</p>"]
    assert linked(s, storm["id"], "satisfied by", bad["B3"]) and storm["number"].startswith("SR.1.")
    assert linked(s, wire["id"], "satisfied by", bad["B6"]) and wire["number"].startswith("SUBSYS.1."), "a connection between two of our own parts is a matter of the subsystems"
    assert linked(s, bad["A5"], "satisfied by", i["keep"]) and linked(s, bad["B10"], "sourced by", i["report"])


async def test_a_second_user_needs_document_counts_too(pages):  # noqa: F811
    def two(store):
        i = standard.clean(store)
        i["un2"] = store.add("Artifact", "UN.2", "Operator needs", labels=["Requirements Document"])
        i["o1"] = store.add("Statement", "UN.2.1", "Operator: hear the bell", "The operator can hear the bell.", links=[("sourced by", i["un2"])])
        i["o2"] = store.add("Statement", "UN.1.9", "Clerk: print", "The clerk can print the list.", links=[("sourced by", i["un"])])
        return i
    page, f, js = await pages(two, "guide")
    await js.evaluate(APP)
    assert [x[:2] for x in await js.evaluate(FOUND)] == [["A4", page.ids["o2"]], ["A4", page.ids["o1"]], ["B1", page.ids["o2"]], ["B1", page.ids["o1"]]]
    await go(f, "gaps")
    await expect(f.locator("#gp-needs")).to_contain_text("2 of 4")
    await f.locator("#gp-doc").select_option(label="UN.2 Operator needs")
    await expect(f.locator(".gp-list [data-rule]")).to_have_count(1)
    await expect(f.locator(".gp-list [data-rule]")).to_contain_text("UN.2.1 Operator: hear the bell")


async def test_older_and_empty_projects(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "guide")
    await js.evaluate(APP)
    rows = [f"{r} {n}" for r, n in await js.evaluate("() => Gaps.find(app).filter(x => !x.due).map(x => [x.rule.id, x.e.number])")]
    assert rows == ["A4 UN.1.1", "A4 UN.1.2", "A4 UN.1.3", "A4 UN.1.4", "A15 SR.1.2", "A15 SR.1.3", "A18 R.1", "A17 ISS.1", "A13 M.2"], "links under older names count"
    await js.evaluate("() => { app.model = { ...app.model, items: [] }; app.go('gaps'); app.refresh(); }")
    await expect(f.locator("#view")).to_contain_text("Nothing to link yet")


async def test_urdu_text_and_only_the_keyboard(pages):  # noqa: F811
    urdu = "نگران کو معلوم ہو کہ مشین کب رکی"

    def fill(store):
        i = standard.clean(store)
        i["ur"] = store.add("Statement", "UN.1.9", urdu, urdu * 4, links=[("sourced by", i["un"])])
        i["long"] = store.add("Artifact", "ART.9", "A_name_with_no_break_" * 8)
        return i
    page, f, js = await pages(fill, "gaps")
    name = f.locator(f"[data-id='{page.ids['ur']}'] .open").first
    await expect(name).to_contain_text(urdu)
    assert await js.evaluate("document.documentElement.scrollWidth <= innerWidth")

    await f.locator("#gp-due-0").focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Enter")
    await expect(f.locator("#gp-due-2")).to_be_focused()   # pressing a tab draws the page again, and the focus stays
    await expect(f.locator("#gp-due-2")).to_have_attribute("aria-pressed", "true")
    await f.locator("#gp-needs").focus()
    await page.keyboard.press("Space")
    await expect(f.locator("#gp-needs")).to_be_focused()
    await expect(f.locator("#gp-needs")).to_have_attribute("aria-pressed", "true")
    assert await f.locator(".gp-list [data-rule]").count() == 2
    await f.locator(f"#gp-fix-B1-{page.ids['ur']}").focus()
    await page.keyboard.press("Enter")
    await expect(f.locator("dialog.sheet[open] .main-text")).to_be_focused()
    await page.keyboard.press("Escape")
    await expect(f.locator("dialog.sheet[open]")).to_have_count(0)
    await expect(f.locator(f"#gp-fix-B1-{page.ids['ur']}")).to_be_focused()
    await js.evaluate(GO, "docs")
    assert await js.evaluate("document.documentElement.scrollWidth <= innerWidth")
