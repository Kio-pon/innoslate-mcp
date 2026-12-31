"""The Jira page: what needs a look this week, a disconnect nobody presses by accident, and a sign-in that lasts. On the same stand-ins as test_jira_tickets.py."""
from __future__ import annotations

import asyncio
import re
import time
from datetime import date, timedelta

import pytest
from fake_jira import JiraStore
from page_list import go
from playwright.async_api import expect
from test_jira_tickets import SITE, door, ready, world  # noqa: F401  (fixtures)

REFRESH = re.compile(r"^/refresh$")


def on(days: int) -> str:
    return (date.today() + timedelta(days)).isoformat()


def ticket(w, item: str, **more) -> str:
    """A ticket in Jira that this item names."""
    e = w.store.E[w.ids[item]]
    key = w.jira.seed_issue("CAP", f"{e['number']} {e['name']}", **more)
    w.teammate(w.ids[item], description=f"<p>{SITE}/browse/{key}</p><p>Words.</p>")
    return key


@pytest.fixture
async def week(ready):
    """A week of work: one late, one closed there and open here, one settled here and open there, one shut on both sides, one gone."""
    w = ready
    w.ids["fine"] = w.store.add("Issue", "ISS.3", "Not due yet", "Words.", attrs={"Status": "Open"})
    w.ids["gone"] = w.store.add("Issue", "ISS.4", "Ticket somebody deleted", "Words.", attrs={"Status": "Open"})
    ticket(w, "iss", assignee_id="acc-1", duedate=on(-3))
    ticket(w, "risk", assignee_id="acc-2", duedate=on(4), status="Done")
    ticket(w, "settled", assignee_id="acc-2", duedate=on(30))
    ticket(w, "answered", assignee_id="acc-1", duedate=on(-30), status="Done")
    ticket(w, "fine", assignee_id="acc-1", duedate=on(1))
    w.jira.delete(ticket(w, "gone"))
    await w.open("jira")
    await w.frame.get_by_role("button", name="Open (5)").click()   # it starts with their own
    return w


def rows(w):
    return w.frame.locator(".jt-row[data-id]")


async def test_what_presses_most_comes_first(week):
    w = week
    await expect(rows(w).locator(".open")).to_have_text(["ISS.1 Event memory size", "ISS.4 Ticket somebody deleted", "RSK.1 Sensor drift", "RSK.2 Settled risk", "ISS.3 Not due yet"])
    say = [await rows(w).nth(i).inner_text() for i in range(5)]
    assert "3 days late" in say[0] and "Test Student" in say[0]
    assert "Not found in Jira" in say[1]
    assert "Closed in Jira, still open here" in say[2] and "late" not in say[2]
    assert "Settled here, still open in Jira" in say[3]
    assert "Tomorrow" in say[4] and "Closed" not in say[4]


async def test_a_student_sees_their_own_first(week):
    w = week
    await w.open("jira")
    await expect(w.frame.locator(".filter-tabs [aria-pressed=true]")).to_have_text("Mine (2)")
    await expect(rows(w).locator(".open")).to_have_text(["ISS.1 Event memory size", "ISS.3 Not due yet"])
    await go(w.frame, "overview")
    mine = w.frame.locator("#my-tickets")
    await expect(mine).to_contain_text("Your tickets (2)")
    await expect(mine).to_contain_text("1 late")
    await expect(mine.locator("li")).to_have_text(["ISS.1 Event memory sizeCAP-1, 3 days late", "ISS.3 Not due yetCAP-5, tomorrow"])
    await expect(w.frame.locator("#next-list")).to_have_count(0)   # a project without a single need shows them too
    await mine.get_by_role("button", name="Show your tickets").click()
    await expect(w.frame.locator(".filter-tabs [aria-pressed=true]")).to_have_text("Mine (2)")
    w.jira.me = "acc-2"
    await w.open("overview")
    await expect(mine.locator("li")).to_have_text(["RSK.2 Settled riskCAP-3, settled here, so close it in Jira"])
    w.jira.me = "acc-3"   # somebody without a ticket
    await w.open("jira")
    await expect(w.frame.locator(".filter-tabs [aria-pressed=true]")).to_have_text("Open (5)")
    await go(w.frame, "overview")
    await expect(mine).to_have_count(0)


