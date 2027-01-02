"""One press gives a new project what every project starts with, and nothing it has already."""
from __future__ import annotations

import samples
import samples_standard as standard

from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_project_naming import teammate

DOCS = ["SD.1 List of Stakeholders", "UN.1 User Needs Document", "SR.1 Stakeholder Requirements Document", "SYS.1 System Requirements Document", "SUBSYS.1 Subsystem Requirements Document",
        "VR.1 Stakeholder Verification Requirements", "VR.2 System Verification Requirements", "VR.3 Subsystem Verification Requirements", "TS.1 Test Plan"]
REST = ["OCD.1 Context Diagram for As-is Architecture", "OCD.2 Context Diagram for To-be Architecture"]


def bare(store):
    """What Innoslate itself gives: no item, and none of the types a team adds."""
    return {}


def types(store):
    return {x["name"] for x in store.schema["labels"]}


async def save(f):
    await f.get_by_role("button", name="Preview and save").click()
    await expect(f.get_by_role("button", name="Save to Innoslate")).to_be_enabled()


async def test_an_empty_project_gets_all_of_it(pages):  # noqa: F811
    page, f, _ = await pages(bare, "overview")
    await expect(f.locator("#set-up")).to_contain_text("9 documents, 2 context diagrams, ACT.1 and 2 types")
    await f.locator("#set-up-open").click()
    box = f.get_by_role("dialog")
    await expect(box.locator("#set-up-list li")).to_have_text([*DOCS, *REST, 'The type "Scenario" for Action items', 'The type "Selected Component" for Asset items'])
    await box.get_by_role("button", name="Add to draft").click()
    await expect(box).to_contain_text("Name ACT.1 first.")
    await box.get_by_label("Name of ACT.1").fill("Run the loading bay")
    await box.get_by_role("button", name="Add to draft").click()
    await expect(f.locator("#set-up")).to_have_count(0)
    assert not page.store.E, "only the draft has it so far"
    await save(f)
    await expect(f.get_by_role("dialog")).to_contain_text('The type "Scenario" for Action items')
    await f.get_by_role("button", name="Save to Innoslate").click()
    await expect(f.get_by_role("heading", name="Saved")).to_be_visible()
    items = {f"{e['number']} {e['name']}": e for e in page.store.E.values()}
    assert set(items) == {*DOCS, *REST, "ACT.1 Run the loading bay"}
    assert {"Scenario", "Selected Component", "Notes Document"} <= types(page.store)
    assert not items["ACT.1 Run the loading bay"]["labelIds"], "ACT.1 is no scenario"
    await f.get_by_role("button", name="Done", exact=True).click()
    await go(f, "documents")
    await expect(f.locator("#set-up")).to_have_count(0)


async def test_only_what_is_missing(pages):  # noqa: F811
    """The template's own documents are there under their numbers, one of them with another name, and one type is not."""
    def fill(store):
        i = standard.clean(store)
        store.E[i["un"]]["name"] = "Needs of the yard"
        store.schema["labels"] = [x for x in store.schema["labels"] if x["name"] != "Selected Component"]
        for e in store.E.values():
            e["labelIds"] = [x for x in e["labelIds"] if x != 9002]
        store.delete(next(k for k, e in store.E.items() if e["number"] == "VR.3"), 1)
        return i
    page, f, _ = await pages(fill, "documents")
    before = {k: e["version"] for k, e in page.store.E.items()}
    await expect(f.locator("#set-up")).to_contain_text("1 document and 1 type")
    await f.locator("#set-up-open").click()
    await expect(f.locator("#set-up-list li")).to_have_text([DOCS[7], 'The type "Selected Component" for Asset items'])
    await expect(f.get_by_role("dialog").locator("input")).to_have_count(0)
    await f.get_by_role("button", name="Add to draft").click()
    await save(f)
    await f.get_by_role("button", name="Save to Innoslate").click()
    await expect(f.get_by_role("heading", name="Saved")).to_be_visible()
    new = [e for k, e in page.store.E.items() if k not in before]
    assert [(e["number"], e["name"]) for e in new] == [("VR.3", "Subsystem Verification Requirements")]
    assert all(page.store.E[k]["version"] == v for k, v in before.items()), "nothing that was there is touched"
    assert "Selected Component" in types(page.store)


