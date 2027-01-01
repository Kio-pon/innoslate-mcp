"""What Innoslate's own checker flags, read only: the page inside a project, and the page with every project for a coach."""
from __future__ import annotations

import pytest
import samples
import samples_standard as standard
from fake_innoslate import OTHER, PID, USER
from page_list import go
from playwright.async_api import expect
from test_settings import an_owner_who_may_look_as_both, coach  # noqa: F401
from project_pages import pages  # noqa: F401


def flagged(store):
    """Two scenarios without a number, one of them ignored by hand, an item that is gone, and a requirement that names a part."""
    i = standard.clean(store)
    store.E[i["sc1"]]["metadata"] = {"intelligence_ignore_Action.4": True}
    store.checker = {"Action.4": [i["sc1"], i["read"], 999999], "Requirement.1": [(i["s2"], [i["ast"]], "Reader")], "Global.6": [i["un"]], "Action.18": [i["read"]]}
    return i


async def test_the_page_shows_what_the_checker_flags(pages):  # noqa: F811
    page, f, _ = await pages(flagged, "checker")
    box = f.locator("#view")
    await expect(box.get_by_role("heading", name="1 action has no number")).to_be_visible()   # not the ignored one, and not the one that is gone
    await expect(box.get_by_role("heading", name="1 requirement names an item it isn't linked to")).to_be_visible()
    await expect(box.get_by_role("heading", name="2 errors")).to_be_visible()   # as Innoslate ships it: Requirement.1 and Action.18
    await expect(box.get_by_role("heading", name="2 warnings")).to_be_visible()
    pid, ask = page.store.checker_asked[-1]
    assert pid == PID and "Action.18" in ask["errorsToCheck"] and "Global.6" in ask["warningsToCheck"] and ask["ignoresToCheck"] == [] and "Action.14" not in ask["errorsToCheck"] + ask["warningsToCheck"]
    await box.locator("[data-check='Requirement.1'] button.open").click()
    await expect(f.locator("#view h1")).to_contain_text("SYS.1.2")
    assert len(page.store.checker_asked) == 1


async def test_the_settings_that_differ_from_the_standard(pages):  # noqa: F811
    page, f, _ = await pages(flagged, "checker")
    box = f.locator("#ic-set")
    await f.locator("#view-as").select_option("student")
    await go(f, "checker")
    await expect(f.locator("#view h3").first).to_be_visible()
    await expect(box).to_have_count(0)   # a student cannot change them
    await coach(f)
    await go(f, "checker")
    await box.locator("summary").click()
    row = box.locator("tr[data-check='Global.6']")
    await expect(row).to_contain_text("Items that are linked to nothing")
    await expect(row.locator("td")).to_have_text(["Warning", "Error"])
    await expect(box.locator("tr[data-check='Action.14']")).to_have_count(0)   # not run is as good as ignored
    await expect(box.locator("tr[data-check='IO.5']")).to_have_count(0)   # as it should be
    page.store.preferences = {"INTELLIGENCE_ERRORS_TO_CHECK": ["Global.6", "Asset.13", "Conduit.5", "Conduit.6", "Conduit.8"], "INTELLIGENCE_WARNINGS_TO_CHECK": ["IO.5", "IO.6", "IO.7", "Conduit.9", "Requirement.1"], "INTELLIGENCE_IGNORES_TO_CHECK": []}
    await f.locator("#ic-again").click()
    await expect(f.locator("#view").get_by_role("heading", name="1 error", exact=True)).to_be_visible()   # the severities of the project count
    await expect(box).to_have_count(0)   # nothing left to tell


async def test_an_older_project_has_no_settings_to_match(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "checker")
    await expect(f.locator("#view")).to_contain_text("Nothing flagged")
    await expect(f.locator("#ic-set")).to_have_count(0)


async def test_a_checker_that_may_not_run(pages):  # noqa: F811
    def no(store):
        i = flagged(store)
        store.checker = None
        return i
    page, f, _ = await pages(no, "checker")
    await expect(f.locator("#view")).to_contain_text("Your Innoslate account can't run the checker in this project.")
    page.store.checker = {}
    await f.locator("#ic-again").click()
    await expect(f.locator("#view")).to_contain_text("Nothing flagged")


async def test_a_long_list_is_read_by_class(pages):  # noqa: F811
    def many(store):
        i = standard.clean(store)
        ids = [store.add("Action", f"ACT.1.9.{n}", f"step {n}") for n in range(150)]
        store.checker = {"Action.7": ids}
        return i
    page, f, _ = await pages(many, "checker")
    page.store.gets.clear()
    await f.locator("#ic-again").click()
    await expect(f.get_by_role("heading", name="150 actions have only one step inside")).to_be_visible()
    assert sum("/entities/" in g for g in page.store.gets) < 20
    await f.get_by_role("button", name="Show all 150").click()
    await expect(f.locator("[data-check='Action.7'] .ck-item")).to_have_count(60)
