"""Several documents of one kind, from one source, and what goes in and out of each one."""
from __future__ import annotations

import io
import re
import shutil
import subprocess

import docx
import pytest
from playwright.async_api import expect
from page_list import go
from project_pages import pages, save  # noqa: F401  the fixture
from samples import chain, empty
from test_project_files import APP, download, excel, pick, upload
from test_project_naming import teammate

SENTENCES = ["I only find out a machine stopped when I walk past it.", "Nobody tells me who confirmed an alert.", "On Monday I add up the stops by hand.", "I cannot read the screen from my station.", "My gloves do not work on the tablet."]
NEEDS = ["Supervisors need to know when a machine stops.", "Supervisors need to see who confirmed an alert.", "Supervisors need a weekly summary of the stops.", "Operators need to read alerts at their station.", "Operators need to confirm an alert with gloves on."]


def item(page, number: str) -> dict:
    found = [e for e in page.store.E.values() if e["number"] == number]
    assert len(found) == 1, (number, len(found))
    return found[0]


def ends(page, e, rel: str) -> set[int]:
    return {r["targetId"] for r in e["rels"] if r["relationId"] == page.store.rel[rel]}


def labels(page, e) -> list[str]:
    return [x["name"] for x in page.store.schema["labels"] if x["id"] in e["labelIds"]]


async def show(frame, page_name: str) -> None:
    await go(frame, page_name)


async def one_transcript(page, frame) -> None:
    """A transcript, five sentences from it, and five needs in two documents. Nothing is saved yet."""
    await frame.locator("#pick-file").set_input_files([{"name": "Interview night shift.txt", "mimeType": "text/plain", "buffer": b"hello"}])
    await frame.locator("dialog.fl[open]").get_by_label("What kind of file is it?").select_option("report")
    await frame.locator("dialog.fl[open]").get_by_role("button", name="Upload file").click()
    await frame.get_by_role("button", name="Write down what ART.1 Interview night shift says").click()
    box = frame.locator("dialog.several[open]")
    await expect(box.get_by_label("What to call it")).to_have_value("Extracts from Interview night shift")
    await box.get_by_label("Notes", exact=True).fill("\n".join(SENTENCES))
    await box.get_by_role("button", name="Add 5 notes").click()
    await frame.get_by_role("button", name="Write user needs from ART.1 Interview night shift").click()
    await expect(frame.locator(".src-card")).to_have_count(5)   # the sentences stand beside the needs to be
    await frame.get_by_role("button", name="Add several").click()
    await box.get_by_label("User needs", exact=True).fill("\n".join(f"{n}\tEX.1.{i}" for i, n in enumerate(NEEDS, 1)))
    await box.get_by_role("button", name="Use several documents").click()
    split = frame.locator("dialog.hm-split[open]")
    for name in ("read alerts", "gloves"):
        await split.get_by_role("checkbox", name=re.compile(name)).check()
    await split.get_by_role("button", name="Move 2 user needs").click()
    await expect(split.get_by_text("Give the new document a name first.")).to_be_visible()   # two documents with one name help nobody
    await split.get_by_label("What to call it").fill("Operator needs")
    await split.get_by_role("button", name="Move 2 user needs").click()
    await box.get_by_label("What to call it").fill("Supervisor needs")
    await expect(box.get_by_text("3 in UN.1 Supervisor needs and 2 in UN.2 Operator needs.")).to_be_visible()
    await box.get_by_role("button", name="Add 5 user needs").click()


