"""The opening lines the standard asks of a scenario, a check and a subsystem: asked on the form, written on top of the description, and listed when missing."""
from __future__ import annotations

import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_standard import APP


def bare(store) -> dict:
    i, a = standard.clean(store), store.add
    a("Asset", "AST.1.3", "Mounting", "", ["Subsystem"], links=[("decomposes", i["ast"])])
    a("Action", "ACT.1.3", "Close for a storm", "The door stays shut.", ["Scenario"], links=[("decomposes", i["top"])])
    return i


async def test_a_scenario_is_asked_for_its_opening_lines(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "scenarios")
    await expect(f.locator("#sc-kinds")).to_contain_text("Nominal: 1, Abnormal but expected: 1. No scenario yet for: start-up and shut-down, failure and fault, recovery.")
    await js.evaluate(APP)
    await go(f, "scenarios")
    await js.evaluate("() => void app.create('scenarios', [])")
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("Lose power at night")
    await sheet.get_by_label("What kind of scenario is it?").select_option("Failure and fault")
    await sheet.get_by_label("Priority").select_option("H")
    await sheet.get_by_label("Who is involved?").fill("Clerk")
    await sheet.get_by_label("What starts it?").fill("The power goes off")
    await sheet.get_by_label("How does it end?").fill("The list is complete again")
    await sheet.locator(".main-text").fill("The log runs on its battery.")
    await sheet.get_by_role("button", name="Add scenario").click()
    await expect(f.locator("#sc-kinds")).to_contain_text("Failure and fault: 1")
    await save(f)
    e = next(x for x in page.store.E.values() if x["name"] == "Lose power at night")
    assert e["description"].index("Kind: Failure and fault") < e["description"].index("Ends when: The list is complete again") < e["description"].index("The log runs")
    # opened again, each line is back in its own field and saving changes nothing
    await js.evaluate(APP)
    await js.evaluate("id => void app.edit(app.ctx.g.byId.get(id))", e["id"])
    await expect(sheet.get_by_label("Who is involved?")).to_have_value("Clerk")
    await expect(sheet.locator(".main-text")).to_have_value("The log runs on its battery.")


async def test_a_check_and_a_subsystem_are_asked_only_what_they_owe(pages):  # noqa: F811
    page, f, js = await pages(bare, "check")
    i = page.ids
    await expect(f.locator("#ck-opening")).to_contain_text("2 scenarios, checks and subsystems have an opening line missing")
    await expect(f.locator("#ck-opening")).to_contain_text("Missing: mission, grouped because.")
    await expect(f.locator("#ck-opening")).to_contain_text("Missing: kind, priority, starts when, ends when.")
    await js.evaluate(APP)
    sheet, open_ = f.locator("dialog.sheet[open]"), "id => void app.edit(app.ctx.g.byId.get(id))"
    for key, label, seen in [("read", "What is this subsystem for, in one line?", True), ("part", "What is this subsystem for, in one line?", False), ("vr1", "Who judges it, and where?", True), ("vb1", "Who judges it, and where?", False), ("vb1", "What will show it?", True)]:
        await js.evaluate(open_, i[key])
        await (expect(sheet.get_by_label(label)).to_be_visible() if seen else expect(sheet.get_by_label(label)).to_be_hidden())
        await sheet.get_by_role("button", name="Close").click()