async def test_the_tabs_and_the_owner(week):
    w = week
    tab = lambda name: w.frame.locator(".filter-tabs button", has_text=name)
    for name, n in (("Open", 5), ("Needs a look", 4), ("Mine", 2), ("Closed", 1)):
        await expect(tab(name)).to_have_text(f"{name} ({n})")
        await tab(name).click()
        await expect(tab(name)).to_have_attribute("aria-pressed", "true")
        await expect(rows(w)).to_have_count(n)
    await expect(rows(w)).to_contain_text("ISS.2 Answered question")
    await tab("Open").click()
    await w.frame.get_by_label("Owner").select_option(label="Second Member")
    await expect(rows(w).locator(".open")).to_have_text(["RSK.1 Sensor drift", "RSK.2 Settled risk"])


async def test_without_an_answer_the_last_one_stays(week):
    w = week
    w.jira.down = re.compile("bulkfetch")
    await w.frame.locator("#jira-reload").click()
    await expect(w.frame.locator(".jira-trouble")).to_contain_text("Below is what Jira said at")
    await expect(rows(w)).to_have_count(5)
    await expect(rows(w).first).to_contain_text("3 days late")
    w.jira.down = None
    await w.frame.get_by_role("button", name="Try again").click()
    await expect(w.frame.locator(".jira-trouble")).to_have_count(0)


async def test_no_project_is_picked_by_accident(world):
    w = world
    project, use = w.frame.get_by_role("combobox", name="Jira project"), w.frame.get_by_role("button", name="Use this project")
    await expect(project.locator("option")).to_have_text(["Pick a project", "Backup Project (ALT)", "Capstone Project (CAP)"])
    await expect(use).to_be_disabled()
    ticket(w, "iss")   # but where the tickets are already is no guess
    await w.open("jira")
    await expect(project).to_have_value("CAP")
    await expect(use).to_be_enabled()


async def test_changing_the_project_leaves_the_tickets_alone(week):
    w = week
    await w.frame.get_by_role("button", name="Change project").click()
    await expect(w.frame.get_by_role("combobox", name="Jira project")).to_have_value("CAP")
    await w.frame.get_by_role("button", name="Keep current project").click()
    await expect(w.frame.get_by_role("combobox", name="Jira project")).to_have_count(0)
    await w.frame.get_by_role("button", name="Change project").click()
    await w.frame.get_by_role("combobox", name="Jira project").select_option("ALT")
    await w.frame.get_by_role("button", name="Use this project").click()
    await expect(w.frame.locator("#jira-tickets")).to_contain_text("Tickets go to Backup Project (ALT) as Task.")
    await expect(rows(w)).to_have_count(5)


# ------------------------------------------------------------ disconnecting

async def test_disconnecting_takes_more_than_one_press(week):
    w = week
    out, d = w.frame.get_by_role("button", name="Disconnect Jira"), w.frame.locator("dialog[open]")
    before = {k: v["description"] for k, v in w.store.E.items()}, list(w.jira.issues)
    at_once = await w.inner.evaluate("async () => { [...document.querySelectorAll('button')].find(b => b.textContent === 'Disconnect Jira').click(); await new Promise(r => setTimeout(r, 300)); return document.getElementById('jira-out').disabled; }")
    assert at_once   # the second press of a double click finds nothing to press
    await w.page.keyboard.press("Escape")
    await expect(d).to_have_count(0)
    await out.dblclick()
    await expect(d.get_by_role("button", name="Disconnect", exact=True)).to_be_enabled()
    assert await w.kept()
    await w.page.keyboard.press("Escape")
    await expect(d).to_have_count(0)
    await out.click()
    await expect(d.get_by_role("button", name="Stay connected")).to_be_focused()
    for words in ("Signs you out of Jira in this browser, for all your Innoslate projects", "All tickets and their links to Innoslate", "until you remove it there"):
        await expect(d).to_contain_text(words)
    await expect(d.get_by_role("link", name="Connected apps")).to_have_attribute("href", "https://id.atlassian.com/manage-profile/apps")
    await w.page.keyboard.press("Enter")   # the key that is pressed without reading
    await expect(d).to_have_count(0)
    assert await w.kept()
    await out.click()
    await d.get_by_role("button", name="Disconnect", exact=True).click()
    await w.frame.get_by_role("heading", name="Sign in with Jira to open your project").wait_for()
    # and what the window said is what happened
    assert await w.kept() is None and await w.kept(f"jira-use:{await w.home()}")
    assert before == ({k: v["description"] for k, v in w.store.E.items()}, list(w.jira.issues))
    await w.connect()
    await w.frame.get_by_role("button", name="Open (5)").click()
    await expect(rows(w)).to_have_count(5)