async def test_one_transcript_fills_two_documents(pages):  # noqa: F811
    page, frame, inner = await pages(empty, "documents")
    await one_transcript(page, frame)
    await save(frame)
    file, notes, first, second = (item(page, n) for n in ("ART.1", "EX.1", "UN.1", "UN.2"))
    assert (first["name"], second["name"], notes["name"]) == ("Supervisor needs", "Operator needs", "Extracts from Interview night shift")
    assert [item(page, n)["description"] for n in ("UN.1.1", "UN.1.2", "UN.1.3", "UN.2.1", "UN.2.2")] == [f"<p>{n}</p>" for n in NEEDS]
    assert ends(page, item(page, "UN.1.3"), "sourced by") == {first["id"]} and ends(page, item(page, "UN.2.1"), "sourced by") == {second["id"]}
    # one source file, and both documents lead back to it by way of the sentences
    assert len(page.store.files) - 1 == 1 and ends(page, notes, "sourced by") == {file["id"]}
    assert ends(page, item(page, "UN.1.1"), "traced from") == {item(page, "EX.1.1")["id"]} and ends(page, item(page, "UN.2.2"), "traced from") == {item(page, "EX.1.5")["id"]}
    assert not ends(page, first, "sourced by") and not ends(page, second, "sourced by")
    # Innoslate lists no document without a document label. The one for notes is made with the first notes document
    assert labels(page, notes) == ["Notes Document"] and all(labels(page, d) == ["Requirements Document"] for d in (first, second))

    # after a reload: the file is still a file, each document is alone in its own copy, and "Show" keeps them apart
    await page.reload()
    page, frame, inner = await pages.again("documents")
    await expect(frame.locator(f".drop [data-id='{file['id']}']")).to_contain_text("User needs from it UN.1.1, UN.1.2, UN.1.3, UN.2.1, UN.2.2")
    for d, mine, other in ((first, NEEDS[0], NEEDS[3]), (second, NEEDS[3], NEEDS[0])):
        row = frame.locator(f".rows [data-id='{d['id']}']")

        async def word():
            await row.get_by_role("button", name=re.compile("^Download")).click()
            await row.get_by_role("button", name="Word", exact=True).click()
        name, data = await download(page, word)
        text = "\n".join(c.text for t in docx.Document(io.BytesIO(data)).tables[:1] for r in t.rows for c in r.cells)
        assert name == f"{d['number']} {d['name']}.docx" and mine in text and other not in text
    await frame.get_by_label("Show", exact=True).select_option(label="UN.2 Operator needs")
    await expect(frame.locator("[data-page=needs] .n")).to_have_text("2")
    await expect(frame.locator("[data-page=notes] .n")).to_have_text("5")   # the interview belongs to both


async def test_new_documents_by_hand_in_one_draft(pages):  # noqa: F811
    page, frame, inner = await pages(chain, "documents")
    box = frame.locator("dialog.hm-new[open]")

    async def make(name, what=None):
        await frame.get_by_role("button", name="New document", exact=True).click()
        if what:
            await box.get_by_label("What goes in it").select_option(label=what)
        if name:
            await box.get_by_label("Name").fill(name)
        await box.get_by_role("button", name="Add document").click()
    await make("")   # the project has a user needs document, so this one needs a name of its own
    await expect(box.get_by_role("alert")).to_have_text("Give the document a name first.")
    await box.get_by_label("Name").fill("user needs document")
    await box.get_by_role("button", name="Add document").click()
    await expect(box.get_by_role("alert")).to_contain_text("UN.1 User Needs Document already has this name.")
    await box.get_by_label("Name").fill("Operator needs")
    await box.get_by_label("Number").fill("OP.1")
    await box.get_by_role("button", name="Add document").click()
    await expect(box.get_by_role("alert")).to_contain_text("Write UN.")
    await box.get_by_label("Number").fill("UN.1")
    await box.get_by_role("button", name="Add document").click()
    await expect(box.get_by_role("alert")).to_contain_text("The next free one is UN.2.")
    await box.get_by_label("Number").fill("UN.2")
    await box.get_by_role("button", name="Add document").click()
    await make("Night shift needs")
    await make(None, "Subsystem requirements")   # the first of its sort gets the usual name
    await make("Tests on the night shift", "Tests")
    numbers = await inner.evaluate("Draft.data().create.map(c => c.number + ' ' + c.name)")
    assert numbers == ["UN.2 Operator needs", "UN.3 Night shift needs", "SUBSYS.1 Subsystem Requirements Document", "TS.3 Tests on the night shift"]
    # an empty document says what it is for, and takes its first item from there
    row = frame.locator(".row", has_text="UN.3 Night shift needs")
    await expect(row).to_contain_text("Empty. It's for user needs.")
    await row.get_by_role("button", name="Add user need to UN.3 Night shift needs").click()
    sheet = frame.locator("dialog.sheet[open]")
    await expect(sheet.get_by_label("Document")).to_have_value(re.compile("new:"))
    await sheet.get_by_label("What do they need?").fill("Night staff need to see the screen in the dark.")
    await sheet.get_by_role("button", name="Add user need").click()
    await save(frame)
    need = item(page, "UN.3.1")
    assert ends(page, need, "sourced by") == {item(page, "UN.3")["id"]}
    assert "Test Suite" in labels(page, item(page, "TS.3")) and "Requirements Document" in labels(page, item(page, "SUBSYS.1"))


