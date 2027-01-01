"""Subsystem requirements have a page of their own after Parts. In Innoslate they stay system requirements one level down, so links, files and matrices read them as before."""
from __future__ import annotations

import io
import re
import zipfile

import pytest
import samples
import samples_standard as standard
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_project_files import download, excel, pick, upload
from test_project_pages import by_number, linked
from test_standard import APP

NUMBERS = "els => [...new Set(els.map(e => e.querySelector('.num')?.textContent))]"


def older(store) -> dict:
    """A project from before the split: one system requirement broken down inside its own document."""
    i = samples.chain(store)
    i["s11"] = store.add("Requirement", "SYS.1.1.1", "Sample the vibration", "The sensor shall sample vibration 100 times a second.", links=[("decomposes", i["s1"])])
    return i


async def cards(f) -> list[str]:
    return await f.locator("#view .it[data-id]:not(.brief), #view .tr[data-id]").evaluate_all(NUMBERS)


async def test_each_level_has_its_own_page(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "system")
    path = await js.evaluate("() => Flow.PATH.map(p => p[0])")
    assert path[path.index("parts") + 1] == "subsystem"
    assert sorted(await cards(f)) == ["SYS.1.1", "SYS.1.2", "SYS.1.3"]
    await expect(f.locator("[data-page=system] .n")).to_have_text("3")
    await expect(f.locator("[data-page=subsystem] .n")).to_have_text("4")
    await go(f, "subsystem")
    await expect(f.locator("#view h1")).to_have_text("Subsystem requirements")
    assert sorted(await cards(f)) == ["SUBSYS.1.1", "SUBSYS.1.2", "SUBSYS.1.3", "SUBSYS.1.4"]


async def test_a_card_says_where_it_comes_from_who_meets_it_and_its_number(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "subsystem")
    i = page.ids
    group = f.locator(".grp", has=f.locator(f".src-card[data-id='{i['s1']}']"))
    first, second = group.locator(f".it[data-id='{i['b1']}']"), group.locator(f".it[data-id='{i['b2']}']")
    await expect(first).to_contain_text("Functional Requirement")
    await expect(first).to_contain_text(re.compile(r"Met by .*AST\.1\.1"))
    await expect(second).to_have_class(re.compile("child"))   # traced from SUBSYS.1.1, so it stands under it
    await expect(second).to_contain_text("Performance Requirement")
    await expect(second).to_contain_text("Number from ART.4 Sizing of the reader")
    await f.locator("#view-list").click()
    await expect(f.locator(f".tr[data-id='{i['b3']}'] .td-from")).to_contain_text("SYS.1.2")
    await expect(f.locator(f".tr[data-id='{i['b2']}'] .td-from")).to_contain_text("SUBSYS.1.1")


async def test_what_a_card_misses_can_be_linked_there(pages):  # noqa: F811
    def bare(store):
        i = standard.clean(store)
        i["b5"] = store.add("Requirement", "SUBSYS.1.5", "Storage time", "The record keeping shall store a crossing within 2 s.", ["Performance Requirement"], links=[("sourced by", i["sub"]), ("traced from", i["s2"])])
        return i
    page, f, _ = await pages(bare, "subsystem")
    card, sheet = f.locator(f".it[data-id='{page.ids['b5']}']"), f.locator("dialog.sheet[open]")
    await expect(f.get_by_role("button", name="No subsystem (1)")).to_be_visible()
    await expect(f.get_by_role("button", name="Number with no source (1)")).to_be_visible()
    for label, number, gone in (("Link SUBSYS.1.5 to the subsystem that meets it", "AST.1.2", "No subsystem"), ("Link SUBSYS.1.5 to where its number comes from", "ART.4", "No source for the number")):
        await card.get_by_role("button", name=label).click()
        await page.keyboard.type(number)
        await page.keyboard.press("Enter")
        await sheet.get_by_role("button", name="Save to draft").click()
        await expect(card).not_to_contain_text(gone)
    await save(f)
    assert linked(page.store, page.ids["b5"], "satisfied by", page.ids["keep"]) and linked(page.store, page.ids["b5"], "sourced by", page.ids["report"])