# ------------------------------------------------------------ staying signed in

async def test_a_laptop_that_slept_for_days(week):
    """Closed, opened days later, and two windows at once: nobody signs in again, and the sign-in is renewed once."""
    w = week
    await w.keep(until=0)
    await w.context.close()
    w.jira.expire_access_tokens()
    w.jira.refresh_calls = 0
    await w.launch()
    other = await w.context.new_page()
    await w.open("jira")   # signs in to Innoslate, for both windows
    await w.keep(until=0)
    w.jira.expire_access_tokens()
    w.jira.refresh_calls, w.jira.slow = 0, [(REFRESH, 0.8)]
    await asyncio.gather(w.open("jira"), w.open("jira", other))
    for frame in (w.frame, other.frame_locator("iframe[title='Project overview']")):
        await frame.get_by_role("button", name="Open (5)").click()
        await expect(frame.locator(".jt-row[data-id]")).to_have_count(5)
    assert w.jira.refresh_calls == 1


@pytest.mark.parametrize("lost", ["the answer", "the request"])
async def test_going_offline_during_a_renewal(week, lost):
    """Atlassian may have used up the old token already. For 10 minutes it can be asked again."""
    w = week
    await w.keep(until=0)
    w.jira.refresh_calls = 0
    w.jira.inject(REFRESH.pattern, method="POST", drop=True, after_handle=lost == "the answer")
    out = await w.ask("sites")
    assert len(out) == 1, out
    assert w.jira.refresh_calls == (2 if lost == "the answer" else 1)
    assert (await w.kept())["refresh"] in w.jira.refresh_tokens


@pytest.mark.parametrize("status", [401, 403])
async def test_a_network_page_does_not_end_the_sign_in(week, status):
    """A school's network can answer in the server's place. Only Atlassian's own refusal counts."""
    w = week
    await w.keep(until=0)
    w.jira.inject(REFRESH.pattern, method="POST", status=status, body={"message": "Sign in to the network first"})
    said = await w.ask("sites")
    assert said["error"] and not said["gone"] and await w.kept()
    assert len(await w.ask("sites")) == 1


async def test_a_site_that_refuses_does_not_end_the_sign_in(week):
    w = week
    for _ in range(2):
        w.jira.inject("bulkfetch", status=401)
    said = await w.ask("tickets", home=await w.home(), keys=["CAP-1"])
    assert said["gone"] and "allow the site your team uses" in said["error"]
    assert await w.kept() and len(await w.ask("sites")) == 1


async def test_a_dashboard_without_jira_keeps_the_sign_in_alive(week):
    w = week
    await w.keep(until=0)
    w.jira.refresh_calls = 0
    await w.open("overview")
    for _ in range(50):
        if w.jira.refresh_calls:
            break
        await asyncio.sleep(0.1)
    assert w.jira.refresh_calls == 1
    await w.open("overview")
    await asyncio.sleep(1)
    assert w.jira.refresh_calls == 1   # and not at every opening


