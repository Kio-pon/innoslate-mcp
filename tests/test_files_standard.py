"""What the standard asks of files, extracts, needs, lane requirements and the story of a need."""
from __future__ import annotations

import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_project_pages import linked
from test_standard import APP


def f_(name: str, mime: str = "text/plain") -> dict:
    return {"name": name, "mimeType": mime, "buffer": b"x"}


def called(store, name: str) -> dict:
    return next(e for e in store.E.values() if e["name"] == name)


async def test_a_file_is_named_numbered_and_linked_by_what_it_is(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "documents")
    await f.locator("#pick-file").set_input_files([f_("gate photo.png", "image/png"), f_("run log.csv"), f_("Board.sch"), f_("Project plan.docx"), f_("battery.pdf", "application/pdf")])
    box = f.locator("dialog.fl[open]")
    row = lambda name: box.get_by_role("group", name=name)  # noqa: E731
    sort = lambda name: row(name).get_by_label("What kind of file is it?")  # noqa: E731
    await expect(sort("gate photo.png")).to_have_value("IMG")
    await expect(sort("Board.sch")).to_have_value("design")
    await expect(sort("Project plan.docx")).to_have_value("other")
    await row("gate photo.png").get_by_label("Date").fill("2026-02-03")
    await sort("run log.csv").select_option("run")
    await row("run log.csv").get_by_label("Which test?").select_option(index=0)
    await row("run log.csv").get_by_label("Date of the run").fill("2026-03-04")
    await row("Board.sch").get_by_label("Which part?").select_option(str(page.ids["read"]))
    await row("Board.sch").get_by_label("What is it?").fill("schematic")
    await row("Board.sch").get_by_label("Version").fill("")
    await sort("battery.pdf").select_option("study")
    await row("battery.pdf").get_by_label("What is being chosen?").fill("")
    await box.get_by_role("button", name="Upload 5 files").click()
    await expect(box.get_by_role("alert")).to_have_text('Fill in "What is being chosen?" first.')   # nothing went out yet
    await row("battery.pdf").get_by_label("What is being chosen?").fill("Battery")
    await row("Board.sch").get_by_label("Version").fill("3")
    await expect(row("battery.pdf")).to_contain_text("Choice of battery")
    await box.get_by_role("button", name="Upload 5 files").click()
    await expect(f.locator(".drop")).to_contain_text("5 files uploaded.")
    await save(f)
    s = page.store
    photo, board, plan, study = (called(s, n) for n in ("IMG_gate_photo_2026-02-03", "AST.1.1 schematic v3", "Project plan", "Choice of battery"))
    run = next(e for e in s.E.values() if e["name"].endswith(" 2026-03-04"))
    assert photo["number"].startswith("ART.") and study["number"].startswith("ART.") and photo["number"] != study["number"]
    assert not board["number"] and not plan["number"] and not run["number"]
    assert next(s.files[v]["name"] for v in photo["attrs"].values() if v in s.files) == "IMG_gate_photo_2026-02-03.png"
    assert linked(s, page.ids["read"], "sourced by", board["id"])
    test = next(e for e in s.E.values() if e["number"] and e["number"] == run["name"].split()[0])
    assert linked(s, test["id"], "sourced by", run["id"])
    # files without a number are as they should be, so nothing asks for one
    await js.evaluate(APP)
    await js.evaluate("() => app.go('check')")
    await expect(f.locator("h1:visible")).to_have_text("Check the project")
    await expect(f.locator("#view")).not_to_contain_text("No number")


async def test_a_part_gets_its_file_or_address_from_its_own_window(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "parts")
    await js.evaluate(APP)
    await js.evaluate("id => void app.open(app.ctx.g.byId.get(id))", page.ids["keep"])
    await f.locator("#view").get_by_role("button", name="Add file").click()
    box = f.locator("dialog.fl[open]")
    await box.get_by_role("button", name="Add a web address instead").click()
    await box.get_by_label("What is it?").fill("firmware")
    await box.get_by_label("Version").fill("v2")
    await box.get_by_label("Web address", exact=True).fill("github.com/team/x")
    await box.get_by_role("button", name="Add", exact=True).click()
    await expect(box.get_by_role("alert")).to_contain_text("starts with https://")
    await box.get_by_label("Web address", exact=True).fill("https://github.com/team/x")
    await box.get_by_role("button", name="Add", exact=True).click()
    await expect(box).to_have_count(0)
    await save(f)
    e = called(page.store, "AST.1.2 firmware v2")
    assert "https://github.com/team/x" in e["description"] and linked(page.store, page.ids["keep"], "sourced by", e["id"])


