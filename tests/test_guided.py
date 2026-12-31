"""The way through a project for somebody nobody has explained it to: what is open, what comes next, and that the pages agree with each other."""
from __future__ import annotations

import re

import samples
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_comments import said
from test_jira_tickets import door, ready, world  # noqa: F401
from test_project_sizes import CHECK, SIZES

PROJECT = "Dashboard Mini Project"   # what the stand-in calls its project

def one_need(store) -> dict:
    """A need that says where it comes from, in its document."""
    a, i = store.add, {}
    i["un"] = a("Artifact", "UN.1", "User Needs Document", labels=["Requirements Document"])
    i["talk"] = a("Artifact", "INT.1", "Interview with a supervisor", "Nobody told me the machine had stopped.")
    i["need"] = a("Statement", "UN.1.1", "Know when a machine stops", "Supervisors need to know when a machine stops.", links=[("sourced by", i["un"]), ("sourced by", i["talk"])])
    return i


def one_requirement(store) -> dict:
    i, a = one_need(store), store.add
    i["sr"] = a("Artifact", "SR.1", "Stakeholder Requirements Document", labels=["Requirements Document"])
    i["req"] = a("Requirement", "SR.1.1", "Alert within 5 seconds", "The system shall alert the supervisor within 5 seconds.", ["Performance Requirement"], links=[("sourced by", i["sr"]), ("traced from", i["need"])])
    return i


async def test_home_and_missing_links_say_the_same(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "overview")
    await expect(f.locator("[data-stage=needs]")).to_contain_text("4 to fix")   # it said "Complete" while three pages listed these four
    await f.locator("#next-list").get_by_role("button", name="Show all: 4 user needs have no source.").click()
    await expect(f.locator("#view")).to_contain_text("4 user needs have no source")
    await expect(f.locator("#pages [aria-current]")).to_have_attribute("data-page", "check")   # Missing links is a tab of it
    await expect(f.locator(".page-tabs [aria-current]")).to_have_text("Missing links")


async def test_the_next_step_follows_the_course(pages):  # noqa: F811
    """After the first requirement the lectures go on to its check, then to scenarios. System requirements belong to the next gate."""
    _, f, _ = await pages(one_requirement, "overview")
    steps = [x.split("\n")[0] for x in await f.locator("#next-list li").all_inner_texts()]
    assert steps == ["Add a check for SR.1.1 Alert within 5 seconds", "Draw the context diagram as things are today", "Add first scenario"]
    assert await f.locator("#next-list .main").count() == 1
    await go(f, "requirements")   # and what belongs to a later stage is no warning yet
    await expect(f.locator("#view .it-foot", has_text="No system requirement")).to_be_visible()
    await expect(f.locator("#view .it-foot .warn")).to_have_count(0)


async def test_each_kind_of_diagram_opens_when_its_time_has_come(pages):  # noqa: F811
    """With one need there is a context diagram and a scenario to draw. The others say what is missing, on the page and in the window."""
    page, f, _ = await pages(one_need, "overview")
    await expect(f.locator("#next-list li", has_text="Draw the context diagram as things are today")).to_have_count(1)
    await go(f, "diagrams")
    ways = f.locator(".dg-way")
    assert [x.replace("\n\n", "\n").split("\n")[-1] for x in await ways.all_inner_texts()] == ["Draw", "Draw", "Opens when you have a function. Go to functions", "Opens when you have a scenario. Go to scenarios"]
    await ways.filter(has_text="Context diagram").get_by_role("button", name="Draw").click()
    d = f.get_by_role("dialog", name="New diagram")
    await d.get_by_label("What to draw").select_option(label="Inside a part")
    await expect(d).to_contain_text("Opens when you have a function.")
    await expect(d.get_by_role("button", name="Start drawing")).to_be_disabled()
    await d.get_by_label("What to draw").select_option(label="Context diagram")
    await expect(d.get_by_label("Name")).to_have_value("Context Diagram for As-is Architecture")
    await d.get_by_role("button", name="Start drawing").click()
    await expect(f.locator("#pages [aria-current]")).to_have_attribute("data-page", "diagrams")
    await f.locator(".dw-stage").focus()
    for name in ("Machine", "Supervisor"):
        await f.locator(".dw-palette button", has_text="Person or thing").click()
        await f.locator(".dw-name").fill(name)
        await f.locator(".dw-name").press("Enter")
    await go(f, "overview")   # it is begun, so Home goes on to the second one
    await expect(f.locator("#next-list")).not_to_contain_text("as things are today")
    await expect(f.locator("#next-list li", has_text="Draw the context diagram with your system in it")).to_have_count(1)