async def test_a_type_alone_and_an_account_that_may_not_add_it(pages):  # noqa: F811
    def fill(store):
        i = standard.clean(store)
        store.schema["labels"] = [x for x in store.schema["labels"] if x["name"] != "Selected Component"]
        for e in store.E.values():
            e["labelIds"] = [x for x in e["labelIds"] if x != 9002]
        store.may_change_schema = False
        return i
    page, f, _ = await pages(fill, "documents")
    await f.locator("#set-up-open").click()
    await f.get_by_role("button", name="Add to draft").click()
    await save(f)
    await f.get_by_role("button", name="Save to Innoslate").click()
    await expect(f.get_by_role("dialog")).to_contain_text("New Label, class Asset")
    page.store.may_change_schema = True
    await f.get_by_role("dialog").locator(".acts .main").click()
    await expect(f.get_by_role("heading", name="Saved")).to_be_visible()
    assert "Selected Component" in types(page.store)
    await expect(f.locator("#set-up")).to_have_count(0)


async def test_an_older_project_is_left_alone(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "documents")
    await expect(f.get_by_role("button", name="New document")).to_be_visible()
    await expect(f.locator("#set-up")).to_have_count(0)


def coach_sets_up(store, text=""):
    """Somebody else saves the set-up while this page is open: an empty list of stakeholders and an empty document for the needs."""
    return [teammate(store, "Artifact", "SD.1", "List of Stakeholders", text), teammate(store, "Artifact", "UN.1", "User Needs Document")]


async def two_at_once(pages, text=""):
    page, f, js = await pages(bare, "people")
    await f.get_by_role("button", name="Add first stakeholder").click()
    await f.get_by_label("Who is it?").fill("Night nurse")
    await f.get_by_role("dialog").get_by_role("button", name="Add stakeholder").click()
    sd, _ = coach_sets_up(page.store, text)
    await f.get_by_role("button", name="Preview and save").click()
    await expect(f.get_by_role("dialog")).to_contain_text("teammate made SD.1 List of Stakeholders meanwhile, so yours goes into that one. 1 change ready to save.")
    await f.get_by_role("button", name="Save to Innoslate").click()
    await expect(f.get_by_role("heading", name="Saved")).to_be_visible()
    lists = [e for e in page.store.E.values() if e["number"].startswith("SD.")]
    assert [e["id"] for e in lists] == [sd], "one list, not a second one under the next number"
    return lists[0]["description"]


async def test_a_list_started_while_the_coach_sets_the_project_up(pages):  # noqa: F811
    assert "Night nurse" in await two_at_once(pages)


async def test_two_lists_at_once_become_one(pages):  # noqa: F811
    was = "<table><thead><tr><th>Stakeholder</th><th>What they have to do with the project</th></tr></thead><tbody><tr><td>Store officer</td><td>Pays.</td></tr></tbody></table>"
    html = await two_at_once(pages, was)
    assert html.index("Store officer") < html.index("Night nurse") and html.count("<table") == 1


async def test_a_need_goes_into_the_document_somebody_just_made(pages):  # noqa: F811
    page, f, _ = await pages(bare, "needs")
    await f.get_by_role("button", name="Add several").click()
    await f.get_by_role("dialog").locator("textarea").first.fill("The nurse needs to know when the fridge gets warm.")
    await f.get_by_role("dialog").locator(".acts .main").click()
    _, un = coach_sets_up(page.store)
    await f.get_by_role("button", name="Preview and save").click()
    await expect(f.get_by_role("dialog")).to_contain_text("teammate made UN.1 User Needs Document meanwhile, so yours goes into that one.")
    await f.get_by_role("button", name="Save to Innoslate").click()
    await expect(f.get_by_role("heading", name="Saved")).to_be_visible()
    docs = [e for e in page.store.E.values() if e["name"] == "User Needs Document"]
    need = next(e for e in page.store.E.values() if e["number"] == "UN.1.1")
    assert [e["id"] for e in docs] == [un] and any(r["targetId"] == un for r in need["rels"]), "the need hangs in the document that was there first"
