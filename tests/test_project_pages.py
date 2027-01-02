"""The project pages, used the way a student uses them, against the fake Innoslate with its full schema."""
from __future__ import annotations

import csv
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import samples
from playwright.async_api import expect
from page_list import EVERY, GO, go
from project_pages import pages, save  # noqa: F401

FITS = "document.documentElement.scrollWidth <= innerWidth"


def by_number(store):
    return {e["number"]: e for e in store.E.values()}


def linked(store, a, rel, b):
    return any(r["relationId"] == store.rel[rel] and r["targetId"] == b for r in store.E[a]["rels"])


async def test_add_an_item_from_the_one_it_answers(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "requirements")
    posts = len(page.store.posts)
    await f.locator(f"[data-id='{page.ids['r3']}']").get_by_role("button", name="Add system requirement for SR.1.3").click()
    sheet = f.locator("dialog.sheet[open]")
    await expect(sheet).to_contain_text("The system shall record who confirmed each alert.")
    await sheet.get_by_role("button", name="Add system requirement").click()
    await expect(sheet.get_by_role("alert")).to_have_text("Write the text first.")
    await sheet.get_by_label("What shall the system do").fill("The system shall store the user name with each confirmation.")
    await sheet.get_by_role("button", name="Add system requirement").click()
    await expect(f.locator("#bar")).to_contain_text("2 changes in draft")
    assert len(page.store.posts) == posts, "nothing is written before the save"
    await page.reload()   # the draft outlives the page
    _, f, _ = await pages.again("system")
    await expect(f.locator("#view")).to_contain_text("Not saved yet (new)")
    await save(f)
    s, new = page.store, by_number(page.store)["SYS.1.4"]
    assert "store the user name" in new["description"] and new["name"]
    assert linked(s, new["id"], "traced from", page.ids["r3"]) and linked(s, page.ids["r3"], "traced to", new["id"])
    assert linked(s, new["id"], "sourced by", page.ids["sys"]) and linked(s, page.ids["sys"], "source of", new["id"])
    await expect(f.locator("#bar")).to_be_hidden()


async def test_edit_unlink_undo_and_a_teammate_in_between(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "functions")
    s, f1 = page.store, page.ids["f1"]
    await f.get_by_role("button", name="Open F.1 Detect a machine stop").click()
    await f.locator("#item-edit").click()
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("Notice a machine stop")
    await sheet.get_by_role("button", name="Remove").first.click()
    await sheet.get_by_role("button", name="Save to draft").click()
    await expect(f.locator("#view h1 + .lead")).to_contain_text("Not saved yet (edited)")
    await f.get_by_role("button", name="Undo").click()
    await expect(f.locator("#view h1")).to_contain_text("F.1 Detect a machine stop")
    await expect(f.locator("#bar")).to_be_hidden()

    await f.locator("#item-edit").click()
    await sheet.get_by_label("Name", exact=True).fill("Notice a machine stop")
    await sheet.get_by_role("button", name="Remove").first.click()
    await sheet.get_by_role("button", name="Save to draft").click()
    await f.locator("#save").click()
    await expect(f.locator("dialog[open]")).to_contain_text('Name: "Detect a machine stop" to "Notice a machine stop"')
    await expect(f.get_by_role("button", name="Save to Innoslate")).to_be_enabled()
    s.E[f1]["description"], s.E[f1]["version"] = "<p>Words from a teammate.</p>", s.E[f1]["version"] + 1
    await f.get_by_role("button", name="Save to Innoslate").click()
    await expect(f.locator("dialog[open]")).to_contain_text("Somebody edited this project while you were working")
    assert s.E[f1]["name"] == "Detect a machine stop"
    await f.get_by_role("button", name="Save to Innoslate").click()
    await f.get_by_role("heading", name="Saved", exact=True).wait_for()
    assert s.E[f1]["name"] == "Notice a machine stop" and "teammate" in s.E[f1]["description"]
    assert not linked(s, f1, "satisfies", page.ids["s1"]) and not linked(s, page.ids["s1"], "satisfied by", f1)