async def test_diagrams_wait_for_the_first_need(pages):  # noqa: F811
    """An old address opens the page before its time. It says one thing once, with one way on."""
    _, f, inner = await pages(samples.empty, "overview")
    await inner.evaluate("dispatchEvent(new PopStateEvent('popstate', { state: { view: 'diagrams', params: {} } }))")
    await expect(f.get_by_role("heading", name="Opens when you have a user need")).to_be_visible()
    assert await f.locator("#view button").all_inner_texts() == ["Go to user needs"]
    await f.locator("#view .main").click()
    await expect(f.get_by_role("heading", name="User needs", level=1)).to_be_visible()


async def test_a_page_seen_while_empty_asks_for_the_right_thing_later(pages):  # noqa: F811
    """The verification plan kept asking for a system requirement after the first stakeholder requirement was there."""
    page, f, _ = await pages(samples.empty, "overview")
    await go(f, "checks")
    await expect(f.locator("#lk-from")).to_have_count(0)
    i = one_requirement(page.store)
    page.store.save([page.store.E[i["req"]]], "teammate")
    await go(f, "overview")
    await f.locator("#reload").click()
    await expect(f.locator("[data-page=requirements] .n")).to_have_text("1")
    await go(f, "checks")
    await expect(f.locator("#lk-from")).to_have_value("requirements")
    await expect(f.locator("#view .lk")).to_contain_text("Alert within 5 seconds")


async def test_connected_without_a_project_is_not_told_to_sign_in(world):  # noqa: F811
    w = world
    w.store.comments = []
    said(w, "iss", "Say how much memory.", "CAP-1")
    w.teammate(w.ids["iss"])
    await w.open("comments")
    await expect(w.frame.locator("#view")).to_contain_text("Pick your team's Jira project to see it.")
    await expect(w.frame.get_by_role("button", name="Sign in with Jira")).to_have_count(0)
    await w.frame.get_by_role("button", name="Pick a Jira project").first.click()
    await w.frame.get_by_role("combobox", name="Jira project").wait_for()


async def reopen(w):
    """The dashboard again, on the page it picks itself."""
    await w.page.goto(w.innoslate.project_url)
    await w.page.get_by_role("button", name="Project overview").click()
    w.frame = w.page.frame_locator("iframe[title='Project overview']")
    await w.frame.locator("#work").wait_for()
    w.inner = next(f for f in w.page.frames if f.url.startswith("chrome-extension://"))
    return w.frame


async def as_new(w):
    """A browser the dashboard was never opened in."""
    await w.inner.evaluate("localStorage.clear()")
    return await reopen(w)


async def test_the_first_visit(world):  # noqa: F811
    """What is where, then the Jira project. Once."""
    w = world
    w.jira.email = "name@habib.edu.pk"
    f = await as_new(w)
    await expect(f.get_by_role("heading", name="Welcome", level=1)).to_be_visible()
    assert await f.locator("#view .main").count() == 1
    await expect(f.get_by_text("Review shows what needs you")).to_be_visible()
    await f.locator("#welcome-start").click()
    await expect(f.get_by_role("heading", name="Pick your team's Jira project", level=1)).to_be_focused()
    await f.get_by_role("combobox", name="Jira project").select_option("CAP")   # signing in is not enough, the tickets need a place
    await f.locator("#jira-connection").get_by_role("button", name="Use this project").click()
    await expect(f.get_by_role("heading", name="Jira is connected")).to_be_visible()
    await f.get_by_role("button", name="Start", exact=True).click()
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()
    f = await reopen(w)
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()


