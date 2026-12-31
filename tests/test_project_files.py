"""Files: copies to hand in, templates filled in by a student, and reading them back."""
from __future__ import annotations

import base64
import io
import shutil
import subprocess
import zipfile

import docx
import openpyxl
import pytest
from page_list import go
from project_pages import pages, save  # noqa: F401  the fixture
from samples import chain, empty

APP = """async () => { const m = await connector.model({}), g = Graph.build(m.items, m.schema); window.APP = { ctx: { g, S: m.schema, items: m.items, project: m.project } }; }"""
READ = """async ([data, name]) => { try { return await Office.read(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], name), window.APP); } catch (e) { return { say: e.told ? e.message : 'RAW ' + e.stack }; } }"""


async def download(page, click) -> tuple[str, bytes]:
    async with page.expect_download() as got:
        await click()
    d = await got.value
    with open(await d.path(), "rb") as f:
        return d.suggested_filename, f.read()


def pick(frame, menu: str, choice: str):
    """Opens one of the two menus at the top of a stage page and presses a line in it."""
    async def click():
        await frame.get_by_role("button", name=menu, exact=True).click()
        await frame.get_by_role("button", name=choice, exact=True).click()
    return click


async def upload(frame, name: str, data: bytes) -> None:
    await pick(frame, "Add from a file", "Upload a filled-in file")()
    await frame.locator("input[type=file]").set_input_files({"name": name, "mimeType": "", "buffer": data})


def item(page, number: str) -> dict:
    return next(e for e in page.store.E.values() if e["number"] == number)


def word(rows: list[list[str]], start=None) -> bytes:
    """A Word file with one table, or a filled-in template when start is one."""
    d = docx.Document(io.BytesIO(start)) if start else docx.Document()
    table = next(t for t in d.tables if t.cell(0, 0).text == "Number") if start else d.add_table(0, len(rows[0]))
    for i, row in enumerate(rows, 2 if start else 0):
        cells = (table.rows[i] if i < len(table.rows) else table.add_row()).cells
        for cell, text in zip(cells, row):
            cell.text = text
    out = io.BytesIO()
    d.save(out)
    return out.getvalue()


def excel(rows: list[list], merge: str = "") -> bytes:
    book, out = openpyxl.Workbook(), io.BytesIO()
    for row in rows:
        book.active.append(row)
    if merge:
        book.active.merge_cells(merge)
    book.save(out)
    return out.getvalue()


async def test_a_list_downloads_as_word_excel_pdf_and_csv(pages):
    page, frame, inner = await pages(chain, "requirements")
    name, data = await download(page, pick(frame, "Download", "Word"))
    d = docx.Document(io.BytesIO(data))
    assert name == "Stakeholder requirements.docx" and d.paragraphs[0].style.name == "Title"
    cells = [[c.text for c in r.cells] for r in d.tables[0].rows]
    assert cells[0][:4] == ["Number", "Stakeholder requirement", "Comes from", "Goes to"] and len(cells) == 4
    assert cells[1][0] == "SR.1.1" and cells[1][2] == "UN.1.1" and cells[1][3] == "SYS.1.1, SYS.1.2, VR.1.1" and "Draft" in cells[1]
    assert "w:tblHeader" in d.tables[0].rows[0]._tr.xml and "PAGE" in d.sections[0].footer._element.xml

    _, data = await download(page, pick(frame, "Download", "Excel"))
    sheet = openpyxl.load_workbook(io.BytesIO(data)).worksheets[0]
    assert sheet.freeze_panes == "A2" and sheet["A1"].font.bold and sheet["B2"].alignment.wrap_text and sheet["A2"].value == "SR.1.1"

    _, data = await download(page, pick(frame, "Download", "PDF"))
    assert data[:5] == b"%PDF-" and len(data) > 5000
    _, data = await download(page, pick(frame, "Download", "CSV"))
    assert data.decode("utf-8-sig").splitlines()[1].startswith("SR.1.1,The system shall alert") and "What it says" not in data.decode("utf-8-sig")
    # nothing is dropped without a word
    assert await inner.evaluate("Office.save('pdf', { name: 'Signs', project: '', sections: [{ text: '\u2264 \u00b1 \u00b5 \u00b0 \u0645\u0634\u06cc\u0646' }] })") == ""
    assert "\u6a5f" in await inner.evaluate("Office.save('pdf', { name: 'Signs', project: '', sections: [{ text: '\u6a5f' }] })")


