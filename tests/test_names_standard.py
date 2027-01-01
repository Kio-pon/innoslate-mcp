"""The names and fields the standard asks for: said on the form, and listed when they are missing."""
from __future__ import annotations

import re

import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_standard import APP


def owing(store) -> dict:
    """The clean project with one of each kind of thing left undone."""
    i, a = standard.clean(store), store.add
    store.E[i["ast"]]["name"] = "RFID gate for every pallet"
    a("Asset", "AST.1.3", "Detect wet tags", "Mounting. Grouped because it is one box.", ["Subsystem"], links=[("decomposes", i["ast"])])
    i["loose"] = a("Action", "ACT.1.3", "Close for a storm", links=[("decomposes", i["top"]), ("performed by", i["loader"])])
    a("Requirement", "SUBSYS.1.5", "Battery life", "The record keeping shall run for 8 h.", ["Performance Requirement"], attrs={"Rationale": "Long enough."}, links=[("sourced by", i["sub"]), ("traced from", i["s2"]), ("satisfied by", i["keep"])])
    a("Decision", "DEC.2", "Battery chosen", attrs={"Justification": "It is the lightest."}, links=[("result of", i["study"])])
    a("Risk", "RSK.2", "Rain at the door", "https://example.atlassian.net/browse/LD-8", attrs={"Probability": 20, "Consequence": 20}, links=[("caused by", i["part"])])
    return i


async def test_what_is_missing_is_listed(pages):  # noqa: F811
    page, f, js = await pages(owing, "check")
    for finding, words in (("called", "More than three words. Names a technology: \"RFID\"."), ("noun", "Starts with \"Detect\""), ("unlabelled", "ACT.1.3"), ("worst", "SUBSYS.1.5"), ("assumed", "DEC.2"), ("harm", "RSK.2")):
        await expect(f.locator(f"#ck-{finding}")).to_contain_text(words)
    await f.locator("#ck-unlabelled").get_by_role("button", name=re.compile("Mark as scenario")).first.click()
    await expect(f.locator("#ck-unlabelled")).to_have_count(0)
    await save(f)
    assert 9001 in page.store.E[page.ids["loose"]]["labelIds"]


async def test_the_form_says_how_to_name_it(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "parts")
    await js.evaluate(APP)
    sheet = f.locator("dialog.sheet[open]")
    await js.evaluate("() => void app.create('parts')")
    await sheet.get_by_label("Type", exact=True).select_option("Selected Component")
    await expect(sheet).to_contain_text("Bought: the maker and part number. Built: what it is.")
    await sheet.get_by_role("button", name="Close").click()
    await sheet.get_by_role("button", name="Drop changes").click()
    await js.evaluate("() => void app.create('risks')")
    await expect(sheet).to_contain_text("The event that may happen, without its consequence.")
    await sheet.get_by_role("button", name="Close").click()
    await js.evaluate("() => void app.create('tests')")
    await expect(sheet.get_by_label("Phase it is first due in")).to_be_visible()


async def test_three_chains_at_random(pages):  # noqa: F811
    def many(store):
        i = standard.clean(store)
        for n in range(3, 12):
            store.add("Statement", f"UN.1.{n}", f"Guard: rest {n}", "The guard can sit down.", links=[("sourced by", i["un"])])
        return i
    _, f, _ = await pages(many, "story")
    await f.get_by_role("button", name="3 at random").click()
    rows, seen = f.locator("button.track"), set()
    for _ in range(6):
        await expect(rows).to_have_count(3)
        seen |= {await rows.nth(n).get_attribute("data-need") for n in range(3)}
        await f.get_by_role("button", name="3 others at random").click()
    assert len(seen) > 3
    await go(f, "needs")
    await go(f, "story")
    await expect(rows).to_have_count(3)   # the same three are there on the way back