async def test_a_new_document_from_the_item_form(pages):  # noqa: F811
    page, frame, inner = await pages(chain, "system")
    await frame.locator("#view").get_by_role("button", name="As a list").click()
    await frame.locator("#add").click()
    sheet = frame.locator("dialog.sheet[open]")
    await sheet.get_by_label("What shall the system do").fill("The server shall keep each alert for 30 days.")
    await sheet.get_by_label("Document").select_option(label="New document: SYS.2")
    await sheet.get_by_role("button", name="Add and write another").click()
    await expect(sheet.get_by_role("alert")).to_have_text("Give the new document a name first.")
    await sheet.get_by_label("What to call it").fill("Requirements for the alert server")
    await sheet.locator("summary", has_text="More").click()
    await expect(sheet.get_by_label("Number", exact=True)).to_have_value("SYS.2.1")
    await sheet.get_by_role("button", name="Add and write another").click()
    # the next one goes in the same document, not in another new one
    await expect(sheet.get_by_label("Document").locator("option:checked")).to_have_text("SYS.2 Requirements for the alert server")
    await sheet.get_by_label("What shall the system do").fill("The server shall start within 60 seconds.")
    await sheet.get_by_role("button", name="Add system requirement").click()
    await save(frame)
    home = item(page, "SYS.2")
    assert all(ends(page, item(page, n), "sourced by") == {home["id"]} for n in ("SYS.2.1", "SYS.2.2"))


async def test_one_document_works_as_before(pages):  # noqa: F811
    page, frame, inner = await pages(chain, "needs")
    await frame.get_by_role("button", name="Add several").click()
    box = frame.locator("dialog.several[open]")
    await box.get_by_label("User needs", exact=True).fill("I need a horn.\nI need a lamp.")
    await expect(box.locator("li b")).to_have_text(["UN.1.5", "UN.1.6"])
    await box.get_by_role("button", name="Add 2 user needs").click()
    await save(frame)
    assert ends(page, item(page, "UN.1.6"), "sourced by") == {page.ids["un"]} and len([e for e in page.store.E.values() if e["number"].startswith("UN.")]) == 7


async def test_a_file_fills_two_documents(pages):  # noqa: F811
    """The rows of one upload go to different documents: by the column that says so, by their number, or by hand."""
    def fill(store):
        ids = chain(store)
        ids["un2"] = store.add("Artifact", "UN.2", "Operator needs", labels=["Requirements Document"])
        ids["o1"] = store.add("Statement", "UN.2.1", "Loud alerts", "Operators need to hear an alert.", links=[("sourced by", ids["un2"])])
        return ids
    page, frame, inner = await pages(fill, "needs")
    data = excel([["Number", "What do they need?", "Document"], ["", "Supervisors need a map.", "UN.1"], ["UN.2.7", "Operators need a lamp.", ""], ["", "Operators need a horn.", "UN.2 Operator needs"],
                  ["", "Cleaners need a quiet hour.", "UN.3 Cleaner needs"], ["", "Cleaners need a key.", "UN.3 Cleaner needs"], ["", "Visitors need a badge.", ""]])
    await upload(frame, "needs.xlsx", data)
    rows = frame.locator(".of-body > .of-rows > li")
    await expect(rows).to_have_count(6)
    await frame.locator("dialog.of-upload").get_by_label("Document").select_option(label="UN.1 User Needs Document")
    numbers = rows.get_by_label("Number")
    assert [await numbers.nth(i).input_value() for i in range(6)] == ["UN.1.5", "UN.2.7", "UN.2.2", "UN.3.1", "UN.3.2", "UN.1.6"]
    # the last one by hand, to a document that only this window knows so far. Its own number is one after that of the other new one.
    await frame.get_by_role("button", name="Use several documents").click()
    split = frame.locator("dialog.hm-split[open]")
    await split.get_by_role("checkbox", name=re.compile("Visitors")).check()
    await split.get_by_label("Goes in").select_option(label="New document: UN.4")
    await split.get_by_label("What to call it").fill("Visitor needs")
    await split.get_by_role("button", name="Move 1 user need").click()
    await expect(rows.nth(5).get_by_text("Goes in UN.4 Visitor needs.")).to_be_visible()
    await frame.get_by_role("button", name="Add 6 to draft").click()
    await save(frame)
    where = {"UN.1.5": "UN.1", "UN.2.2": "UN.2", "UN.2.7": "UN.2", "UN.3.1": "UN.3", "UN.3.2": "UN.3", "UN.4.1": "UN.4"}
    assert all(ends(page, item(page, n), "sourced by") == {item(page, d)["id"]} for n, d in where.items())
    assert [item(page, n)["name"] for n in ("UN.3", "UN.4")] == ["Cleaner needs", "Visitor needs"]


