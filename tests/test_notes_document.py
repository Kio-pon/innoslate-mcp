"""The first notes document of a project brings its own document type, so nobody has to open Innoslate's Schema Editor."""
from __future__ import annotations

import re

import pytest
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401  the fixture
from samples import chain, empty
from test_project_documents import ends, item, labels
from test_project_naming import teammate

LINE = "This project has no \"Notes Document\" type yet. Saving adds it for the whole team."
SAID = "I only find out a machine stopped when I walk past it."


def with_label(name: str, classes=(2,)):
    def fill(store) -> dict:
        give(store, name, classes)
        return {}
    return fill


def give(store, name: str, classes=(2,)) -> None:
    """Somebody makes the label by hand."""
    store.schema = {**store.schema, "labels": [*store.schema["labels"], {"id": 7001, "name": name, "classIds": list(classes), "projectId": 1, "isHidden": False}]}


def named(store) -> list[str]:
    return [x["name"] for x in store.schema["labels"] if re.sub(r"\s", "", x["name"]).lower() == "notesdocument"]


async def first_note(frame) -> None:
    await go(frame, "notes")
    await frame.locator("#view").get_by_role("button", name="Add note", exact=True).first.click()
    sheet = frame.locator("dialog.sheet[open]")
    await sheet.get_by_label("What did the source say?").fill(SAID)
    await sheet.get_by_role("button", name="Add note", exact=True).click()
    await frame.locator("#save").click()
    await expect(frame.get_by_role("button", name="Save to Innoslate")).to_be_enabled()


async def finish(frame) -> None:
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
    await frame.get_by_role("button", name="Done", exact=True).click()


async def test_from_an_empty_project_to_a_saved_note(pages):  # noqa: F811
    page, frame, _ = await pages(empty, "overview")
    await first_note(frame)
    await expect(frame.get_by_text(LINE)).to_be_visible()
    assert not named(page.store), "nothing is made before the student saves"
    await finish(frame)
    [sent] = page.store.schema_posts
    [label] = sent["labels"]
    assert (label["name"], label["classIds"], label["isHidden"], label["isLinkedLabel"]) == ("Notes Document", [page.store.class_id["Artifact"]], False, False) and "parentId" not in label
    doc, note = item(page, "EX.1"), item(page, "EX.1.1")
    assert labels(page, doc) == ["Notes Document"] and doc["name"] == "Interview and Source Notes"
    assert [r["targetId"] for r in note["rels"]] == [doc["id"]]
    await expect(frame.locator("[data-page=notes] .n")).to_have_text("1")
    # the second document finds the type there
    await go(frame, "documents")
    await frame.get_by_role("button", name="New document").first.click()
    box = frame.locator("dialog.hm-new[open]")
    await box.get_by_label("What goes in it").select_option(label="Stakeholders")
    await box.get_by_role("button", name="Add document").click()
    await frame.locator("#save").click()
    await expect(frame.get_by_role("button", name="Save to Innoslate")).to_be_enabled()
    await expect(frame.get_by_text(LINE)).to_have_count(0)
    await finish(frame)
    assert labels(page, item(page, "SD.1")) == ["Notes Document"] and len(page.store.schema_posts) == 1


@pytest.mark.parametrize("spelling", ["Notes Document", "notes  document", "NotesDocument"])
async def test_a_label_that_is_there_is_used(pages, spelling):  # noqa: F811
    page, frame, _ = await pages(with_label(spelling), "overview")
    await first_note(frame)
    await expect(frame.get_by_text("Saving adds it")).to_have_count(0)
    await finish(frame)
    assert labels(page, item(page, "EX.1")) == [spelling] and named(page.store) == [spelling] and not page.store.schema_posts


async def test_somebody_made_it_in_between(pages):  # noqa: F811
    page, frame, _ = await pages(empty, "overview")
    await first_note(frame)
    await expect(frame.get_by_text(LINE)).to_be_visible()
    give(page.store, "Notes Document")
    await finish(frame)
    assert item(page, "EX.1")["labelIds"] == [7001] and len(named(page.store)) == 1 and not page.store.schema_posts