@pytest.mark.parametrize("fill, number", [(standard.clean, "SUBSYS.1.5"), (samples.chain, "SUBSYS.1.1")], ids=["next", "first"])
async def test_one_written_here_goes_in_the_subsystem_document(pages, fill, number):  # noqa: F811
    page, f, _ = await pages(fill, "subsystem")
    s, over = page.store, page.ids["s2"]
    await f.locator(f".src-card[data-id='{over}']").get_by_role("button", name="Add subsystem requirement for SYS.1.2").click()
    await expect(f.locator(".it.write .num")).to_have_text(number)
    await f.locator("#cp-text").fill("The alert server shall send each alert within 1 second.")
    await f.locator(".it.write").get_by_role("button", name="Add", exact=True).click()
    await save(f)
    n = by_number(s)
    assert n["SUBSYS.1"]["name"] == "Subsystem Requirements Document" and linked(s, n[number]["id"], "sourced by", n["SUBSYS.1"]["id"]) and linked(s, n[number]["id"], "traced from", over)
    await expect(f.locator(f".it[data-id='{n[number]['id']}']")).to_be_visible()


async def test_every_other_way_to_add_one_goes_there_too(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "subsystem")
    s, sheet, box = page.store, f.locator("dialog.sheet[open]"), f.locator("dialog.several[open]")
    await f.get_by_role("button", name="Add several").click()
    await box.get_by_label("Subsystem requirements").fill("The record keeping shall keep 30 days.\nThe record keeping shall print a page in 5 s.")
    await box.get_by_role("button", name="Add 2 subsystem requirements").click()
    await upload(f, "more.xlsx", excel([["Number", "System requirement", "Comes from"], ["", "The record keeping shall start in 3 s.", "SYS.1.2"], ["", "The record keeping shall show the time.", ""]]))
    await f.locator("dialog.of-upload[open]").get_by_role("button", name="Add 2 to draft").click()
    await f.locator("#view-list").click()
    await f.locator("#add").click()
    await expect(sheet.get_by_role("heading", name="New subsystem requirement")).to_be_visible()
    await sheet.get_by_label("What shall the subsystem do").fill("The record keeping shall beep.")
    await sheet.get_by_role("button", name="Add subsystem requirement", exact=True).click()
    await go(f, "system")
    await f.get_by_role("button", name="Open SYS.1.3").click()
    await f.locator("#item-add").get_by_role("button", name="Add subsystem requirement").click()
    await sheet.locator(".main-text").fill("The crossing detection shall fit a frame of 3 m.")
    await sheet.get_by_role("button", name="Add subsystem requirement", exact=True).click()
    await save(f)
    n = by_number(s)
    for k in range(5, 11):
        assert linked(s, n[f"SUBSYS.1.{k}"]["id"], "sourced by", page.ids["sub"]), k
    assert linked(s, n["SUBSYS.1.10"]["id"], "traced from", page.ids["s3"])
    assert not [x for x in n if x.startswith("SYS.1.") and x not in ("SYS.1.1", "SYS.1.2", "SYS.1.3")]