async def test_the_end_of_a_sign_in_is_said_and_mended(week):
    w = week
    w.jira.expire_access_tokens()
    w.jira.revoke_refresh_tokens()
    await w.frame.locator("#jira-reload").click()
    page = w.frame.locator(".jira-page")
    for words in ("Sign in with Jira again", "90 days without use", "are all still there", "6 items here already have a ticket"):
        await expect(page).to_contain_text(words)
    await w.page.goto(w.innoslate.project_url)   # the next time it is said before the dashboard opens
    await w.page.get_by_role("button", name="Project overview").click()
    await expect(w.frame.locator("#gate")).to_contain_text("Your sign-in ended on")
    await w.frame.locator("#gate-in").click()
    await w.frame.locator("#work").wait_for()
    await go(w.frame, "jira")
    await w.frame.get_by_role("button", name="Open (5)").click()
    await expect(rows(w)).to_have_count(5)   # straight back to the tickets, without picking a project again
    await expect(w.frame.locator("#jira-connection")).to_contain_text("Test Student")


async def test_nothing_about_a_person_is_saved(week):
    w = week
    await expect(w.frame.locator("#jira-connection")).to_contain_text("Test Student")
    kept = await w.worker.evaluate("async () => JSON.stringify(await chrome.storage.local.get(null))")
    assert "Test Student" not in kept and "acc-1" not in kept


# ------------------------------------------------------------ Jira says no, or not now

async def test_jira_asks_everybody_to_slow_down(week):
    """The wait Atlassian names is kept: nothing is asked in the meantime, and the page says how long it is."""
    w = week
    w.jira.rest_until = time.time() + 150
    await w.frame.locator("#jira-reload").click()
    await expect(w.frame.locator(".jira-trouble")).to_contain_text("Jira is busy right now. Try again in 3 minutes.")
    await expect(rows(w)).to_have_count(5)   # what was read before stays
    before = len(w.jira.requests)
    said = await w.ask("tickets", home=await w.home(), keys=["CAP-1"])
    assert "busy right now" in said["error"] and not said["gone"] and len(w.jira.requests) == before


async def test_a_short_wait_is_waited_out(week):
    w = week
    for status in (429, 503):
        w.jira.inject("bulkfetch", method="POST", status=status, headers={"Retry-After": 1})
        assert "CAP-1" in await w.ask("tickets", home=await w.home(), keys=["CAP-1"])


async def test_a_site_that_is_not_theirs_any_more(week):
    """A sign-in that was not given this site can still pick another one."""
    w = week
    w.jira.others["cloud-2"] = JiraStore()
    w.jira.sites[0] = {**w.jira.sites[0], "id": "cloud-2", "name": "New Jira"}
    await w.frame.locator("#jira-reload").click()
    await expect(w.frame.locator(".jira-page")).to_contain_text("allow the site your team uses")
    await w.frame.get_by_role("button", name="Pick another project").click()
    await w.frame.get_by_role("combobox", name="Jira project").select_option("CAP")
    await w.frame.get_by_role("button", name="Use this project").click()
    await expect(w.frame.locator("#jira-tickets")).to_contain_text("Tickets go to Capstone Project (CAP)")


async def test_an_account_without_any_project(world):
    w = world
    w.jira.projects = []
    await w.open("jira")
    await expect(w.frame.get_by_role("heading", name="Jira project")).to_be_visible()
    await expect(w.frame.locator(".jira-page")).to_contain_text("No Jira project found where you can create tickets.")
    await expect(w.frame.get_by_role("button", name="Use this project")).to_be_disabled()


@pytest.mark.parametrize("n", [0, 1, 320])
async def test_no_ticket_one_ticket_and_hundreds(ready, n):
    w = ready
    for i in range(n):
        w.ids["x"] = w.store.add("Issue", f"ISS.{100 + i}", f"Question {i}", "Words.", attrs={"Status": "Open"})
        ticket(w, "x", assignee_id="acc-2", duedate=on(i % 9 - 2))
    w.jira.clear_log()
    await w.open("jira")
    if n:
        await expect(w.frame.get_by_role("button", name=f"Open ({n})")).to_be_visible()
        await expect(rows(w)).to_have_count(min(n, 50))
    else:
        await expect(w.frame.locator("#jira-tickets")).to_contain_text("No tickets yet. Create the first ones below.")
    assert len([r for r in w.jira.requests if "bulkfetch" in r["path"]]) == -(-n // 100)