async def test_a_second_address_waits_for_the_first(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "parts")
    await js.evaluate(APP)
    await js.evaluate("id => void app.open(app.ctx.g.byId.get(id))", page.ids["keep"])
    await f.locator("#view").get_by_role("button", name="Add file").click()
    box = f.locator("dialog.fl[open]")
    await box.get_by_role("button", name="Add a web address instead").click()
    address, more = box.get_by_label("Web address", exact=True), box.get_by_role("button", name="Add a web address")
    for words in ("", "github.com/team/x"):
        await address.fill(words)
        await more.click()
        await expect(address).to_have_count(1)
        await expect(address).to_be_focused()
        await expect(box.get_by_role("alert")).to_contain_text("starts with https://")
    await address.fill("https://github.com/team/x")
    await expect(box.get_by_role("alert")).to_have_text("")
    await expect(address).not_to_have_attribute("aria-invalid", "true")
    await more.click()
    await expect(address).to_have_count(2)


async def test_extracts_say_who_and_how_and_the_need_is_named_after_them(pages):  # noqa: F811
    def nobody_listed(store):   # with a list of stakeholders the form offers the list instead
        i = standard.clean(store)
        store.E[i["sd"]]["description"] = ""
        return i
    page, f, js = await pages(nobody_listed, "documents")
    await f.locator("#pick-file").set_input_files([f_("INT_Night_guard_2026-02-01.txt")])
    await f.locator("dialog.fl[open]").get_by_role("button", name="Upload file").click()
    await f.get_by_role("button", name="Write down what ART.5 INT_Night_guard_2026-02-01 says").first.click()
    box = f.locator("dialog.several[open]")
    await expect(box.get_by_label("Who said it?")).to_have_value("Night guard")
    await box.get_by_label("How did you get it?").select_option("Site visit")
    await box.get_by_label("Notes", exact=True).fill("I never know if the door is shut.")
    await box.get_by_role("button", name="Add 1 note").click()
    await js.evaluate(APP)
    await js.evaluate("() => void app.create('needs', [app.ctx.g.lists.notes.find(e => /door is shut/.test(e.html))])")
    sheet = f.locator("dialog.sheet[open]")
    await expect(sheet.get_by_label("Who is it?")).to_have_value("Night guard")
    await sheet.locator(".main-text").fill("The night guard can see that the door is shut.")
    await sheet.get_by_role("button", name="Add user need").click()
    await save(f)
    doc = called(page.store, "Extracts from INT_Night_guard_2026-02-01")
    assert doc["description"].startswith("<p>Said by: Night guard</p>") and "Got by: Site visit" in doc["description"]
    assert any(e["name"] == "Night guard: see that the door is shut" for e in page.store.E.values())


async def test_a_lane_action_offers_its_sentence(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "subsystem")
    await js.evaluate(APP)
    await js.evaluate("id => void app.create('subsystem', [app.ctx.g.byId.get(id)])", page.ids["la1"])
    await expect(f.locator("dialog.sheet[open] .main-text")).to_have_value("The crossing detection shall detect an item crossing.")


async def test_a_story_starts_at_the_evidence_and_says_who_changed_what(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "story")
    await js.evaluate(APP)
    await js.evaluate("id => app.go('story', { item: id })", page.ids["n1"])
    col = f.locator(".col[data-kind=evidence]")
    await expect(col.locator(".card")).to_have_count(2)
    await expect(col).to_contain_text("If I have to stop, the truck waits.")
    await expect(col).to_contain_text("INT_Loader_2026-01-14")
    need = f.locator(f".card[data-id='{page.ids['n1']}']")
    await expect(need).to_contain_text("student")
    await need.focus()
    await page.keyboard.press("ArrowLeft")
    await expect(col.locator(".card:focus")).to_have_count(1)