async def test_a_word_template_comes_back_as_items_with_their_links(pages):
    page, frame, inner = await pages(chain, "requirements")
    name, template = await download(page, pick(frame, "Add from a file", "Get the Word template"))
    assert name == "Stakeholder requirements template.docx"
    assert "Status" not in zipfile.ZipFile(io.BytesIO(template)).read("word/document.xml").decode()   # the standard asks for none. A file that has the column is still read, see the edited copy below
    filled = word([["", "The system shall sound a horn within 2 seconds.", "UN.1.1", "Performance Requirement", "From the interview"],
                   ["SR.1.9", "The system shall work in \u201cnight\u201d mode.", "un 1.2 and 1.3", "", ""],
                   ["", "The system shall show the volume.", "SR.1.9", "", ""],
                   ["SR.1.1", "The system shall print a log.", "UN.9.9", "", ""],
                   ["", "The system shall record who confirmed each alert.", "UN.1.3", "", ""]], template)
    await upload(frame, "ours.docx", filled)
    await frame.get_by_role("heading", name="5 stakeholder requirements in ours.docx").wait_for()
    rows = frame.locator(".of-rows > li")
    # a number that is taken: the item can change, or the row can be a new one, and the student has to say which
    assert await frame.get_by_role("button", name="Add 3 to draft").is_disabled()
    await rows.nth(3).get_by_label("Add as a new one").check()
    assert await rows.nth(3).get_by_text("UN.9.9 isn't in this project.").count() and await rows.nth(3).get_by_text("SR.1.1 is already taken").count()
    # what the project has already is out of the way
    await frame.get_by_text("1 row left out, because it is already in the project").click()
    await frame.locator(".of-same li").get_by_text("Already in the project as SR.1.3.").wait_for()
    assert not await frame.locator(".of-same li [type=checkbox]").is_checked()
    assert await inner.evaluate("Draft.size()") == 0   # nothing changes before the button
    source = rows.nth(3).get_by_label("Comes from")
    await source.fill("UN 1.4")
    await source.press("Tab")
    assert await rows.nth(3).get_by_text("UN.1.4 Small screens").count()

    await frame.get_by_role("button", name="Add 4 to draft").click()
    assert await inner.evaluate("Draft.size()") > 4
    await frame.get_by_role("button", name="Undo", exact=True).click()   # the whole file in one step
    assert await inner.evaluate("Draft.size()") == 0

    await upload(frame, "ours.docx", filled)
    await frame.get_by_role("button", name="Add 3 to draft").wait_for()   # the file is read again, and the choice is open again
    await rows.nth(3).get_by_label("Add as a new one").check()
    await frame.get_by_role("button", name="Add 4 to draft").click()
    await save(frame)
    ids, horn, night = page.ids, item(page, "SR.1.4"), item(page, "SR.1.9")
    targets = lambda e: {r["targetId"] for r in e["rels"]}
    assert "sound a horn" in horn["description"] and {ids["n1"], ids["sr"]} <= targets(horn) and "From the interview" in horn["attrs"].values() and len(horn["labelIds"]) == 1
    assert {ids["n2"], ids["n3"]} <= targets(night) and "\u201cnight\u201d" in night["description"]
    assert night["id"] in targets(item(page, "SR.1.9.1"))   # a requirement that comes from another one is a part of it
    assert horn["id"] in targets(page.store.E[ids["n1"]])    # the need knows about it too