async def test_the_form_follows_the_document(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate("() => app.create('system')")
    sheet = f.locator("dialog.sheet[open]")
    await expect(sheet.locator("h2")).to_have_text("New system requirement")
    await sheet.get_by_label("Document").select_option(label="SUBSYS.1 Subsystem Requirements Document")
    await expect(sheet.locator("h2")).to_have_text("New subsystem requirement")
    await expect(sheet.locator(".sheet-foot .main")).to_have_text("Add subsystem requirement")


async def test_it_has_one_of_three_types(pages):  # noqa: F811
    def more(store):
        i = standard.clean(store)
        i["b5"] = store.add("Requirement", "SUBSYS.1.5", "Beep", "The record keeping shall beep.", links=[("sourced by", i["sub"]), ("traced from", i["s2"])])
        i["b6"] = store.add("Requirement", "SUBSYS.1.6", "Cover", "The record keeping shall have a cover.", ["Safety Requirement"], links=[("sourced by", i["sub"]), ("traced from", i["s2"])])
        return i
    page, f, js = await pages(more, "subsystem")
    i, sheet = page.ids, f.locator("dialog.sheet[open]")
    pick_, options = sheet.get_by_label("Type", exact=True), "s => [...s.options].map(o => o.textContent)"
    three = ["Not set", "Functional Requirement", "Performance Requirement", "Interface Requirement"]
    await expect(f.get_by_role("button", name="No type (2)")).to_be_visible()
    await f.get_by_role("button", name="Edit SUBSYS.1.6").click()
    assert await pick_.evaluate(options) == [*three, "Safety Requirement"] and await pick_.evaluate("s => s.selectedOptions[0].textContent") == "Safety Requirement"   # what it has stays
    await sheet.get_by_role("button", name="Close", exact=True).click()
    await f.locator(f".it[data-id='{i['b5']}']").get_by_role("button", name="Set the type of SUBSYS.1.5").click()
    assert await pick_.evaluate(options) == three
    await pick_.select_option(label="Performance Requirement")
    await sheet.get_by_role("button", name="Save to draft").click()
    await expect(f.get_by_role("button", name="No type (1)")).to_be_visible()
    await go(f, "guide")
    await js.evaluate(APP)
    for source, usual in (("la1", "Functional Requirement"), ("wire", "Interface Requirement"), ("s1", "Not set")):
        await js.evaluate("id => app.create('subsystem', [app.ctx.g.byId.get(id)])", i[source])
        assert await pick_.evaluate(options) == three
        await expect(pick_.locator("option:checked")).to_have_text(usual)
        await sheet.get_by_role("button", name="Close", exact=True).click()
    await js.evaluate("() => app.create('system')")
    assert len(await pick_.evaluate(options)) == 7


async def test_the_type_is_picked_where_it_is_written(pages):  # noqa: F811
    """On a card, for a pasted list and on a row of a file, so nobody opens each one again."""
    page, f, _ = await pages(standard.clean, "subsystem")
    s, card, box, window = page.store, f.locator(".it.write"), f.locator("dialog.several[open]"), f.locator("dialog.of-upload[open]")
    await f.locator(f".src-card[data-id='{page.ids['s2']}']").get_by_role("button", name="Add subsystem requirement for SYS.1.2").click()
    await card.get_by_label("Type").select_option("Performance Requirement")
    for words in ("The record keeping shall start in 3 s.", "The record keeping shall print a page in 5 s."):   # the choice stays for the next one
        await f.locator("#cp-text").fill(words)
        await card.get_by_role("button", name="Add", exact=True).click()
    await f.get_by_role("button", name="Add several").click()
    await expect(box).to_contain_text("A column with numbers such as SYS.1.1 says")
    await box.get_by_label("Type").select_option("Interface Requirement")
    await box.get_by_label("Subsystem requirements").fill("The record keeping shall read 12 V.")
    await box.get_by_role("button", name="Add 1 subsystem requirement").click()
    head = ["Number", "System requirement", "Comes from", "Type"]
    await upload(f, "more.xlsx", excel([head, ["", "The record keeping shall keep 30 days.", "SYS.1.2", "Functional Requirement"], ["", "The record keeping shall have a cover.", "SYS.1.2", "Safety Requirement"], ["", "The record keeping shall beep.", "SYS.1.2", ""]]))
    rows = window.locator(".of-body > .of-rows > li")
    await expect(rows.nth(0).get_by_label("Type")).to_be_hidden()
    await expect(rows.nth(1)).to_contain_text("functional, performance or interface, not safety requirement")
    await expect(rows.nth(2)).to_contain_text("No type yet.")
    for n in (1, 2):
        await rows.nth(n).get_by_label("Type").select_option("Functional Requirement")
        await expect(rows.nth(n)).not_to_contain_text("type yet")
    await window.get_by_role("button", name="Add 3 to draft").click()
    await save(f)
    names, n = {x["id"]: x["name"] for x in s.schema["labels"]}, by_number(s)
    got = [[names[x] for x in n[f"SUBSYS.1.{k}"]["labelIds"]] for k in range(5, 11)]
    assert got == [["Performance Requirement"]] * 2 + [["Interface Requirement"]] + [["Functional Requirement"]] * 3


async def test_links_lead_to_the_page_it_is_on(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "overview")
    i, head = page.ids, f.locator("#view h1")
    here = lambda: expect(f.locator("#pages [aria-current]")).to_have_attribute("data-page", "subsystem")  # noqa: E731
    await f.locator("#find input").fill("subsystem req")
    await f.get_by_role("option", name="Page Subsystem requirements").click()
    await here()
    await js.evaluate(APP)
    await go(f, "documents")
    await f.get_by_role("button", name="Show items in SUBSYS.1").click()
    await here()
    await js.evaluate("id => app.go('story', { item: id })", i["b2"])   # it has a story, through what it is traced from
    await expect(head).to_contain_text("Story of UN.1.1")
    await f.locator("[data-kind=system]").get_by_role("button", name="Subsystem requirements").click()
    await here()
    await js.evaluate("() => { app.state.handin = { gate: 4 }; app.go('handin'); }")
    await f.get_by_role("button", name="4 subsystem requirements").first.click()
    await here()
    views = await js.evaluate("() => Handin.work(app).flatMap(([, l]) => l).filter(d => d.id === '2.3' || d.id === '3.5').map(d => d.have.map(h => h[1]))")
    assert views == [["system"], ["subsystem"]]


async def test_the_next_step_opens_the_right_form(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "subsystem")
    await expect(f.locator("#next-here")).to_contain_text("Next here: SYS.1.1 Detect a stop in 2 seconds has no subsystem requirement")
    await f.locator("#next-here button").click()
    sheet = f.locator("dialog.sheet[open]")
    await expect(sheet.locator("h2")).to_have_text("New subsystem requirement")
    await sheet.locator(".main-text").fill("The sensor shall take 100 samples a second.")
    await sheet.get_by_role("button", name="Add subsystem requirement", exact=True).click()
    await expect(f.locator("[data-page=subsystem] .n")).to_have_text("1")
    await go(f, "gaps")
    await expect(f.locator("#gp-level3")).to_contain_text("Subsystem requirements")


async def test_an_older_project_shows_everything_somewhere(pages):  # noqa: F811
    page, f, js = await pages(older, "system")
    assert "SYS.1.1.1" not in await cards(f)
    await go(f, "subsystem")
    assert await cards(f) == ["SYS.1.1.1"]
    assert await js.evaluate("() => { const g = Kit.now(); return g.on('system').length + g.on('subsystem').length === g.lists.system.length; }")
    await expect(f.locator(f".grp:has(.src-card[data-id='{page.ids['s1']}']) .it")).to_contain_text("SYS.1.1.1")


async def test_a_copy_of_the_page_has_its_name_and_items(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "subsystem")
    name, data = await download(page, pick(f, "Download", "CSV"))
    text = data.decode("utf-8-sig")
    assert name == "Subsystem requirements.csv" and all(f"SUBSYS.1.{n}" in text for n in (1, 2, 3, 4)) and "\nSYS.1.1" not in text


async def test_the_copies_of_other_pages_name_the_level(pages):  # noqa: F811
    page, f, _ = await pages(standard.clean, "documents")
    words = lambda data: zipfile.ZipFile(io.BytesIO(data)).read("word/document.xml").decode()  # noqa: E731
    _, data = await download(page, pick(f, "Download SUBSYS.1 Subsystem Requirements Document", "Word"))
    assert "What each subsystem shall do" in words(data) and "turn each stakeholder requirement into a target" not in words(data)
    await go(f, "measures")
    _, data = await download(page, pick(f, "Download", "Word"))
    assert "Subsystem requirements that belong to a subsystem" in words(data)