async def test_writing_beside_the_source_says_which_document(pages):  # noqa: F811
    def fill(store):
        ids = chain(store)
        ids["sr2"] = store.add("Artifact", "SR.2", "Night shift requirements", labels=["Requirements Document"])
        store.add("Requirement", "SR.2.1", "Dim the lamp", "The system shall dim the lamp at night.", links=[("sourced by", ids["sr2"]), ("traced from", ids["n4"])])
        return ids
    page, frame, inner = await pages(fill, "requirements")
    await frame.locator(f"[data-add='{page.ids['n2']}']").click()
    box = frame.locator(".it.write")
    await expect(box.locator(".num")).to_have_text("SR.1.4")   # its neighbours are in SR.1
    await box.get_by_label("Document").select_option(label="SR.2 Night shift requirements")
    await expect(box.locator(".num")).to_have_text("SR.2.2")
    await box.get_by_role("textbox").fill("The system shall mute the horn at night.")
    await box.get_by_role("button", name="Add", exact=True).click()
    await save(frame)
    assert ends(page, item(page, "SR.2.2"), "sourced by") == {page.ids["sr2"]}


async def test_a_teammate_takes_the_number_of_a_new_document(pages):  # noqa: F811
    page, frame, inner = await pages(empty, "documents")
    await one_transcript(page, frame)
    await frame.locator("#save").click()
    await expect(frame.get_by_role("button", name="Save to Innoslate")).to_be_enabled()
    theirs = teammate(page.store, "Artifact", "UN.2", "Cleaner needs")
    teammate(page.store, "Statement", "UN.2.1", "Quiet hour", "Cleaners need a quiet hour.", [("sourced by", theirs)])
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await expect(frame.locator("dialog[open]")).to_contain_text('teammate used UN.2 for "Cleaner needs"')
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
    home = next(e for e in page.store.E.values() if e["name"] == "Operator needs")
    assert home["number"] == "UN.3" and ends(page, item(page, "UN.3.2"), "sourced by") == {home["id"]}


async def test_both_directions_agree_and_never_come_back_as_sources(pages):  # noqa: F811
    """If A goes to B, then B comes from A, in every list. An upload reads the second and leaves the first alone."""
    page, frame, inner = await pages(chain, "needs")
    await inner.evaluate(APP)
    both = await inner.evaluate("""() => {
      const { g } = APP.ctx, from = {}, to = {};
      for (const k of [...Chain.CHAIN, 'notes', 'scenarios']) { const [s] = Office.listDoc(APP, k, g.lists[k], { reader: true }).sections, i = s.head.indexOf('Comes from'), j = s.head.indexOf('Goes to'); for (const r of s.rows) { from[r[0]] = r[i] ? r[i].split(', ') : []; to[r[0]] = r[j] ? r[j].split(', ') : []; } }
      return [from, to]; }""")
    back = {(a, b) for b, l in both[0].items() for a in l if a in both[1]}
    assert back == {(a, b) for a, l in both[1].items() for b in l} and len(back) > 20
    assert ("UN.1.1", "SR.1.1") in back and ("SR.1.1", "VR.1.1") in back and ("F.1", "C.2") in back and ("UN.1.1", "VAL.1") in back and ("VR.1.2", "TC.2") in back

    # a system requirement with nothing under "Comes from": the numbers beside it are not taken for its source
    data = excel([["Number", "System requirement", "Comes from", "Goes to"], ["", "The system shall log each stop.", "", "F.1, VR.1.1, SR.1.1"]])
    await show(frame, "system")
    await upload(frame, "ours.xlsx", data)
    window = frame.locator("dialog.of-upload[open]")
    await expect(window.locator(".of-rows > li")).to_have_count(1)
    await expect(window.get_by_label("Comes from")).to_have_value("")
    await expect(window).not_to_contain_text("could not be read")
    await window.get_by_role("button", name="Add 1 to draft").click()
    await save(frame)
    assert set(ends(page, item(page, "SYS.1.4"), "traced from")) == set() and len(item(page, "SYS.1.4")["rels"]) == 1   # only its document


