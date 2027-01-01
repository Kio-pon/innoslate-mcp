"""The page with every project a coach can open."""
from __future__ import annotations

import samples

from fake_innoslate import OTHER, PID, USER
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401



# ------------------------------------------------------------ every project, for a coach

def class_of(n):
    """A coach with two projects that can be read, and n more that only have a row."""
    def fill(store):
        i = samples.chain(store)
        store.email = "coach@habib.edu.pk"
        store.members = {PID: {USER: 1, "teammate": 2}, OTHER: {USER: 3, "teammate": 2}, **{100 + k: {USER: 3 if k % 2 else 4} for k in range(n)}}
        store.projects = [{"id": 100 + k, "name": f"Team {k + 1:02}", "folder": 7 if k < 3 else None} for k in range(n)]   # only the id and the name are sure to be there
        store.checker = {"Action.18": [i["f1"]] if "f1" in i else [], "Global.6": [next(iter(store.E))]}
        return i
    return fill


async def test_every_project_with_its_issues_and_findings(pages):  # noqa: F811
    page, f, js = await pages(class_of(2), "projects")
    rows = f.locator("tr[data-project]")
    await expect(rows).to_have_count(3)   # Team 01 can only be looked at, and is left out at first
    first = f.locator(f"tr[data-project='{OTHER}']")
    await expect(first).to_contain_text("Second Mini Project")
    await expect(first).to_contain_text("Reviewer")
    await expect(first.locator("td").nth(0)).to_have_text("1")
    await expect(first.locator("td").nth(1)).to_contain_text("1 warning")
    await expect(f.locator("tr[data-project='101'] td").nth(0)).to_have_text("Couldn't read")
    await f.get_by_label("Your role").select_option("all")
    await expect(rows).to_have_count(4)
    await f.get_by_label("Find a project").fill("mini")
    await expect(rows).to_have_count(2)
    await first.get_by_role("button", name="Open Second Mini Project").click()
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()
    await expect(f.locator("#view")).to_contain_text("Second Mini Project")
    assert await js.evaluate("() => new URLSearchParams(location.search).get('home').endsWith('/p/%d')" % OTHER)
    await f.get_by_role("button", name="Back to Innoslate").click()   # to the project that was opened, not to the one it started from
    await page.wait_for_url(f"**/p/{OTHER}/dashboard")


async def test_only_rows_on_screen_are_read(pages):  # noqa: F811
    page, f, _ = await pages(class_of(90), "projects")
    await expect(f.locator("tr[data-project]")).to_have_count(20)
    await expect(f.locator("#pr-said")).to_have_text("20 of 47 projects")
    await expect(f.locator("tr[data-project]").first.locator("td").nth(1)).not_to_have_text("Reading...")
    asked = {p for p, _ in page.store.checker_asked}
    assert 0 < len(asked) < 20
    await f.get_by_role("button", name="Show 20 more").click()
    await expect(f.locator("tr[data-project]")).to_have_count(40)


async def test_a_filter_on_the_result(pages):  # noqa: F811
    """A row leaves once its project turns out not to fit, and one that can't be read stays."""
    page, f, _ = await pages(class_of(2), "projects")
    rows = f.locator("tr[data-project]")
    await expect(rows).to_have_count(3)
    await f.get_by_label("Result").select_option("any")
    await expect(rows).to_have_count(3)
    page.store.checker = {}
    await f.get_by_role("button", name="Read the projects again").click()
    await expect(rows).to_have_count(1)
    await expect(f.locator("#pr-said")).to_have_text("1 project")
    await expect(rows.locator("td").nth(1)).to_have_text("Couldn't run")
    await f.get_by_label("Find a project").fill("mini")
    await expect(f.locator("#pr-list")).to_contain_text("No project fits these filters.")


async def test_a_student_has_no_such_page(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "overview")
    await expect(f.locator("[data-page=projects]")).to_have_count(0)