async def test_matrix_links_with_mouse_and_keyboard(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "matrix")
    s, i, grid = page.store, page.ids, f.locator("#mx")
    await expect(f.locator("#view")).to_contain_text("1 empty column of 4")
    await f.get_by_role("gridcell", name="SR.1.1, UN.1.4, not linked").click()
    await expect(f.get_by_role("gridcell", name="SR.1.1, UN.1.4, linked")).to_be_visible()
    await expect(f.locator("#view")).to_contain_text("No empty columns")
    await expect(grid).to_be_focused()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Home")
    await page.keyboard.press("ArrowRight")
    await expect(f.locator("#msay")).to_have_text("SR.1.2 Weekly downtime summary comes from UN.1.2 Weekly summary. Select to unlink.")
    await page.keyboard.press("Enter")
    await expect(f.locator("#bar")).to_contain_text("2 changes")
    await save(f)
    assert linked(s, i["r1"], "traced from", i["n4"]) and linked(s, i["n4"], "traced to", i["r1"])
    assert not linked(s, i["r2"], "traced from", i["n2"]) and not linked(s, i["n2"], "traced to", i["r2"])
    await f.get_by_role("button", name="Empty rows (1)").click()
    assert await f.get_by_role("rowheader").count() == 1


async def test_story_shows_where_a_need_stops(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "story")
    rows = f.locator("button.track")
    await expect(rows.nth(0)).to_contain_text("Complete through validation")
    await expect(rows.nth(1)).to_contain_text("TC.2 failed")
    await expect(rows.nth(2)).to_contain_text("Missing: SR.1.3 has no system requirement")
    await rows.nth(2).click()
    await expect(f.locator("h1:visible")).to_have_text("Story of UN.1.3")
    await f.get_by_role("button", name="Add system requirement").click()
    await expect(f.locator("dialog.sheet[open]")).to_contain_text("SR.1.3")
    await f.locator("dialog.sheet[open]").get_by_role("button", name="Close").click()
    await js.evaluate("history.back()")
    await expect(f.locator("h1:visible")).to_have_text("Story")


async def test_record_a_result(pages):  # noqa: F811
    page, f, _ = await pages(samples.chain, "tests")
    await f.get_by_role("button", name="Record result for TC.2").click()
    box = f.locator("dialog[open]")
    await box.get_by_label("Passed").check()
    await box.get_by_label("Actual result").fill("")
    await box.get_by_role("button", name="Save to draft").click()
    await expect(box.get_by_role("alert")).to_contain_text("Write down what happened")
    await box.get_by_label("Actual result").fill("The summary and the log agree.")
    await box.get_by_role("button", name="Save to draft").click()
    await save(f)
    assert {"Passed", "The summary and the log agree."} <= set(map(str, page.store.E[page.ids["t2"]]["attrs"].values()))
    await go(f, "measures")
    await expect(f.locator("#view")).to_contain_text("2 of 2 tests passed")


async def test_measures_say_where_each_number_stands(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "measures")
    await expect(f.get_by_role("row", name="M.1 Alert time")).to_contain_text("Within limit, short of goal")   # lower is better
    await expect(f.get_by_role("row", name="M.2 Battery life")).to_contain_text("Misses limit")   # higher is better
    await expect(f.locator("#view")).to_contain_text("1 of 4 user needs were validated with users")
    await f.get_by_role("button", name="Show 1 stakeholder requirements that do not have a system requirement").click()
    await expect(f.locator("article")).to_have_count(1)
    await expect(f.locator("article")).to_contain_text("SR.1.3")