@pytest.mark.skipif(not shutil.which("pdftotext"), reason="pdftotext is not installed")
async def test_one_document_for_somebody_who_never_saw_innoslate(pages, tmp_path):  # noqa: F811
    def fill(store):
        ids = chain(store)
        ids["un2"] = store.add("Artifact", "UN.2", "Operator needs", "Asked on 12 January, on the night shift.", labels=["Requirements Document"])
        store.add("Statement", "UN.2.1", "Loud alerts", "Operators need to hear an alert.", links=[("sourced by", ids["un2"])])
        return ids
    page, frame, inner = await pages(fill, "documents")

    async def words(button, format="PDF"):
        async def click():
            await button.click()
            await button.locator("xpath=..").get_by_role("button", name=format, exact=True).click()
        name, data = await download(page, click)
        (tmp_path / "one.pdf").write_bytes(data)
        return name, subprocess.run(["pdftotext", "-layout", str(tmp_path / "one.pdf"), "-"], capture_output=True, text=True, check=True).stdout if format == "PDF" else data
    name, text = await words(frame.get_by_role("button", name="Download SR.1 Stakeholder Requirements Document"))
    assert name == "SR.1 Stakeholder Requirements Document.pdf"
    flat = re.sub(r"\s+", " ", text)
    assert "Stakeholder requirements say what the system shall do to meet each user need." in flat and '"Goes to" the items that follow from it.' in flat
    top, bottom = flat.split("What the numbers stand for")
    assert "Goes to" in top and "SYS.1.1" in top and "detect a machine stop" not in top
    assert "Supervisors need to know when a machine stops. User need" in bottom and "detect a machine stop within 2 seconds." in bottom and "SR.1.1" not in bottom   # its own items are not told twice
    assert "Innoslate" not in flat and "What shall the system do" not in flat   # no question from a form, and no tool to know

    # the same from Exports, where somebody looks for a download
    line = frame.locator(".exports .next-row", has=frame.get_by_role("heading", name="One document"))
    await line.get_by_label("Document to download").select_option(label="UN.2 Operator needs")
    name, text = await words(line.get_by_role("button", name="Download"))
    assert name == "UN.2 Operator needs.pdf" and "Asked on 12 January, on the night shift." in text and "hear an alert" in text and "UN.1.1" not in text
    # and from the list itself, once it shows one document
    await show(frame, "needs")
    await frame.locator("#view").get_by_label("Document", exact=True).select_option(label="UN.2 Operator needs")
    name, data = await download(page, pick(frame, "Download", "CSV"))
    assert name == "UN.2 Operator needs.csv" and b"UN.2.1" in data and b"UN.1.1" not in data