async def test_a_downloaded_list_comes_back_without_its_last_sheet(pages):
    """The copy of a list ends with a sheet about the file itself. Its lines are not items."""
    page, frame, inner = await pages(chain, "requirements")
    name, data = await download(page, pick(frame, "Download", "Excel"))
    book = openpyxl.load_workbook(io.BytesIO(data))
    assert book.sheetnames[-1] == "About this file"
    book.worksheets[0]["B2"] = "The system shall alert the supervisor within 4 seconds."
    book.worksheets[0].append(["", "The system shall keep each alert for 30 days.", "UN.1.1"])
    out = io.BytesIO()
    book.save(out)
    await upload(frame, name, out.getvalue())
    rows = frame.locator(".of-body > .of-rows > li")
    await rows.first.wait_for()
    texts = await rows.all_inner_texts()
    assert len(texts) == 2 and all(f"The system shall {s}" in t for s, t in zip(["alert the supervisor", "keep each alert"], texts)), texts   # the one that changed, and the new one
    assert await frame.get_by_text("2 rows left out, because they are already in the project").count()
    # the same through the reader alone, for a list that was filtered first and says so on that sheet
    await inner.evaluate(APP)
    book["About this file"].append(["Section", "Text"])
    book["About this file"].append(["Shown", "Only the ones that say alert"])
    out = io.BytesIO()
    book.save(out)
    got = await inner.evaluate(READ, [base64.b64encode(out.getvalue()).decode(), name])
    assert "Only the ones" not in str(got) and "Shown" not in str(got)


async def test_every_template_reads_back_what_was_written(pages):
    _, _, inner = await pages(chain, "requirements")
    await inner.evaluate(APP)
    await inner.evaluate("() => { Kit.download = (name, bytes) => { window.got = btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')); }; }")
    for kind in await inner.evaluate("Office.TEMPLATES"):
        await inner.evaluate("kind => Office.template(kind, 'xlsx', window.APP)", kind)
        book = openpyxl.load_workbook(io.BytesIO(base64.b64decode(await inner.evaluate("window.got"))))
        sheet = book.worksheets[0]
        top = next(r[0].row for r in sheet.iter_rows() if r[0].value == "Number")
        assert sheet.cell(top + 1, 1).value == "Example"
        for i, cell in enumerate(sheet[top + 1][1:], 2):   # the example again, as the student's own row
            sheet.cell(top + 2, i, f"{cell.value} Ours." if i == 2 else cell.value)
        out = io.BytesIO()
        book.save(out)
        r = await inner.evaluate(READ, [base64.b64encode(out.getvalue()).decode(), "filled.xlsx"])
        assert (r.get("kind"), r.get("sure"), r.get("problems"), len(r.get("rows", []))) == (kind, True, [], 1), (kind, r)
        assert kind == "notes" or r["rows"][0]["from"], kind


async def test_files_that_were_never_a_template(pages):
    _, _, inner = await pages(chain, "requirements")
    await inner.evaluate(APP)

    async def read(name, data):
        r = await inner.evaluate(READ, [base64.b64encode(data).decode(), name])
        return r["kind"], [(x["number"], x["name"], x["text"], x["from"]) for x in r["rows"]], r["problems"]

    # other headings in another order, a column of our own, and rows that are only counted
    kind, rows, problems = await read("plan.xlsx", excel([["Owner", "Status", "Steps for the test", "Test name", "Verifies", "ID"], ["Ali", "Failed", "Press it and wait.", "Button", "SR.1.1", 1], [None] * 6, ["Sara", None, "Look at it from the door.", "Lamp", "SYS-1-2\nSYS 1.1", 2]]))
    assert kind == "tests" and rows == [("", "Button", "Press it and wait.", ["SR.1.1"]), ("", "Lamp", "Look at it from the door.", ["SYS.1.2", "SYS.1.1"])]
    assert any("Owner" in p for p in problems)
    # one source merged over two rows, under a title
    kind, rows, _ = await read("merged.xlsx", excel([["Our requirements"], [], ["User need", "Req ID", "Requirement"], ["UN.1.1", "SR.2.1", "The system shall A."], [None, "SR.2.2", "The system shall B."]], "A4:A5"))
    assert kind == "requirements" and [r[3] for r in rows] == [["UN.1.1"], ["UN.1.1"]] and rows[1][0] == "SR.2.2"
    # a table with no headings, and a list with no table
    kind, rows, _ = await read("table.docx", word([["SR.5.1", "The system shall X.", "UN.1.1"], ["SR.5.2", "The system shall Y.", "UN.1.2, UN.1.3"]]))
    assert kind == "requirements" and rows[1] == ("SR.5.2", "", "The system shall Y.", ["UN.1.2", "UN.1.3"])
    d, out = docx.Document(), io.BytesIO()
    d.add_heading("User needs", 1)
    for text in ("I need to hear the horn.", "UN.1.7: I need to mute it."):
        d.add_paragraph(text, style="List Bullet")
    d.save(out)
    kind, rows, _ = await read("list.docx", out.getvalue())
    assert kind == "needs" and rows == [("", "", "I need to hear the horn.", []), ("UN.1.7", "", "I need to mute it.", [])]
    # CSV as Excel saves it in Europe, and as an old Windows program does
    assert (await read("a.csv", 'Nr;User need\nUN.1.9;"I need a ""loud"" horn"\n'.encode()))[1] == [("UN.1.9", "", 'I need a "loud" horn', [])]
    # a template that was saved as CSV still says what it is
    r = await inner.evaluate(READ, [base64.b64encode(b'"Template: user needs, version 1. Leave this line here.",,\nNumber,What do they need?,Comes from\n,I need a horn.,\n').decode(), "c.csv"])
    assert (r["kind"], r["sure"], len(r["rows"])) == ("needs", True, 1)
    assert (await read("b.csv", "Number,Need\n,I need light at 5 \u00b0C\n".encode("cp1252")))[1][0][2] == "I need light at 5 \u00b0C"