async def test_files_and_copies(pages, tmp_path):  # noqa: F811
    def fill(store):
        ids = samples.chain(store)
        ids["odd"] = store.add("Statement", "UN.1.5", '=HYPERLINK("http://x")', "Line one, with \"quotes\".")
        return ids
    page, f, _ = await pages(fill, "documents")
    await f.locator("#pick-file").set_input_files([{"name": "Factory visit.txt", "mimeType": "text/plain", "buffer": b"hello"}, {"name": "sensor.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1"}])
    box = f.locator("dialog.fl[open]")   # the window says what each file is, and the name follows
    for name, title in (("Factory visit.txt", "Factory visit"), ("sensor.pdf", "sensor")):
        await box.get_by_role("group", name=name).get_by_label("What kind of file is it?").select_option("report")
        await box.get_by_role("group", name=name).get_by_label("What does it work out?").fill(title)
    await box.get_by_role("button", name="Upload 2 files").click()
    await expect(f.locator(".drop")).to_contain_text("2 files uploaded. Press \"Preview and save\" to add them to the project.")
    await f.get_by_role("button", name="Open ART.1 Factory visit").click()
    await f.locator("#item-edit").click()
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_role("combobox", name="Evidence for: find").fill("TC.1")
    await page.keyboard.press("Enter")
    await sheet.get_by_role("button", name="Add file").or_(sheet.get_by_role("button", name="Save to draft")).click()
    await save(f)
    s, art = page.store, by_number(page.store)["ART.1"]
    key = next(v for v in art["attrs"].values() if v in s.files)
    assert s.files[key]["name"] == "Factory visit.txt" and linked(s, page.ids["t1"], "sourced by", art["id"]) and linked(s, page.ids["t1"], "references", page.ids["suite"])
    await go(f, "documents")
    async with page.expect_download() as d:
        await f.get_by_role("button", name="Download Factory visit.txt").click()
    await (await d.value).save_as(tmp_path / "back.txt")
    assert (tmp_path / "back.txt").read_bytes() == b"hello"

    async def take(name, n=0):
        line = f.locator(".next-row").filter(has=f.get_by_role("heading", name=name))
        async with page.expect_download() as d:
            await line.get_by_role("button", name="Download").click()
            if "backup" not in name:
                await line.get_by_role("button", name="CSV").click()
        path = tmp_path / f"{n}"
        await (await d.value).save_as(path)
        return path.read_bytes().decode("utf-8-sig")
    table = list(csv.reader((await take("Traceability table")).splitlines()))
    first = next(r for r in table if r[0].startswith("UN.1.1 ") and "SYS.1.1" in r[2])
    assert first[1].startswith("SR.1.1") and first[3].startswith("F.1") and first[6].startswith("TC.1") and first[7] == "Passed" and first[8].endswith("Passed")
    items = {r[0]: r for r in csv.reader((await take("All items")).splitlines())}
    assert items["UN.1.5"][1].startswith("'=HYPERLINK") and items["UN.1.5"][2] == 'Line one, with "quotes".'
    assert len(json.loads(await take("JSON backup"))["items"]) == len(s.E)


async def test_the_printed_report(pages):  # noqa: F811
    def fill(store):
        ids = samples.chain(store)
        ids["ts"] = store.add("Artifact", "TS.3", "Sensor", labels=["Trade Study"])
        store.E[ids["ts"]]["description"] = '<p onclick="x()">Which one?</p><script>window.bad = 1</script><img src=x onerror="window.bad = 1"><table><tr><td>Cost</td></tr></table>'
        return ids
    page, f, js = await pages(fill, "documents")
    await js.evaluate("window.print = () => { window.printed = true; }")
    await f.get_by_role("button", name="Print project report").click()
    html = await js.evaluate("document.getElementById('print').innerHTML")
    assert await js.evaluate("window.printed && !window.bad")
    assert "<td>Cost</td>" in html and "onclick" not in html and "<img" not in html and "script" not in html
    assert "The system shall alert the supervisor within 5 seconds" in html and "Late alerts when Wi-Fi drops" in html
    await page.emulate_media(media="print")
    assert await js.evaluate("getComputedStyle(document.getElementById('work')).display") == "none"


async def test_the_paper_itself(pages, tmp_path):  # noqa: F811
    """What a printer would get. The report is taken out of its frame first, because a browser without a window prints only the outer page."""
    page, f, js = await pages(samples.chain, "documents")
    await js.evaluate("window.print = () => {}")
    await f.get_by_role("button", name="Print project report").click()
    out = await js.evaluate("document.getElementById('print').outerHTML")
    paper = await page.context.new_page()
    await paper.goto(js.url.split("?")[0].split("#")[0])
    await paper.evaluate("html => { const t = document.createElement('template'); t.innerHTML = html; document.body.append(t.content); }", out)
    pdf = tmp_path / "report.pdf"
    pdf.write_bytes(await paper.pdf(prefer_css_page_size=True, format="A4"))
    if to := os.environ.get("KEEP_PRINT"):   # to look at it
        shutil.copyfile(pdf, to)
    if not shutil.which("pdftotext"):
        pytest.skip("pdftotext is not installed")
    text = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    assert "The system shall alert the supervisor" in text and "Late alerts when Wi-Fi drops" in text
    assert "Preview and save" not in text and "Project overview" not in text   # none of the screen around it