async def test_the_welcome_fits_every_window(world):  # noqa: F811
    f = await as_new(world)
    for heading, button in (("Welcome", "Pick Jira project"), ("Pick your team's Jira project", None)):
        await f.get_by_role("heading", name=heading, level=1).wait_for()
        for width, height in SIZES:
            await world.page.set_viewport_size({"width": width, "height": height})
            await world.inner.wait_for_timeout(40)
            assert not (faults := await world.inner.evaluate(CHECK)), f"{heading} at {width}: {faults[:4]}"
        if button:
            await f.get_by_role("button", name=button).click()


async def test_whoever_used_it_before_is_only_asked_about_jira(world):  # noqa: F811
    w = world
    await w.inner.evaluate("localStorage.removeItem('dashboard-welcome')")   # as if the page did not exist when they started
    f = await reopen(w)
    await expect(f.get_by_role("heading", name="Pick your team's Jira project", level=1)).to_be_visible()
    await f.get_by_role("button", name="Not now").click()
    await expect(f.get_by_role("heading", name=PROJECT, level=1)).to_be_visible()
    await expect(f.locator("#jira-reminder")).to_have_count(0)   # it was asked a moment ago
    await w.inner.evaluate("localStorage.setItem('dashboard-jira-reminder', Date.now() - 1000)")
    f = await reopen(w)
    await expect(f.locator("#jira-reminder")).to_contain_text("Pick your team's Jira project.")   # a week later
    await f.locator("#jira-reminder").get_by_role("button", name="Not now").click()
    await expect(f.locator("#jira-reminder")).to_have_count(0)
    f = await reopen(w)
    await expect(f.get_by_role("heading", name=PROJECT, level=1)).to_be_visible()
    await expect(f.locator("#jira-reminder")).to_have_count(0)


async def test_home_says_where_you_stand_then_what_waits_then_what_to_do(door):  # noqa: F811
    """The order that was asked for. Every panel stays, one under the other, and the title is the name of the project and nothing else."""
    w = door
    w.ids = {**w.ids, **one_need(w.store)}
    said(w, "need", "Name the machine.")
    await w.open("jira")
    await w.inner.evaluate("localStorage.setItem('dashboard-jira-reminder', Date.now() - 1000)")
    f = await reopen(w)
    await go(f, "overview")
    await expect(f.locator("#view > header h1")).to_have_text(PROJECT)
    await expect(f.locator("#view > header p")).to_have_count(0)
    await expect(f.locator("#view")).not_to_contain_text("all the way through validation")
    tops = [(await f.locator(x).bounding_box())["y"] for x in ("#stages", "#jira-reminder", "#comments", "#next-list", "#next-gate")]
    assert tops == sorted(tops) and len(set(tops)) == 5
    assert await f.locator("#view > section h2").all_inner_texts() == ["Your project so far", "Open comments (1)", "Do this next"]


async def test_a_browser_connected_to_jira_already_is_asked_nothing(ready):  # noqa: F811
    w = ready
    await w.inner.evaluate("localStorage.removeItem('dashboard-welcome')")
    f = await reopen(w)
    await expect(f.get_by_role("heading", name=PROJECT, level=1)).to_be_visible()
    await expect(f.locator("#jira-reminder")).to_have_count(0)
    await go(f, "guide")
    await f.get_by_role("button", name="Show the welcome page").click()   # and it can be read again
    await expect(f.get_by_role("heading", name="Welcome", level=1)).to_be_visible()


async def test_going_elsewhere_ends_the_welcome(world):  # noqa: F811
    f = await as_new(world)
    await f.get_by_role("heading", name="Welcome", level=1).wait_for()
    await go(f, "needs")
    f = await reopen(world)
    await expect(f.get_by_role("heading", name=PROJECT, level=1)).to_be_visible()


async def test_the_search_finds_pages_and_other_spellings(pages):  # noqa: F811
    _, f, _ = await pages(samples.chain, "needs")
    find, hits = f.get_by_role("combobox", name="Find anything in the project"), f.locator("#find [role=option]")
    await find.fill("wifi")   # the item says Wi-Fi
    await expect(hits.first).to_contain_text("CN.1")
    await find.fill("UN.1")   # the document with exactly this number, then what begins with it
    await expect(hits.first).to_contain_text("User Needs Document")
    await find.fill("matrix")
    await expect(hits.first).to_have_text("Page How it links: traceability matrix")
    await find.press("Enter")
    await expect(f.locator(".page-tabs [aria-current]")).to_have_text("Traceability matrix")