@pytest.mark.skipif(not shutil.which("pdftotext"), reason="pdftotext is not installed")
async def test_one_file_for_a_gate(pages, tmp_path):  # noqa: F811
    """The student picks the parts, starting from the hand-in list. The file has a list of contents that points at the right pages."""
    def fill(store):
        ids = chain(store)
        ids["ops"] = store.add("Artifact", "", "Concept of operations", labels=["Concept of Operations Document"])
        store.add("Statement", "1", "Mission", "The team wants no stop to go unseen.", links=[("sourced by", ids["ops"])])
        store.add("Statement", "2", "Readiness", links=[("sourced by", ids["ops"])])
        return ids
    page, frame, inner = await pages(fill, "handin")
    await frame.locator("#gate-2").click()
    await frame.locator("#gate-file").click()
    box = frame.locator("dialog.hi-file[open]")
    ticks = lambda: box.locator("input[type=checkbox]:checked").evaluate_all("l => l.map(b => b.parentElement.textContent.slice(0, 3))")   # noqa: E731
    assert await ticks() == ["1.1", "1.3", "1.4", "1.5"]   # what is there. Nobody wrote a scenario, so 1.2 cannot go in
    assert await box.get_by_role("checkbox", name=re.compile("^1.2")).is_disabled()
    await box.get_by_role("checkbox", name=re.compile("^1.4")).uncheck()
    await box.locator("summary", has_text="Add a whole document").click()
    await box.get_by_role("checkbox", name=re.compile("^Concept of operations")).check()
    await expect(box.locator("li", has_text="Concept of operations")).to_contain_text("2 sections, 1 with nothing written yet")   # said before the reviewers find out
    await expect(box.get_by_role("status")).to_have_text("4 parts picked.")

    name, data = await download(page, lambda: box.get_by_role("button", name="Download PDF").click())
    assert name == "Gate 2 requirements and functions.pdf"
    (tmp_path / "gate.pdf").write_bytes(data)
    sheets = [re.sub(r"\s+", " ", t) for t in subprocess.run(["pdftotext", "-layout", str(tmp_path / "gate.pdf"), "-"], capture_output=True, text=True, check=True).stdout.split("\f")]
    parts = ["1.1 Stakeholders and user needs", "1.3 Stakeholder requirements", "1.5 Verification plan for stakeholder requirements", "Concept of operations", "What the numbers stand for"]
    contents = [int(re.search(re.escape(p) + r" (\d+)", sheets[0])[1]) for p in parts]
    assert contents == sorted(set(contents)) and contents[0] == 2 and all(p in sheets[n - 1] for p, n in zip(parts, contents)), (contents, sheets[0])
    assert "1.4 High" not in " ".join(sheets) and "1 Mission The team wants no stop to go unseen. 2 Readiness" in sheets[contents[3] - 1]
    last = " ".join(sheets[contents[4] - 1:])
    assert "SYS.1.1" in last and "SR.1.1" not in last   # only what the file names without saying what it is

    name, data = await download(page, lambda: box.get_by_role("button", name="Download Word").click())
    words = docx.Document(io.BytesIO(data))
    assert [p.text for p in words.paragraphs if p.style.name.lower() == "heading 1"] == parts and [p.text for p in words.paragraphs[3:8]].count(parts[0]) == 1
    # the choice is still there the next time, for this gate only
    await box.get_by_role("button", name="Close").click()
    await frame.locator("#gate-file").click()
    assert await ticks() == ["1.1", "1.3", "1.5", "Con"]
    await box.get_by_role("button", name="Close").click()
    await frame.locator("#gate-3").click()
    await frame.locator("#gate-file").click()
    assert await ticks() == ["2.3", "2.4"] or "2.1" in await ticks()
    assert not await box.get_by_role("checkbox", name=re.compile("^2.5")).is_checked()   # blank tables are for the students, not for the reviewers


async def test_no_document_is_made_for_nothing(pages):  # noqa: F811
    """Every line goes somewhere else, so the document that stood ready is not made and leaves no gap in the numbers. Cancel changes nothing."""
    page, frame, inner = await pages(empty, "needs")
    await frame.locator("#view").get_by_role("button", name="Add several").click()
    box, split = frame.locator("dialog.several[open]"), frame.locator("dialog.hm-split[open]")
    await box.get_by_label("User needs", exact=True).fill("Cooks need a timer.\nGuests need a menu in \u0627\u0631\u062f\u0648.")
    for words, name, free in (("Cooks", "Kitchen needs", "UN.2"), ("Guests", "Dining room needs", "UN.3")):
        await box.get_by_role("button", name="Use several documents").click()
        await split.get_by_role("checkbox", name=re.compile(words)).check()
        await split.get_by_label("Goes in").select_option(label=f"New document: {free}")
        await split.get_by_label("What to call it").fill(name)
        await split.get_by_role("button", name="Move 1 user need").click()
    await expect(box.get_by_text("1 in UN.1 Kitchen needs and 1 in UN.2 Dining room needs.")).to_be_visible()
    await box.get_by_role("button", name="Use several documents").click()
    await split.get_by_role("checkbox").first.check()
    await split.get_by_role("button", name="Cancel").click()
    await expect(box.locator("li b")).to_have_text(["UN.1.1", "UN.2.1"])
    await box.get_by_role("button", name="Add 2 user needs").click()
    made = await inner.evaluate("Draft.data().create.map(c => c.number + ' ' + c.name)")
    assert [m for m in made if "needs" in m] == ["UN.1 Kitchen needs", "UN.2 Dining room needs"] and len(made) == 4
    await frame.get_by_role("button", name="Undo", exact=True).click()   # one step back takes all of it away
    assert await inner.evaluate("Draft.size()") == 0