async def test_labels_and_menus_do_not_trip_over_each_other(pages):  # noqa: F811
    """The label beside an icon opens on focus, and a menu that opens or closes moves the focus. A page error fails this test (project_pages.py)."""
    page, f, js = await pages(samples.chain, "documents")
    await js.evaluate("window.print = () => {}")
    for _ in range(6):
        await go(f, "documents")
        await f.get_by_role("button", name="Print project report").click()
        await go(f, "needs")
        await f.get_by_role("button", name="Download", exact=True).click()
        await page.keyboard.press("Escape")
        await go(f, "requirements")
        await f.get_by_role("button", name="Add from a file", exact=True).click()
        await f.get_by_role("button", name="Get the Word template", exact=True).click()
    await expect(f.locator("#ov-status")).to_have_text("File saved to your downloads.")
    await go(f, "documents")
    await js.wait_for_function("document.activeElement === document.querySelector('#view h1')")   # a page that opens takes the focus first
    await f.get_by_role("button", name="Print project report").focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await expect(f.locator("#tip")).to_have_text("Print")   # and the label still comes with the keyboard
    await expect(f.locator("#tip")).to_be_visible()


async def test_an_account_that_can_only_read(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "needs")
    await f.locator("#add").click()
    await f.locator("dialog.sheet[open]").get_by_label("What do they need?").fill("Nurses need to see which bed is free.")
    await f.locator("dialog.sheet[open]").get_by_role("button", name="Add user need").click()

    async def refuse(route):
        await (route.continue_() if route.request.method == "GET" else route.fulfill(status=403, body="{}"))
    await page.route("**/api/v4/**", refuse)
    await f.locator("#save").click()
    await f.get_by_role("button", name="Save to Innoslate").click()
    said = f.locator("dialog[open] [role=status]")
    await expect(said).to_contain_text("can read this project but not change it, so nothing was saved. Your draft is still here.")
    await expect(said).not_to_contain_text("expired")
    assert await js.evaluate("Draft.size()") == 1 and not page.store.posts


async def test_any_class_and_comments(pages):  # noqa: F811
    def fill(store):
        ids = samples.chain(store)
        store.comments = [{"id": 700, "entityId": ids["r1"], "resolved": False, "createdBy": "teacher", "created": 1_780_000_000_000, "description": "<p>Where does 5 seconds come from?</p>"}]
        return ids
    page, f, _ = await pages(fill, "all")
    await f.locator("#addclass").select_option(label="Physical")
    sheet = f.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("Hall 2")
    await sheet.get_by_role("button", name="Add physical").click()
    await save(f)
    assert any(e["name"] == "Hall 2" and e["classId"] == page.store.class_id["Physical"] for e in page.store.E.values())
    await go(f, "overview")
    await f.get_by_role("button", name="Reply to comment on SR.1.1").click()
    talk = f.locator("#item-comments")
    await expect(talk.get_by_label("Your reply")).to_be_focused()
    await page.keyboard.type("From the interview.")
    await talk.get_by_role("button", name="Post reply").click()
    await expect(talk).to_contain_text("From the interview.")
    await talk.get_by_role("button", name="Resolve").first.click()
    await expect(talk).to_contain_text("resolved")
    assert page.store.comments[0]["resolved"]


