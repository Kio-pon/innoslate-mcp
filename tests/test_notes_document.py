"""The first notes document of a project brings its own document type, so nobody has to open Innoslate's Schema Editor."""
from __future__ import annotations

import re

import pytest
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401  the fixture
from samples import empty
from test_project_documents import item, labels

LINE = "This project has no \"Notes Document\" type yet. Saving adds it for the whole team."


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


async def first_note(frame, text: str = "I only find out a machine stopped when I walk past it.") -> None:
    await go(frame, "notes", every=True)
    await frame.locator("#view").get_by_role("button", name="Add note", exact=True).first.click()
    sheet = frame.locator("dialog.sheet[open]")
    await sheet.get_by_label("What did the source say?").fill(text)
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
    assert not page.store.E and not page.store.posts and not named(page.store)
    # the draft is whole, also after a reload, and is saved once the owner has added the type
    await page.reload()
    give(page.store, "Notes Document")
    page, frame, _ = await pages.again("notes")
    await expect(frame.get_by_text("I only find out a machine stopped when I walk past it.").first).to_be_visible()
    await save(frame)
    assert labels(page, item(page, "EX.1")) == ["Notes Document"] and item(page, "EX.1.1")