async def test_it_was_made_while_the_page_was_open(pages):  # noqa: F811
    """What the page knows of the project is older than the label, so the save window looks again before it says anything."""
    page, frame, _ = await pages(empty, "overview")
    give(page.store, "Notes Document")
    await first_note(frame)
    await expect(frame.get_by_text("Saving adds it")).to_have_count(0)
    await finish(frame)
    assert item(page, "EX.1")["labelIds"] == [7001] and not page.store.schema_posts


async def test_an_account_that_may_not_add_it(pages):  # noqa: F811
    page, frame, _ = await pages(empty, "overview")
    page.store.may_change_schema = False
    await first_note(frame)
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await expect(frame.get_by_text("Ask the project owner to add it in Innoslate: Schema Editor, Labels, New Label, class Artifact.")).to_be_visible()
    await expect(frame.get_by_text(LINE)).to_be_hidden()
    await expect(frame.get_by_role("button", name="Save the rest")).to_have_count(0)   # everything here needs the type
    assert not page.store.E and not page.store.posts and not named(page.store)
    # the draft is whole, also after a reload, and is saved once the owner has added the type
    await page.reload()
    give(page.store, "Notes Document")
    page, frame, _ = await pages.again("notes")
    await expect(frame.get_by_text(SAID).first).to_be_visible()
    await save(frame)
    assert labels(page, item(page, "EX.1")) == ["Notes Document"] and item(page, "EX.1.1")


# ------------------------------------------------------------ Innoslate refuses the type, and the draft holds other work too

# A note inside the new note, a new need and a need of the project that both come from it, and two changes that have nothing to do with it.
MORE = """ids => {
  const S = MODEL.schema, rel = n => S.relation(n).id, tie = (a, n, b, quiet) => Draft.link(a, rel(n), b, S.back(rel(n)), quiet), note = Draft.data().create.find(c => c.number === 'EX.1.1').key, cls = S.classId('Statement');
  const inside = Draft.add({ classId: cls, number: 'EX.1.1.1', name: 'At night', html: '<p>Most of all at night.</p>' }); tie(note, 'decomposed by', inside);
  const need = Draft.add({ classId: cls, number: 'UN.1.5', name: 'Know from afar', html: '<p>Supervisors need to know from afar.</p>' }); tie(need, 'sourced by', ids.un, true); tie(need, 'traced from', note); tie(need, 'traced to', ids.r3);
  tie(ids.n1, 'traced from', inside);
  Draft.unlink(ids.r1, rel('traced from'), ids.n1, S.back(rel('traced from')));
  Draft.edit({ id: ids.r2, version: MODEL.items.find(e => e.id === ids.r2).version }, { name: 'Summary every Monday' });
}"""
MOVE = """ids => { const S = MODEL.schema, r = S.relation('sourced by').id, doc = Draft.data().create.find(c => c.number === 'EX.1').key;
  Draft.unlink(ids.n4, r, ids.un, S.back(r)); Draft.link(ids.n4, r, doc, S.back(r)); Draft.edit({ id: ids.n4, version: MODEL.items.find(e => e.id === ids.n4).version }, { name: 'Phones' }); }"""


async def drafted(pages, script: str = MORE):  # noqa: F811
    """A first note and other work in the draft of a project that has no type for notes."""
    page, frame, js = await pages(chain, "overview")
    await first_note(frame)
    await js.evaluate("async () => { window.MODEL = await connector.model(); }")
    await js.evaluate(script, page.ids)
    await page.reload()   # the pages read what was put in the draft
    return await pages.again("notes")


