"""Signing in with Jira opens the dashboard, and the account decides whether it is the student or the instructor view."""
import json
import re

import pytest
from playwright.async_api import expect
from test_jira_tickets import door, world  # noqa: F401

PROJECT = "Dashboard Mini Project"   # Home has the name of the project as its title
GONE = re.compile(r"/token$")



async def outside(w):
    """Signed in to Innoslate and not to Jira, in front of the dashboard."""
    await w.open("jira")
    await w.frame.get_by_role("button", name="Disconnect Jira").click()
    await w.frame.locator("#jira-out").click()
    await expect(w.frame.get_by_role("heading", name="Sign in with Jira to open your project")).to_be_visible()
    return w.frame


async def kept(w):
    return await w.inner.evaluate("() => localStorage.getItem('dashboard-role')")


@pytest.mark.parametrize("email, role, page", [
    ("ab12345@st.habib.edu.pk", "student", PROJECT), ("AB12345@ST.habib.edu.pk", "student", PROJECT),
    ("first.last@sse.habib.edu.pk", "instructor", "Review"), ("name@habib.edu.pk", "instructor", "Review"),
    ("someone@gmail.com", "other", PROJECT), ("name@habib.edu.pk.example.com", "other", PROJECT), ("name@st.habib.edu.pk", "other", PROJECT), (None, "hidden", PROJECT)])
async def test_the_account_decides(door, email, role, page):  # noqa: F811
    w = door
    f = await outside(w)
    w.jira.email = email
    await f.locator("#gate-in").click()
    await f.locator("#work").wait_for()
    assert await kept(w) == role
    await expect(f.get_by_label("View")).to_have_count(0)   # no switch
    await expect(f.locator("[data-page=review]")).to_have_count(1 if role == "instructor" else 0)
    if await f.locator("#welcome-start").count():
        await f.locator("#welcome-start").click()
        await f.get_by_role("button", name="Not now").click()
    await expect(f.get_by_role("heading", name=page, exact=True).first).to_be_visible()
    side = f.locator(".view-as")
    await expect(side).to_contain_text("Instructor view" if role == "instructor" else "Student view" if role == "student" else "your Jira account does not show a Habib address")
    if email:   # the address is saved nowhere
        inside = await w.worker.evaluate("async () => JSON.stringify(await chrome.storage.local.get(null))")
        page_keeps = await w.inner.evaluate("() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])")
        assert email.lower() not in (inside + page_keeps).lower()


async def test_nothing_is_read_before_the_sign_in(door):  # noqa: F811
    w = door
    f = await outside(w)
    seen = []
    w.page.on("request", lambda r: seen.append(r.url))
    await w.page.reload()
    await w.page.get_by_role("button", name="Project overview").click()
    await expect(f.locator("#gate-in")).to_be_visible()
    await expect(f.locator("#work")).to_be_hidden()
    assert not [u for u in seen if "/comments" in u or "/entities" in u and not u.endswith("changes?limit=1&offset=0")]   # that one is the button's head start: only the last change


async def test_a_day_on_which_jira_does_not_work(door):  # noqa: F811
    w = door
    f = await outside(w)
    past = f.get_by_role("button", name="Open it without Jira this time")
    await expect(past).to_have_count(0)   # only after it was tried
    w.jira.inject(GONE, method="POST", status=503, body={})
    await f.locator("#gate-in").click()
    await expect(f.locator("#gate")).to_contain_text("Jira did not finish the sign-in. Try again.")
    await past.click()
    await f.locator("#work").wait_for()
    await expect(f.locator(".view-as")).to_contain_text("You are not signed in to Jira.")
    await f.get_by_role("button", name="Sign in with Jira").first.click()
    await expect(f.locator("#gate-in")).to_be_visible()


async def test_the_right_view_opens_while_jira_is_down(world):  # noqa: F811
    w = world
    w.jira.email = "name@habib.edu.pk"
    await w.open("jira")
    await expect(w.frame.locator(".view-as")).to_contain_text("Instructor view")
    w.jira.down = re.compile("/rest/api/3/|accessible-resources")
    f = await w.open("review")
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()


async def test_signing_out_keeps_the_draft(world):  # noqa: F811
    w = world
    await w.inner.evaluate("() => localStorage.setItem('project-draft:probe', 'x')")
    f = await outside(w)
    assert await kept(w) is None and await w.inner.evaluate("() => localStorage.getItem('project-draft:probe')") == "x"
    assert not json.loads(await w.worker.evaluate("async () => JSON.stringify(await chrome.storage.local.get('jira-tokens'))"))
    await f.locator("#gate-in").click()
    await f.locator("#work").wait_for()