async def test_add_several_and_a_new_kind_of_document(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "functions")
    box = f.locator("dialog.several[open]")
    await f.get_by_role("button", name="Add several").click()
    await box.get_by_label("Functions").fill("1. Sound the horn: Loud enough to hear at 20 m.\n- Call the supervisor\n\nSend an alert\nLog the stop\tWith the time it happened\nlog the stop")
    await expect(box.locator("li")).to_have_count(3)
    await expect(box).to_contain_text("2 lines left out because they are already here.")   # one is in the project, one was pasted twice
    await box.get_by_role("button", name="Add 3 functions").click()
    await expect(f.locator("#bar")).to_contain_text("3 functions in draft")
    await save(f)
    made = {e["name"]: e for e in page.store.E.values() if e["name"] in ("Sound the horn", "Call the supervisor", "Log the stop")}
    assert len(made) == 3 and made["Log the stop"]["description"] == "<p>With the time it happened</p>"
    assert len({e["number"] for e in made.values()}) == 3 and all(e["number"].startswith("F.") for e in made.values())

    # requirements for a subsystem go in a document of their own
    await go(f, "system")
    await f.get_by_role("button", name="Add several").click()
    await box.get_by_label("Document").select_option(label="New document: SUBSYS.1 Subsystem Requirements Document")
    await box.get_by_label("System requirements").fill("The sensor shall send one reading each second.\nThe sensor shall run for 30 days on one battery.")
    await box.get_by_role("button", name="Add 2 system requirements").click()
    await save(f)
    n = by_number(page.store)
    assert n["SUBSYS.1"]["name"] == "Subsystem Requirements Document" and linked(page.store, n["SUBSYS.1.2"]["id"], "sourced by", n["SUBSYS.1"]["id"])
    await go(f, "subsystem")
    await expect(f.locator(f"[data-id='{n['SUBSYS.1.1']['id']}']")).to_be_visible()


async def test_a_requirement_under_another_follows_it(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "requirements")
    sheet, over = f.locator("dialog.sheet[open]"), page.ids["r1"]
    await f.locator(f"[data-id='{over}'] button.open").first.click()
    await f.locator("#item-add").get_by_role("button", name="Add requirement under it").click()
    await sheet.locator("textarea").first.fill("The sensor shall take 100 readings each second.")
    await sheet.get_by_role("button", name="Add stakeholder requirement", exact=True).click()
    await save(f)
    new = by_number(page.store)["SR.1.1.1"]
    assert linked(page.store, new["id"], "decomposes", over)
    assert [r["relationId"] for r in new["rels"]] == [page.store.rel["decomposes"]]   # not in the document a second time
    await expect(f.locator(f"[data-id='{new['id']}']")).to_be_visible()


async def test_innoslate_screens_open_the_right_place(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "screens")
    org, pid = re.search(r"/([^/]+)/p/(\d+)", page.url).groups()
    await f.get_by_role("button", name="Open Innoslate: Branch the project").click()
    await page.wait_for_url(f"**/{org}/version-control/{pid}")
    await page.goto(page.url.replace(f"version-control/{pid}", f"p/{pid}/dashboard"))
    page, f, js = await pages.again("screens")
    await f.get_by_role("button", name="Open Innoslate: Save a baseline").click()
    await page.wait_for_url(f"**/{org}/p/{pid}/documents")
    await expect(page.get_by_role("region", name="Project overview")).to_contain_text('choose "More", then "Baseline"')   # what to do there, where it has to be done
    await page.get_by_role("button", name="Back to the dashboard").click()
    await f.get_by_role("button", name="Go to Diagrams: Simulate a process").click()
    await expect(f.get_by_role("heading", name="Diagrams", level=1)).to_be_visible()
    await expect(f.get_by_text("Rollup")).to_have_count(0)


async def test_every_page_fits_and_opens_fast(pages):  # noqa: F811
    page, f, js = await pages(samples.big, "overview")
    names = await js.evaluate(EVERY)
    assert len(names) == 53 and {'flows', 'connections'} <= set(names)   # both are a tab now
    for width in (1360, 800, 390):
        await page.set_viewport_size({"width": width, "height": 860})
        for name in names:
            ms = await js.evaluate(f"n => {{ const t = performance.now(); ({GO})(n); document.body.offsetHeight; return performance.now() - t; }}", name)
            assert await js.evaluate(FITS), f"{name} is wider than {width}"
            assert ms < 700, f"{name} took {ms:.0f} ms"
    await js.evaluate(GO, "matrix")
    assert await f.get_by_role("gridcell").count() < 900   # 983 by 200, and only the squares in view exist