async def refused(pages, script: str = MORE):  # noqa: F811
    """The same, up to the answer that this account may not add the type."""
    page, frame, js = await drafted(pages, script)
    page.store.may_change_schema = False
    await frame.locator("#save").click()
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await expect(frame.get_by_role("heading", name="Some changes have to wait")).to_be_visible()
    await expect(frame.get_by_role("button", name="Save the rest")).to_be_enabled()
    assert not page.store.posts, "nothing is saved in part before the student says so"
    return page, frame, js


async def save_rest(frame) -> None:
    await frame.get_by_role("button", name="Save the rest").click()
    await frame.get_by_role("heading", name="Saved", exact=True).wait_for()
    await expect(frame.get_by_text('Changes that need the "Notes Document" type are still in your draft.')).to_be_visible()
    await frame.get_by_role("button", name="Done", exact=True).click()


def joined(page, a: dict, rel: str, b: dict) -> bool:
    """The link stands on both of its ends."""
    back = next(n for n, i in page.store.rel.items() if i == page.store.inv[page.store.rel[rel]])
    return b["id"] in ends(page, a, rel) and a["id"] in ends(page, b, back)


async def test_the_rest_is_saved_and_the_notes_wait(pages):  # noqa: F811
    page, frame, _ = await refused(pages)
    s, i = page.store, page.ids
    window = frame.locator("dialog[open]")
    await expect(window).to_contain_text("your Innoslate account isn't allowed to add it. Ask the project owner to add it in Innoslate: Schema Editor, Labels, New Label, class Artifact.")
    await expect(window.get_by_role("heading", level=3)).to_have_text(['Stays in your draft until "Notes Document" is added', "Can be saved now"])
    waits, now = window.locator(".list").first, window.locator(".list").last
    await expect(waits.locator("li")).to_have_text([re.compile(x) for x in ("AddEX.1.1 ", "AddEX.1 ", "AddEX.1.1.1 ", "Link.*EX.1.1.1", "Link.*UN.1.5 traced from EX.1.1", "Link.*UN.1.1 traced from EX.1.1.1")])
    await expect(now.locator("li")).to_have_text([re.compile(x) for x in ("AddUN.1.5 ", "EditSR.1.2 ", "LinkUN.1.5 traced to SR.1.3", "UnlinkSR.1.1 traced from UN.1.1")])
    await save_rest(frame)
    need = item(page, "UN.1.5")
    assert joined(page, need, "traced to", s.E[i["r3"]]) and joined(page, need, "sourced by", s.E[i["un"]]) and not ends(page, need, "traced from")
    assert s.E[i["r2"]]["name"] == "Summary every Monday" and i["n1"] not in ends(page, s.E[i["r1"]], "traced from") and not ends(page, s.E[i["n1"]], "traced from")
    assert not [e for e in s.E.values() if e["number"].startswith("EX.")] and not named(s)
    # only what waits is in the draft, also after a reload, and the saved need goes by its real id
    await page.reload()
    page, frame, js = await pages.again("notes")
    left = await js.evaluate("() => Draft.data()")
    assert sorted(c["number"] for c in left["create"]) == ["EX.1", "EX.1.1", "EX.1.1.1"] and not left["update"] and not left["unlink"] and len(left["link"]) == 4
    assert {x for l in left["link"] for x in (l["a"], l["b"]) if isinstance(x, int)} == {need["id"], i["n1"]}
    await expect(frame.locator("#bar")).to_be_visible()
    give(s, "Notes Document")
    await save(frame)
    doc, note, inside, need = item(page, "EX.1"), item(page, "EX.1.1"), item(page, "EX.1.1.1"), item(page, "UN.1.5")
    assert labels(page, doc) == ["Notes Document"]
    assert joined(page, note, "sourced by", doc) and joined(page, inside, "decomposes", note) and joined(page, need, "traced from", note) and joined(page, s.E[i["n1"]], "traced from", inside)
    assert joined(page, need, "traced to", s.E[i["r3"]]), "what was saved first is still there"
    await expect(frame.locator("#bar")).to_be_hidden()


