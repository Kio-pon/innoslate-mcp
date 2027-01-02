"""The page with every project a coach can open."""
from __future__ import annotations

import time

import samples
import samples_standard as standard

from fake_innoslate import OTHER, PID, USER
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_standard import APP



# ------------------------------------------------------------ every project, for a coach

def cell(row, head: str):
    return row.locator(f'td[data-label="{head}"]')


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
    await expect(cell(first, "Open issues and risks")).to_contain_text("1 issue")
    await expect(cell(first, "Innoslate's checker")).to_contain_text("1 warning")
    await expect(cell(f.locator("tr[data-project='101']"), "Missing now")).to_have_text("Couldn't read")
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
    await expect(f.locator("tr[data-project]").first.locator("td").nth(4)).not_to_have_text("Reading...")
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
    await expect(cell(rows, "Innoslate's checker")).to_have_text("Couldn't run")
    await f.get_by_label("Find a project").fill("mini")
    await expect(f.locator("#pr-list")).to_contain_text("No project fits these filters.")


async def test_a_student_has_no_such_page(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "overview")
    await expect(f.locator("[data-page=projects]")).to_have_count(0)


# ------------------------------------------------------------ what is behind the numbers

WEEK = 7 * 86400000


def a_coach(fill):
    def made(store):
        i = fill(store)
        store.email, store.members = "coach@habib.edu.pk", {PID: {USER: 1, "teammate": 2}, OTHER: {USER: 3, "teammate": 2}}
        return i
    return made


async def test_the_numbers_are_those_of_the_project_itself(pages):  # noqa: F811
    _, f, js = await pages(a_coach(standard.faulty), "projects")
    row = f.locator(f"tr[data-project='{PID}']")
    await expect(cell(row, "Missing now")).not_to_have_text("Reading...")
    numbers = await row.locator("td").all_text_contents()
    await js.evaluate(APP)
    there = await js.evaluate("""() => { const l = Gaps.find(app), { g, S } = app.ctx, gate = Handin.next(app).gate;
        return [l.filter(x => !x.due).length, l.filter(x => x.due && x.due <= gate).length, Gaps.tbds(g, S), gate, ['issues', 'risks'].map(k => g.lists[k].filter(e => g.isOpen(e)).length)]; }""")
    assert there[0] and there[1] and there[2], there
    assert numbers[:3] == [str(there[0]), f"{there[1]}Gate {there[3]}", str(there[2])], (numbers, there)
    assert numbers[3].startswith(f"{there[4][0]} issues, {there[4][1]} risks") and numbers[3].endswith("without a ticket"), numbers
    await go(f, "projects")
    await f.get_by_label("Result").select_option("now")
    await expect(row).to_be_visible()


async def test_details_name_what_is_missing_and_show_each_week(pages):  # noqa: F811
    """Two changes three weeks ago, one of them the sentence that lost its TBD, and none since."""
    def fill(store):
        i, then = standard.clean(store), int(time.time() * 1000) - 3 * WEEK
        for e in store.E.values():
            e["created"] = e["modified"] = then - 20 * WEEK
        now = store.E[i["s1"]]["description"]
        store.E[i["s1"]]["description"] = "The system shall note TBD % of the items that cross the door."
        store.rewrite(i["s1"], then, description=now)
        store.rewrite(i["s2"], then + 1000, name="Crossings of a day")
        return i
    _, f, _ = await pages(a_coach(fill), "projects")
    name = f.locator(f"tr[data-project='{PID}'] th button").last
    await expect(name).to_have_attribute("aria-expanded", "false")
    await name.click()
    box = f.locator(f"#pr-more-{PID}")
    await expect(box.locator("section").nth(0)).to_contain_text("Nothing")
    await expect(box.locator("section").nth(2)).to_contain_text("RSK.1 Tag masked by metal LD-1")
    weeks = box.locator(".pr-weeks tbody tr")
    await expect(weeks).to_have_count(8)
    told = [[await weeks.nth(w).locator("td").nth(c).text_content() for c in (0, 3)] for w in range(8)]   # items changed, TBDs
    assert told == [["0", "0"]] * 3 + [["2", "0"]] + [["0", "1"]] * 4, told
    await name.click()
    await expect(box).to_be_hidden()


async def test_another_projects_settings_stay_there(pages):  # noqa: F811
    _, f, js = await pages(a_coach(standard.clean), "projects")
    await expect(cell(f.locator(f"tr[data-project='{OTHER}']"), "Missing now")).not_to_have_text("Reading...")
    await js.evaluate(APP)
    told = await js.evaluate("""() => { const names = () => [KINDS(), Settings.now().set]; function KINDS() { return [Chain.own('SR.1'), !!Chain.CHECKS.A1.off, JSON.stringify(Chain.KINDS.scenarios)]; }
        const was = JSON.stringify(names()), doc = { id: 1e6, name: Settings.NAME, number: '', html: Settings.write({ prefixes: { SR: 'REQ' }, checks: { A1: { off: true } } }), labelIds: [], attrs: {}, rels: [], diagrams: {} };
        const inside = Settings.during([...app.model.items, doc], () => KINDS()); Chain.fit(app.ctx.S);
        return [inside.slice(0, 2), was === JSON.stringify(names())]; }""")
    assert told == [["REQ.1", True], True]