async def test_an_empty_project_teaches_the_path(pages):  # noqa: F811
    page, f, js = await pages(samples.empty, "overview")
    await expect(f.locator("#view")).to_contain_text("This project is empty. Start with one user need.")
    await expect(f.locator(".path li")).to_have_count(8)
    # every link the pages offer is one Innoslate's schema has
    assert await js.evaluate("""connector.model().then(({ schema: S }) => Chain.LINKS.filter(([a, b, r]) =>
        !S.allowed(S.classId(Chain.KINDS[a].cls), S.classId(Chain.KINDS[b].cls)).includes(S.relation(r).id)))""") == []
    await f.locator("#start").click()
    await f.locator("dialog.sheet[open]").get_by_label("What do they need?").fill("Nurses need to see which bed is free.")
    await f.locator("dialog.sheet[open]").get_by_role("button", name="Add user need").click()
    await save(f)
    need = by_number(page.store)["UN.1.1"]
    assert linked(page.store, need["id"], "sourced by", by_number(page.store)["UN.1"]["id"])


def luminance(c):
    v = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    v = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]


def test_colours_can_be_read_in_both_themes():
    css = (Path(__file__).parent.parent / "src/innoslate_mcp/demo/page.html").read_text(encoding="utf-8")
    for block in re.findall(r":root(?::target)? \{(.*?)\n\}", css, re.S)[:2]:
        c = dict(re.findall(r"--([\w-]+): (#[0-9a-f]{6});", block))
        for back in ("ground", "side", "sheet", "raised", "well", "control", "hover"):
            for ink, need in (("ink", 7), ("quiet", 4.5), ("thread", 4.5), ("good", 4.5), ("warn", 4.5), ("bad", 4.5), ("field", 3)):
                a, b = sorted((luminance(c[ink]), luminance(c[back])), reverse=True)
                assert (a + .05) / (b + .05) >= need, f"{ink} on {back}"
        a, b = sorted((luminance(c["on-thread"]), luminance(c["fill"])), reverse=True)
        assert (a + .05) / (b + .05) >= 4.5


async def test_nothing_says_null(pages):  # noqa: F811
    """A test with no expected result, and a draft opened again later: both have a part that is left out."""
    def fill(store):
        ids = samples.chain(store)
        ids["bare"] = store.add("Test Case", "TC.9", "Bare run")
        return ids
    page, f, js = await pages(fill, "tests")
    await js.evaluate("id => window.Draft.edit({ id }, { name: 'Bare run again' })", page.ids["bare"])
    await page.reload()
    _, f, js = await pages.again("tests")
    await expect(f.locator("#bar")).to_contain_text("1 change in draft")
    await f.locator("#view-list").click()
    await f.locator(f".tr[data-id='{page.ids['bare']}']").get_by_role("button", name="Record result").click()
    for part in ("#bar", "dialog[open]"):
        assert "null" not in await f.locator(part).inner_text()


async def test_a_pick_leaves_the_fields_below_free(pages):  # noqa: F811
    """After a pick the field waits for another one. Its list only opens again when somebody asks for it."""
    page, frame, _ = await pages(samples.chain, "risks")
    await frame.locator("#view").get_by_role("button", name="Add risk", exact=True).first.click()
    sheet = frame.locator("dialog.sheet[open]")
    find = sheet.get_by_role("combobox").first
    await find.click()
    await expect(sheet.locator(".pick-list:not([hidden])")).to_have_count(1)
    await sheet.get_by_role("option").first.click()
    find = sheet.get_by_role("combobox").first
    await expect(find).to_be_focused()
    await expect(sheet.locator(".pick-list:not([hidden])")).to_have_count(0)
    await page.keyboard.type("C")
    await expect(sheet.locator(".pick-list:not([hidden])")).to_have_count(1)


async def test_the_kind_of_an_item_is_said_once(pages):  # noqa: F811
    _, frame, _ = await pages(samples.chain, "all")
    said = [t.lower().split(", ") for t in await frame.locator("#view .rows p.small.quiet").all_inner_texts()]
    assert len(said) > 5 and not [t for t in said if len(set(t)) != len(t)], said
