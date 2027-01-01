"""Signing in with Jira opens the dashboard. Which view it is comes from Innoslate alone: the address of the account there, and for a student's address the role in the open project."""
import json
import re

import pytest
from fake_innoslate import OTHER, PID, USER
from page_list import go
from playwright.async_api import expect
from test_jira_tickets import door, ready, world  # noqa: F401

PROJECT = "Dashboard Mini Project"   # Home has the name of the project as its title
GONE = re.compile(r"/token$")



async def outside(w):
    """Signed in to Innoslate and not to Jira, in front of the dashboard."""
    await w.open("jira")
    await w.frame.get_by_role("button", name="Disconnect Jira").click()
    await w.frame.locator("#jira-out").click()
    await expect(w.frame.get_by_role("heading", name="Sign in with Jira to open your project")).to_be_visible()
    return w.frame


async def keeps(w) -> str:
    """Everything the extension keeps, on the page and in the background."""
    return (await w.inner.evaluate("() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])") + await w.worker.evaluate("async () => JSON.stringify(await chrome.storage.local.get(null))")).lower()


STAFF, OTHER_ADDRESS = "Coach view, because your Innoslate account has a staff address.", "Student view, because your Innoslate account doesn't have a Habib address."


@pytest.mark.parametrize("email, says, page", [
    ("ab12345@st.habib.edu.pk", "Student view", PROJECT), ("AB12345@ST.habib.edu.pk", "Student view", PROJECT),
    ("first.last@sse.habib.edu.pk", STAFF, "Review"), ("name@habib.edu.pk", STAFF, "Review"),
    ("someone@gmail.com", OTHER_ADDRESS, PROJECT), ("name@habib.edu.pk.example.com", OTHER_ADDRESS, PROJECT), ("name@st.habib.edu.pk", OTHER_ADDRESS, PROJECT), (None, "Student view, because Innoslate doesn't say what your address is.", PROJECT)])
async def test_the_address_in_innoslate_decides(world, email, says, page):  # noqa: F811
    w = world
    w.store.email = email
    w.jira.email = "name@habib.edu.pk" if page == PROJECT else "ab12345@st.habib.edu.pk"   # Jira says the opposite, and is not asked
    f = await w.open("overview")
    await expect(f.locator(".view-as")).to_have_text(says)
    await expect(f.get_by_label("View", exact=True)).to_have_count(0)   # no switch
    await expect(f.locator("[data-page=review]")).to_have_count(1 if page == "Review" else 0)
    if email:   # the address is saved nowhere
        assert email.lower() not in await keeps(w)
    await w.page.goto(w.innoslate.project_url)
    await w.page.get_by_role("button", name="Project overview").click()
    await expect(f.get_by_role("heading", name=page, exact=True).first).to_be_visible()


async def test_one_listed_person_has_both_views(world, tmp_path):  # noqa: F811
    """The list holds scrambled addresses. Theirs is not in the built files, and only the choice of view is kept."""
    w = world
    w.store.email, w.store.members[PID] = " Listed@uni.example ", {USER: 4, "teammate": 2}
    f = await w.open("overview")
    pick = f.get_by_label("View", exact=True)
    await expect(pick).to_have_value("instructor")
    await expect(f.locator("[data-page=review]")).to_have_count(1)
    await pick.select_option("student")
    await expect(f.get_by_role("heading", name=PROJECT, exact=True).first).to_be_visible()
    await expect(f.locator("[data-page=review]")).to_have_count(0)
    f = await w.open("overview")   # it stays
    await expect(pick).to_have_value("student")
    await pick.select_option("instructor")
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()
    assert "listed@uni.example" not in await keeps(w)
    assert not any(b"listed@uni" in p.read_bytes() for p in (tmp_path / "ext").rglob("*.js"))


async def test_jira_has_no_say_in_the_view(world):  # noqa: F811
    """Signed out of Jira and in again as somebody from the staff: the view stays what Innoslate says."""
    w = world
    await w.without()
    await expect(w.frame.locator(".view-as")).to_have_text("Student view")
    w.jira.email = "name@habib.edu.pk"
    f = await w.open("jira")
    await expect(f.locator(".view-as")).to_have_text("Student view")
    await expect(f.locator("[data-page=review]")).to_have_count(0)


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
    past = f.get_by_role("button", name="Skip Jira this time")
    await expect(past).to_have_count(0)   # only after it was tried
    w.jira.inject(GONE, method="POST", status=503, body={})
    await f.locator("#gate-in").click()
    await expect(f.locator("#gate")).to_contain_text("The Jira sign-in didn't finish. Try again.")
    await past.click()
    await f.locator("#work").wait_for()
    await expect(f.locator(".view-as")).to_have_text("Student view")


