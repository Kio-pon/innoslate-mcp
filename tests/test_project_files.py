"""Files: copies to hand in, templates filled in by a student, and reading them back."""
from __future__ import annotations

import base64
import io
import zipfile

import docx
import openpyxl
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
    assert cells[0][:3] == ["Number", "What shall the system do?", "Comes from"] and len(cells) == 4
    assert cells[1][0] == "SR.1.1" and cells[1][2] == "UN.1.1" and "Draft" in cells[1]
    assert "w:tblHeader" in d.tables[0].rows[0]._tr.xml and "PAGE" in d.sections[0].footer._element.xml

    _, data = await download(page, pick(frame, "Download", "Excel"))
    sheet = openpyxl.load_workbook(io.BytesIO(data)).worksheets[0]
    assert sheet.freeze_panes == "A2" and sheet["A1"].font.bold and sheet["B2"].alignment.wrap_text and sheet["A2"].value == "SR.1.1"

    _, data = await download(page, pick(frame, "Download", "PDF"))
    assert data[:5] == b"%PDF-" and len(data) > 5000
    _, data = await download(page, pick(frame, "Download", "CSV"))
    assert data.decode("utf-8-sig").splitlines()[1].startswith("SR.1.1,The system shall alert")
    # nothing is dropped without a word
    assert await inner.evaluate("Office.save('pdf', { name: 'Signs', project: '', sections: [{ text: '\u2264 \u00b1 \u00b5 \u00b0 \u0645\u0634\u06cc\u0646' }] })") == ""
    assert "\u6a5f" in await inner.evaluate("Office.save('pdf', { name: 'Signs', project: '', sections: [{ text: '\u6a5f' }] })")


async def test_a_word_template_comes_back_as_items_with_their_links(pages):
    page, frame, inner = await pages(chain, "requirements")
    name, template = await download(page, pick(frame, "Add from a file", "Get the Word template"))
    assert name == "Stakeholder requirements template.docx"
    filled = word([["", "The system shall sound a horn within 2 seconds.", "UN.1.1", "Performance Requirement", "From the interview", "In review"],
                   ["SR.1.9", "The system shall work in \u201cnight\u201d mode.", "un 1.2 and 1.3", "", "", ""],
                   ["", "The system shall show the volume.", "SR.1.9", "", "", ""],
                   ["SR.1.1", "The system shall print a log.", "UN.9.9", "", "", ""],
                   ["", "The system shall record who confirmed each alert.", "UN.1.3", "", "", ""]], template)
    await upload(frame, "ours.docx", filled)
    await frame.get_by_role("heading", name="5 stakeholder requirements in ours.docx").wait_for()
    rows = frame.locator(".of-rows > li")
    assert await rows.nth(3).get_by_text("UN.9.9 is not in this project.").count() and await rows.nth(3).get_by_text("SR.1.1 is already taken").count()
    assert await rows.nth(4).get_by_text("Already in the project as SR.1.3.").count() and not await rows.nth(4).locator("[type=checkbox]").is_checked()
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
    await frame.get_by_role("button", name="Add 4 to draft").click()
    await save(frame)
    ids, horn, night = page.ids, item(page, "SR.1.4"), item(page, "SR.1.9")
    targets = lambda e: {r["targetId"] for r in e["rels"]}
    assert "sound a horn" in horn["description"] and {ids["n1"], ids["sr"]} <= targets(horn) and {"From the interview", "In Review"} <= set(horn["attrs"].values()) and len(horn["labelIds"]) == 1
    assert {ids["n2"], ids["n3"]} <= targets(night) and "\u201cnight\u201d" in night["description"]
    assert night["id"] in targets(item(page, "SR.1.9.1"))   # a requirement that comes from another one is a part of it
    assert horn["id"] in targets(page.store.E[ids["n1"]])    # the need knows about it too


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
    for name, data, words in [("old.doc", old, "Save as"), ("locked.xlsx", old + "EncryptedPackage".encode("utf-16le"), "password"), ("half.docx", good[: len(good) // 2], "damaged"),
                              ("none.docx", b"", "empty"), ("big.docx", b"PK\3\4" + b"\0" * 10_500_000, "10 MB"), ("photo.png", b"\x89PNG", "not a Word, Excel or CSV file")]:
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
    nav = f.get_by_role("navigation", name="Project pages")
    start = {"Word": b"PK", "PDF": b"%PDF", "Excel": b"PK"}
    for place, label in (("Traceability matrix", "Download"), ("Progress and measures", "Download"), ("Check the project", "Download"), ("What to hand in", "Download Stakeholder requirements"),
                         ("Documents and files", "Download SR.1 Stakeholder Requirements Document"), ("Documents and files", "Download project report"), ("Risks and open questions", "Download")):
        await nav.get_by_role("button", name=place).click()
        button = f.locator("#view").get_by_role("button", name=label, exact=True).first
        for kind, first in start.items():
            await button.click()
            async with page.expect_download() as got:
                await button.locator("xpath=..").get_by_role("button", name=kind, exact=True).click()
            data = (await (await got.value).path()).read_bytes()
            assert data.startswith(first) and len(data) > 1500, (place, label, kind)
            if kind == "Word" and "SR.1" in label:
                words = zipfile.ZipFile(io.BytesIO(data)).read("word/document.xml").decode()
                assert "alert the supervisor within 5 seconds" in words and "SYS.1.1" not in words, "only what is in that document"