async def test_a_file_that_cannot_be_read_says_what_to_do(pages):
    page, frame, inner = await pages(empty, "needs")
    good, old = word([["Number", "Need"], ["", "I need a horn."]]), bytes.fromhex("d0cf11e0a1b11ae1") + b"\0" * 600
    await pick(frame, "Add from a file", "Upload a filled-in file")()
    for name, data, words in [("old.doc", old, "Save it as"), ("locked.xlsx", old + "EncryptedPackage".encode("utf-16le"), "password"), ("half.docx", good[: len(good) // 2], "damaged"),
                              ("none.docx", b"", "empty"), ("big.docx", b"PK\3\4" + b"\0" * 10_500_000, "10 MB"), ("photo.png", b"\x89PNG", "isn't a Word, Excel or CSV file")]:
        await frame.locator("input[type=file]").set_input_files({"name": name, "mimeType": "", "buffer": data})
        alert = frame.locator("dialog.of-upload [role=alert]").filter(has_text=words)
        await alert.wait_for()
        assert name in await alert.inner_text()
    # after all that, a good file still works, and in an empty project it gets a document of its own
    await frame.locator("input[type=file]").set_input_files({"name": "good.docx", "mimeType": "", "buffer": good})
    await frame.get_by_role("button", name="Add 1 to draft").click()
    await save(frame)
    assert item(page, "UN.1.1")["name"] and "I need a horn." in item(page, "UN.1.1")["description"] and item(page, "UN.1")["id"] in {r["targetId"] for r in item(page, "UN.1.1")["rels"]}


async def test_a_template_from_a_newer_version_is_read_with_a_warning(pages):
    page, frame, inner = await pages(chain, "needs")
    _, template = await download(page, pick(frame, "Add from a file", "Get the Word template"))
    old, out = zipfile.ZipFile(io.BytesIO(word([["", "I need a horn.", ""]], template))), io.BytesIO()
    with zipfile.ZipFile(out, "w") as new:
        for n in old.namelist():
            new.writestr(n, old.read(n).replace(b"needs/1", b"needs/9") if n == "docProps/custom.xml" else old.read(n))
    await upload(frame, "newer.docx", out.getvalue())
    await frame.get_by_text("newer version of the extension").wait_for()
    assert await frame.get_by_role("button", name="Add 1 to draft").is_enabled()


async def test_every_page_with_a_download_offers_all_the_formats(pages):
    page, f, js = await pages(chain, "matrix")
    start = {"Word": b"PK", "PDF": b"%PDF", "Excel": b"PK"}
    for place, label in (("matrix", "Download"), ("measures", "Download"), ("check", "Download"), ("handin", "Download Stakeholder requirements"),
                         ("documents", "Download SR.1 Stakeholder Requirements Document"), ("documents", "Download project report"), ("risks", "Download")):
        await go(f, place)
        button = f.locator("#view").get_by_role("button", name=label, exact=True).first
        for kind, first in start.items():
            await button.click()
            async with page.expect_download() as got:
                await button.locator("xpath=..").get_by_role("button", name=kind, exact=True).click()
            data = (await (await got.value).path()).read_bytes()
            assert data.startswith(first) and len(data) > 1500, (place, label, kind)
            if kind == "Word" and "SR.1" in label:
                words = zipfile.ZipFile(io.BytesIO(data)).read("word/document.xml").decode()
                table, rest = words.split("What the numbers stand for", 1)
                assert "alert the supervisor within 5 seconds" in table and "detect a machine stop within 2 seconds" not in table and "detect a machine stop within 2 seconds" in rest, "only what is in that document, and then what its numbers mean"


async def test_a_copy_that_was_edited_changes_what_is_here(pages):
    """Download, edit, upload again: what is the same is left out, what is new is added, and what changed is asked about."""
    page, frame, inner = await pages(chain, "requirements")
    ids, posts = page.ids, len(page.store.posts)
    name, data = await download(page, pick(frame, "Download", "Excel"))
    book = openpyxl.load_workbook(io.BytesIO(data))
    sheet = book.worksheets[0]
    head = [c.value for c in sheet[1]]
    at = {h: head.index(h) + 1 for h in ("What shall the system do?", "Comes from", "Status")}
    sheet.cell(2, at["What shall the system do?"], "The system shall alert the supervisor within 4 seconds of a machine stopping.")
    sheet.cell(2, at["Status"]).value = None   # an empty cell takes nothing away
    sheet.cell(3, at["Comes from"], "UN.1.4")
    sheet.delete_rows(4)   # neither does a row that is gone
    sheet.append(["", "The system shall keep each alert for 30 days.", "UN.1.1"])
    out = io.BytesIO()
    book.save(out)
    await upload(frame, name, out.getvalue())
    window = frame.locator("dialog.of-upload")
    rows = window.locator(".of-body > .of-rows > li")
    await rows.first.wait_for()
    assert await rows.count() == 3 and not await window.get_by_label("What are these?").count()   # the copy says what it is
    assert "SR.1.1 says now: The system shall alert the supervisor within 5 seconds" in await rows.nth(0).inner_text() and await rows.nth(0).locator("del").all_inner_texts() == ["5"]
    assert "Comes from: UN.1.2 to UN.1.4" in await rows.nth(1).inner_text()
    assert await window.get_by_text("SR.1.3 is in the project but missing from this file. Uploads never delete, so nothing happens to it.").count()
    assert await window.get_by_role("button", name="Add 1 to draft").is_disabled()   # not before both are answered
    await window.get_by_role("button", name="Change all 2").click()
    assert await rows.nth(0).get_by_text('It\'s still called "Alert within 5 seconds".').count()
    await rows.nth(0).get_by_label("Leave it out").check()
    await window.get_by_role("button", name="Add 1 and change 1 in draft").wait_for()
    await rows.nth(0).get_by_label("Change SR.1.1").check()
    await window.get_by_role("button", name="Add 1 and change 2 in draft").click()
    assert len(page.store.posts) == posts and len(page.store.E) == len(ids)
    await save(frame)
    targets = lambda e: {r["targetId"] for r in e["rels"]}   # noqa: E731
    one, two, three, four = page.store.E[ids["r1"]], page.store.E[ids["r2"]], page.store.E[ids["r3"]], item(page, "SR.1.4")
    assert "within 4 seconds" in one["description"] and "Draft" in one["attrs"].values() and one["name"] == "Alert within 5 seconds" and one["number"] == "SR.1.1"
    assert ids["n4"] in targets(two) and ids["n2"] not in targets(two) and ids["s3"] in targets(two) and ids["r2"] not in targets(page.store.E[ids["n2"]])
    assert "record who confirmed" in three["description"] and "30 days" in four["description"] and ids["sr"] in targets(four)
    assert len(page.store.E) == len(ids) + 1

    # the same file once more: nothing is left to do but the one that was changed back
    _, again = await download(page, pick(frame, "Download", "Excel"))
    await upload(frame, name, again)
    await window.get_by_role("heading", name=f"Nothing is new in {name}").wait_for()
    assert await window.get_by_text("All 4 rows are already in the project, word for word.").count() and await window.get_by_role("button", name="Add 0 to draft").is_disabled()


async def test_a_copy_of_every_kind_comes_back_unchanged(pages):
    """What this page writes, it reads as the same thing, in all three formats and for every kind. Otherwise a student is asked about changes nobody made."""
    def fill(store):
        ids = chain(store)
        ids["odd"] = store.add("Statement", "UN.1.5", "", "Say \u201cstop\u201d, then wait: 5 \u00b0C \u2013 not more.\nNext line.", links=[("sourced by", ids["un"])])
        ids["minus"] = store.add("Statement", "UN.1.6", "Cold start", "-5 degrees is the lowest.", links=[("sourced by", ids["un"])])
        ids["io"] = store.add("Input/Output", "IO.1", "Vibration", "One reading.", links=[("generated by", ids["f1"]), ("received by", ids["f2"])])
        return ids
    page, frame, inner = await pages(fill, "requirements")
    await inner.evaluate(APP)
    await inner.evaluate("() => { Kit.download = (name, bytes) => { window.got = btoa(typeof bytes === 'string' ? unescape(encodeURIComponent(bytes)) : Array.from(bytes, b => String.fromCharCode(b)).join('')); }; }")
    for kind in ("needs", "requirements", "system", "functions", "parts", "checks", "tests", "validation", "connections", "flows", "risks", "issues", "measures"):
        for format in ("docx", "xlsx", "csv"):
            await inner.evaluate("([k, f]) => Office.save(f, Office.listDoc(APP, k, APP.ctx.g.lists[k], { reader: Office.forReader(f) }))", [kind, format])
            data = base64.b64decode(await inner.evaluate("window.got"))
            await inner.evaluate("k => dispatchEvent(new PopStateEvent('popstate', { state: { view: 'requirements', params: {} } }))", kind)
            await upload(frame, f"copy.{format}", data)
            window = frame.locator("dialog.of-upload[open]")
            await window.get_by_role("button", name="Choose another file").wait_for()
            if format == "csv" and await window.get_by_label("What are these?").count():
                await window.get_by_label("What are these?").select_option(kind)
            assert await window.get_by_role("heading", name="Nothing is new in").count(), (kind, format, await window.inner_text())
            assert "could not be read" not in await window.inner_text(), (kind, format, await window.inner_text())
            await window.get_by_role("button", name="Cancel").click()


@pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice is not installed")
async def test_a_copy_saved_by_another_office_program(pages, tmp_path):
    """Another program writes the same table in its own way: shared texts, no stamp, other widths. The rows still mean the same."""
    page, frame, inner = await pages(chain, "requirements")
    for kind, format, asks in (("Word", "docx", 0), ("Excel", "xlsx", 1)):
        name, data = await download(page, pick(frame, "Download", kind))
        if asks:
            book, out = openpyxl.load_workbook(io.BytesIO(data)), io.BytesIO()
            book.worksheets[0]["B2"] = "The system shall alert the supervisor within 4 seconds of a machine stopping."
            book.worksheets[0].append(["", "The system shall keep each alert for 30 days.", "UN.1.1"])
            book.save(out)
            data = out.getvalue()
        (tmp_path / f"in.{format}").write_bytes(data)
        subprocess.run(["soffice", f"-env:UserInstallation=file://{tmp_path}/office", "--headless", "--convert-to", format, "--outdir", str(tmp_path / "out"), str(tmp_path / f"in.{format}")], check=True, capture_output=True, timeout=60)
        await upload(frame, name, (tmp_path / "out" / f"in.{format}").read_bytes())
        window = frame.locator("dialog.of-upload[open]")
        await window.get_by_role("button", name="Choose another file").wait_for()
        assert await window.locator(".of-body > .of-rows > li").count() == 2 * asks, (kind, await window.inner_text())
        assert await window.locator(".of-asks").count() == asks and "could not be read" not in await window.inner_text()
        await window.get_by_role("button", name="Cancel").click()