async def test_the_right_view_opens_while_jira_is_down(world):  # noqa: F811
    w = world
    w.store.email = "name@habib.edu.pk"
    w.jira.down = re.compile("/rest/api/3/|accessible-resources")
    f = await w.open("review")
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()


async def test_signing_out_keeps_the_draft(world):  # noqa: F811
    w = world
    await w.inner.evaluate("() => localStorage.setItem('project-draft:probe', 'x')")
    f = await outside(w)
    assert await w.inner.evaluate("() => localStorage.getItem('project-draft:probe')") == "x"
    assert not json.loads(await w.worker.evaluate("async () => JSON.stringify(await chrome.storage.local.get('jira-tokens'))"))
    await f.locator("#gate-in").click()
    await f.locator("#work").wait_for()


# ------------------------------------------------------------ a coach or an assistant manager has a student's address

ROLES = {"Owner": 1, "Collaborator": 2, "Reviewer": 3, "Viewer": 4}


@pytest.mark.parametrize("mine, others, says", [
    ("Reviewer", ["Owner", "Collaborator"], "Coach view, because you're a Reviewer of this project in Innoslate."),
    ("Reviewer", [], "Coach view, because you're a Reviewer"),
    ("Owner", ["Collaborator"], "Coach view, because you're the Owner of this project in Innoslate."),
    ("Owner", [], "Student view, because nobody else works in this project yet."),   # a practice project
    ("Owner", ["Viewer", "Reviewer"], "Student view, because nobody else works in this project yet."),
    ("Collaborator", ["Owner", "Collaborator"], "Student view"), ("Viewer", ["Owner", "Collaborator"], "Student view"),
    (None, ["Owner", "Collaborator"], "Student view"),   # not in the list
    ("no list", [], "Student view")])
async def test_the_role_in_the_project_makes_a_coach(world, mine, others, says):  # noqa: F811
    w = world
    w.store.members[PID] = None if mine == "no list" else {**({USER: ROLES[mine]} if mine else {}), **{f"other{i}": ROLES[r] for i, r in enumerate(others)}}
    f = await w.open("overview")
    await expect(f.locator(".view-as")).to_contain_text(says)
    coach = says.startswith("Coach")
    await expect(f.locator("[data-page=review]")).to_have_count(1 if coach else 0)
    if mine == "no list":
        await expect(f.locator("#view")).not_to_contain_text("isn't allowed")
    kept = await keeps(w)
    assert "ab12345@" not in kept and "roleid" not in kept and "permissions" not in kept


async def test_a_role_is_known_by_its_name(world):  # noqa: F811
    w = world
    w.store.permissions = lambda: []   # an account whose list of rights is empty
    w.store.roles = {7: "Reviewer", 3: "Collaborator"}
    w.store.members[PID] = {USER: 3, "other": 7}
    await expect((await w.open("overview")).locator(".view-as")).to_have_text("Student view")
    w.store.members[PID] = {USER: 7}
    await expect((await w.open("overview")).locator(".view-as")).to_contain_text("you're a Reviewer")


async def test_a_staff_address_wins_over_any_role(world):  # noqa: F811
    w = world
    w.store.members[PID] = {USER: 4}
    await w.become("name@sse.habib.edu.pk", "review")


async def test_the_first_collaborator_comes_while_the_dashboard_is_open(world):  # noqa: F811
    w = world
    w.store.members[PID] = {USER: 1}
    f = await w.open("overview")
    await expect(f.locator(".view-as")).to_contain_text("If you coach a team, add them in Innoslate as Collaborators.")
    w.store.members[PID]["teammate"] = 2
    await w.page.goto(w.innoslate.project_url)
    await w.page.get_by_role("button", name="Project overview").click()
    await expect(f.locator(".view-as")).to_contain_text("you're the Owner")
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()   # and it opens on the page a coach starts with


async def test_the_view_follows_the_project_that_is_open(ready):  # noqa: F811
    """Coach of one team, student in another."""
    w = ready
    w.store.members = {PID: {USER: 3, "teammate": 2}, OTHER: {USER: 2, "teammate": 2}}
    for pid, heading, says in ((PID, "Review", "you're a Reviewer"), (OTHER, "Second Mini Project", "Student view"), (PID, "Review", "you're a Reviewer")):
        await w.page.goto(w.innoslate.project_url.replace(f"/p/{PID}", f"/p/{pid}"))
        await w.page.get_by_role("button", name="Project overview").click()
        await expect(w.frame.locator(".view-as")).to_contain_text(says)
        await expect(w.frame.get_by_role("heading", name=heading, exact=True).first).to_be_visible()
        await expect(w.frame.locator("[data-page=review]")).to_have_count(1 if pid == PID else 0)