async def test_a_second_document_from_the_page_of_needs(pages):  # noqa: F811
    """A new document, its first need and one more for the older document, without leaving the page."""
    page, f, js = await pages(chain, "needs")
    heads = f.locator("#view .doc-head")
    await expect(heads).to_have_count(1)
    await f.get_by_role("button", name="New document", exact=True).click()
    box = f.locator("dialog[open]")
    await expect(box.get_by_label("What goes in it")).to_have_value("needs new")
    await box.get_by_label("Name").fill("Operator needs")
    await box.get_by_role("button", name="Add document").click()
    sheet = f.locator("dialog[open]")   # and right on to what goes in it
    await expect(sheet.get_by_role("heading", name="New user need")).to_be_visible()
    await expect(sheet.get_by_label("Document").locator("option:checked")).to_have_text("UN.2 Operator needs")
    await page.keyboard.press("Escape")
    await expect(heads).to_have_count(2)   # it shows while it is empty
    await expect(heads.nth(1)).to_contain_text("Nothing in it yet.")
    await heads.nth(1).get_by_role("button", name="Add user need to UN.2 Operator needs").click()
    await sheet.get_by_label("What do they need?").fill("Operators need to hear the alarm over the machine.")
    await sheet.get_by_role("button", name="Add user need", exact=True).click()
    await expect(heads.nth(1)).not_to_contain_text("Nothing in it yet.")
    await expect(f.locator("#view")).to_contain_text("UN.2.1")
    await expect(sheet).to_have_count(0)
    await f.locator("#view").get_by_label("Document", exact=True).select_option(label="UN.1 User Needs Document")
    await f.locator("#add").click()   # the document that is shown is the one it goes in
    await expect(sheet.get_by_label("Document").locator("option:checked")).to_have_text("UN.1 User Needs Document")


async def test_the_documents_show_beside_what_they_come_from(pages):  # noqa: F811
    """In two columns the items of one document stand in several places, so the documents are named above them, and a new one is shown alone."""
    page, f, js = await pages(chain, "requirements")
    view, line, heads = f.locator("#view"), f.locator("#view .docs-line"), f.locator("#view .doc-head")
    await expect(f.locator("#view .src-card").first).to_be_visible()
    await expect(line).to_have_count(0)   # one document needs no list of documents
    await f.get_by_role("button", name="New document", exact=True).click()
    box = f.locator("dialog[open]")
    await box.get_by_label("Name").fill("Night shift requirements")
    await box.get_by_role("button", name="Add document").click()
    await expect(box.get_by_label("Document").locator("option:checked")).to_have_text("SR.2 Night shift requirements")
    await page.keyboard.press("Escape")
    await expect(heads).to_have_count(1)
    await expect(heads).to_contain_text("SR.2 Night shift requirements 0")
    await expect(heads).to_contain_text("Nothing in it yet.")
    await expect(view.locator(".it:not(.brief)")).to_have_count(0)
    await expect(view).not_to_contain_text("Nothing matches")   # it is empty, no filter hides anything
    # writing in place goes into the document that is shown
    await f.locator("#add").click()
    await expect(view.get_by_label("Document").last.locator("option:checked")).to_have_text("SR.2 Night shift requirements")
    await page.keyboard.press("Escape")
    await view.get_by_label("Document", exact=True).first.select_option("all")
    await expect(line).to_contain_text("SR.1 Stakeholder Requirements Document 3")
    await expect(line).to_contain_text("SR.2 Night shift requirements 0")
    await line.get_by_role("button", name="SR.1 Stakeholder Requirements Document").click()
    await expect(heads).to_contain_text("SR.1 Stakeholder Requirements Document 3")
    await expect(line).to_have_count(0)
    await expect(view.get_by_label("Document", exact=True).first).to_be_focused()