async def test_an_item_that_moves_waits_in_its_old_document(pages):  # noqa: F811
    page, frame, _ = await refused(pages, MOVE)
    s, i = page.store, page.ids
    await save_rest(frame)
    assert s.E[i["n4"]]["name"] == "Phones" and joined(page, s.E[i["n4"]], "sourced by", s.E[i["un"]])
    give(s, "Notes Document")
    await save(frame)
    assert ends(page, s.E[i["n4"]], "sourced by") == {item(page, "EX.1")["id"]} and i["n4"] not in ends(page, s.E[i["un"]], "source of")


@pytest.mark.parametrize("when", ["before the rest is saved", "between the two saves"])
async def test_a_teammate_takes_the_number_of_what_waits(pages, when):  # noqa: F811
    page, frame, _ = await refused(pages)
    early = when.startswith("before")

    async def told() -> None:
        await expect(frame.locator("dialog[open]")).to_contain_text(re.compile('teammate used EX.1 for "Their notes".* Your 3 items now have the numbers EX.2 to EX.2.1.1. Nothing is saved yet.'))
        await expect(frame.locator("dialog[open] .list").first).to_contain_text("EX.2.1.1")
    if early:
        teammate(page.store, "Artifact", "EX.1", "Their notes")
        await frame.get_by_role("button", name="Save the rest").click()
        await told()
        assert not page.store.posts
    await save_rest(frame)
    await page.reload()
    if not early:
        teammate(page.store, "Artifact", "EX.1", "Their notes")
    give(page.store, "Notes Document")
    page, frame, _ = await pages.again("notes")
    await frame.locator("#save").click()
    if not early:
        await told()
    await finish(frame)
    assert item(page, "EX.1")["name"] == "Their notes" and joined(page, item(page, "EX.2.1"), "sourced by", item(page, "EX.2")) and joined(page, item(page, "UN.1.5"), "traced from", item(page, "EX.2.1"))


@pytest.mark.parametrize("fault, words", [("no answer", "Innoslate didn't answer."), ("signed out", "Your Innoslate login expired.")])
async def test_no_answer_is_no_refusal(pages, fault, words):  # noqa: F811
    page, frame, js = await drafted(pages)
    await frame.locator("#save").click()
    await expect(frame.get_by_role("button", name="Save to Innoslate")).to_be_enabled()

    async def fail(route):
        if route.request.method != "POST":
            await route.continue_()
        elif fault == "no answer":
            await route.abort()
        else:
            await route.fulfill(status=401, body="{}")
    await page.route(re.compile("/p/[0-9]+/schema$"), fail)
    await frame.get_by_role("button", name="Save to Innoslate").click()
    await expect(frame.locator("dialog[open]")).to_contain_text(words)
    await expect(frame.get_by_role("button", name="Save the rest")).to_have_count(0)
    assert not page.store.posts and len(await js.evaluate("() => Draft.data().create")) == 4


async def test_a_person_is_not_asked_what_they_said(pages):  # noqa: F811
    def older(store):   # a function with a number of its own: on the standard, people are rows of a table
        store.add("Action", "F.1", "Detect the stop")
        return with_label("Notes Document")(store)
    _, frame, _ = await pages(older, "overview")
    await go(frame, "notes")
    await frame.locator("#view").get_by_role("button", name="Add note", exact=True).first.click()
    sheet = frame.locator("dialog.sheet[open]")
    await expect(sheet.get_by_label("What did the source say?")).to_be_visible()
    where = sheet.get_by_label("Document", exact=True)
    await where.select_option(label=next(t for t in await where.locator("option").all_text_contents() if "Stakeholders" in t))
    text = sheet.get_by_label("What does the project have to do with them?")
    await expect(text).to_have_attribute("placeholder", "Example: Decides what happens when a machine stops.")
    await expect(sheet.get_by_label("What did the source say?")).to_have_count(0)