async def test_a_member_list_that_answers_late(ready):  # noqa: F811
    w = ready
    w.store.members[PID] = {USER: 3}
    w.store.silent = ["/users", 1]   # the first try gets no answer, the second one does
    f = await w.open("overview")
    await expect(f.locator(".view-as")).to_contain_text("you're a Reviewer", timeout=40000)
    await expect(f.get_by_role("heading", name="Review", exact=True)).to_be_visible()


# ------------------------------------------------------------ two people on one computer

MARKS = "() => Object.keys(localStorage).filter(k => k.startsWith('looked-at:')).length"


@pytest.mark.parametrize("ended", [False, True])
async def test_nothing_of_the_first_person_stays_for_the_second(ready, ended):  # noqa: F811
    w = ready
    w.store.members[PID] = {USER: 3, "teammate": 2}
    w.teammate(w.ids["iss"], description=f"<p>https://fake.atlassian.net/browse/{w.jira.seed_issue('CAP', 'Mine', assignee_id='acc-1')}</p><p>Words.</p>")
    f = await w.open("review")
    await f.get_by_role("button", name="Mark all as looked at").click()
    await f.get_by_role("button", name="Write a comment").click()
    await f.get_by_label("What needs to change?").fill("Private words of the first.")
    await f.get_by_role("button", name="Not now").click()
    assert await w.inner.evaluate(MARKS) == 1
    next(p for p in w.jira.people if p["accountId"] == "acc-1")["displayName"] = "Renamed Member"   # still on the team, so the second may see this name. The old one can only come from what the first had read
    if ended:   # the sign-in ends by itself, and somebody else sits down
        w.jira.expire_access_tokens()
        w.jira.revoke_refresh_tokens()
        await go(f, "jira")
        await f.locator("#jira-reload").click()
        w.jira.me = "acc-2"
        await f.locator("#jira-connect").click()
    else:
        await w.out()
        w.jira.me = "acc-2"
        await f.locator("#gate-in").click()
        await f.locator("#work").wait_for()
        await go(f, "jira")
    await expect(f.locator("#jira-connection")).to_contain_text("Second Member")
    assert await w.inner.evaluate(MARKS) == 0
    await go(f, "review")
    await expect(f.locator("#rv-docs")).to_contain_text("Not looked at yet")
    await f.get_by_role("button", name="Write a comment").click()
    await expect(f.get_by_label("What needs to change?")).to_have_value("")
    await expect(f.get_by_label("Who should fix it").locator("option")).to_have_text(["Nobody yet", "Renamed Member", "Second Member"])   # read again for the second
    await f.get_by_role("button", name="Not now").click()
    await go(f, "overview")
    await expect(f.locator("#my-tickets")).to_have_count(0)   # the ticket of the first is not "yours" for the second
    everything = await w.worker.evaluate("async () => JSON.stringify(await chrome.storage.local.get(null))") + await w.inner.evaluate("() => JSON.stringify([{ ...localStorage }, document.body.innerText])")
    for words in ("acc-1", "Test Student", "Private words"):
        assert words not in everything, words


async def test_the_marks_of_a_person_who_signs_in_again(ready):  # noqa: F811
    """They last while the sign-in lasts, also when it ends with the page open. Signing out takes them away, and nothing about the person is needed for any of it."""
    w = ready
    w.store.members[PID] = {USER: 3}
    f = await w.open("review")
    await f.get_by_role("button", name="Mark all as looked at").click()
    w.jira.expire_access_tokens()   # renewed without a word
    f = await w.open("review")
    await expect(f.locator("#rv-docs")).to_contain_text("Nothing changed since you last looked.")
    w.jira.expire_access_tokens()
    w.jira.revoke_refresh_tokens()
    await go(f, "jira")
    await f.locator("#jira-reload").click()
    await f.locator("#jira-connect").click()
    await expect(f.locator("#jira-connection")).to_contain_text("Test Student")
    f = await w.open("review")
    await expect(f.locator("#rv-docs")).to_contain_text("Nothing changed since you last looked.")
    await w.out()
    assert await w.inner.evaluate(MARKS) == 0


async def test_somebody_else_after_the_sign_in_ended_with_the_page_closed(ready):  # noqa: F811
    w = ready
    w.store.members[PID] = {USER: 3}
    f = await w.open("review")
    await f.get_by_role("button", name="Mark all as looked at").click()
    w.jira.expire_access_tokens()
    w.jira.revoke_refresh_tokens()
    await go(f, "jira")
    await f.locator("#jira-reload").click()
    await f.locator("#jira-connect").wait_for()
    w.jira.me = "acc-2"
    f = await w.open("review")   # signs in on the page in front
    await expect(f.locator("#rv-docs")).to_contain_text("Not looked at yet")
    assert await w.inner.evaluate(MARKS) == 0
