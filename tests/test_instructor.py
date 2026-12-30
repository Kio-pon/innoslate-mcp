"""The instructor's page: what came back, what is late, and what changed since the last look. And that students lose nothing by it."""
from __future__ import annotations

import re
import time
from datetime import datetime, timedelta, timezone

import pytest
from playwright.async_api import expect
from page_list import go
from test_comments import on, review, row, said  # noqa: F401
from test_jira_tickets import door, ready, world  # noqa: F401


@pytest.fixture
async def desk(review):  # noqa: F811
    w = review
    for words, item, days, status in (("Late one.", "need", -2, "To Do"), ("Fixed one.", "need", 3, "Done"), ("Later one.", "doc", 5, "To Do")):
        said(w, item, words, w.jira.seed_issue("CAP", words, assignee_id="acc-2", duedate=on(days), status=status))
    await w.become("name@habib.edu.pk", "review")
    return w


def group(w, name: str):
    return w.frame.locator("[data-group]", has_text=name)


async def test_the_instructor_view_hides_nothing(world):  # noqa: F811
    w = world
    names = "() => [...document.querySelectorAll('[data-page]')].map(b => b.dataset.page)"
    before = await w.inner.evaluate(names)
    assert "review" not in before
    await w.become("name@habib.edu.pk", "review")
    now = await w.inner.evaluate(names)
    assert now[0] == "review" and set(before) < set(now) and "documents" in now   # every page there is, from the start
    # it opens there from now on, and going back in the browser's history ends there too
    await w.page.goto(w.innoslate.project_url)
    await w.page.get_by_role("button", name="Project overview").click()
    await w.frame.get_by_role("heading", name="Review", exact=True).wait_for()
    await w.become("ab12345@st.habib.edu.pk", "overview")
    assert await w.inner.evaluate(names) == before


async def test_what_came_back_is_in_front(desk):
    w = desk
    box = w.frame.locator("#rv-comments")
    await expect(box.locator("[aria-pressed=true]")).to_have_text("Came back (1)")
    await expect(box.locator(".cm-words")).to_have_text(["Fixed one."])
    await row(w, "Fixed one.").get_by_role("button", name="Resolve").click()   # checked: it goes, and what is late is next
    await expect(box.locator("[aria-pressed=true]")).to_have_text("Late (1)")
    await expect(box.locator(".cm-words")).to_have_text(["Late one."])
    assert [c["resolved"] for c in w.store.comments] == [False, True, False]


async def test_what_changed_since_the_last_look(desk):
    w = desk
    await expect(group(w, "UN.1 User Needs Document")).to_contain_text("Not looked at yet")
    await expect(group(w, "UN.1 User Needs Document")).to_contain_text("3 open")
    await w.frame.get_by_role("button", name="Mark all as looked at").click()
    await expect(w.frame.locator("#rv-docs")).to_contain_text("Nothing changed since you last looked.")
    w.teammate(w.ids["need"], name="Know within 5 seconds")
    await w.page.goto(w.innoslate.project_url)
    await w.page.get_by_role("button", name="Project overview").click()
    doc = group(w, "UN.1 User Needs Document")
    await doc.get_by_role("button", name="1 change since").click()
    await expect(doc.locator(".rv-item")).to_have_count(1)
    await expect(doc.locator(".rv-item")).to_contain_text("UN.1.1 Know within 5 seconds")
    await expect(doc.locator(".rv-item")).to_contain_text("by teammate")
    await doc.get_by_role("button", name="Comment on UN.1.1 Know within 5 seconds").click()
    d = w.frame.locator("dialog[open]")
    await expect(d).to_contain_text("On UN.1.1 Know within 5 seconds")
    await d.get_by_role("button", name="Not now").click()
    await doc.get_by_role("button", name="Mark UN.1 User Needs Document as looked at").click()
    await expect(doc).to_contain_text("Nothing new since")


async def test_a_comment_on_a_whole_document_from_here(desk):
    w = desk
    await w.frame.get_by_role("button", name="Comment on UN.1 User Needs Document", exact=True).click()
    d = w.frame.locator("dialog[open]")
    await d.get_by_label("What needs to change?").fill("Add the operator's needs.")
    await d.get_by_label("Who should fix it").select_option("acc-2")
    await d.get_by_label("By when").fill(on(6))
    await d.get_by_role("button", name="Post and create ticket").click()
    await expect(w.frame.locator("dialog[open]")).to_contain_text("CAP-4 is ready, for Second Member, by ")
    await w.frame.get_by_role("button", name="Done", exact=True).click()
    await w.frame.get_by_role("button", name="Waiting for the team (2)").click()
    await expect(row(w, "Add the operator's needs.")).to_contain_text("In 6 days")
    assert w.store.comments[-1]["entityId"] == w.ids["doc"]


async def test_the_page_without_jira_and_without_comments(world):  # noqa: F811
    w = world
    w.store.comments = []
    await w.become("name@habib.edu.pk", "jira")
    await w.without()
    await w.inner.evaluate("() => { View.learn('instructor'); }")   # the browser knew it before
    await go(w.frame, "overview")
    await go(w.frame, "review")
    await expect(w.frame.locator("#view")).to_contain_text("Sign in with Jira once, to see the team's tickets here")
    await expect(w.frame.locator("#rv-comments")).to_contain_text("No comments yet.")
    await expect(w.frame.locator("[data-group='kind:issues']")).to_contain_text("2 items")


# ------------------------------------------------------------ the team's tickets, for a huddle

@pytest.fixture
async def huddle(review):  # noqa: F811
    """Late, nobody's, without a day, closed in Jira only, and one that is fine. The last change of each was a month ago."""
    w, a = review, review.store.add
    old = datetime.now(timezone.utc) - timedelta(days=30)
    for n, (name, more) in enumerate({"Late one": {"assignee_id": "acc-2", "duedate": on(-2)}, "Nobodys": {"duedate": on(6)}, "Dayless": {"assignee_id": "acc-2"},
                                      "Closed there": {"assignee_id": "acc-1", "status": "Done"}, "Fine": {"assignee_id": "acc-1", "duedate": on(4)}}.items()):
        w.ids[name] = a("Issue", f"ISS.{20 + n}", name, "Words.", attrs={"Status": "Open"})
        key = w.jira.seed_issue("CAP", name, **more)
        w.jira.issues[key].update(created=old, updated=old, status_at=old)
        w.teammate(w.ids[name], description=f"<p>https://fake.atlassian.net/browse/{key}</p><p>Words.</p>")
    said(w, "need", "Say who.", w.jira.seed_issue("CAP", "Comment", assignee_id="acc-2", duedate=on(3)))
    await w.become("name@habib.edu.pk", "review")
    await w.frame.locator("#rv-tickets .jt-row[data-id]").first.wait_for()
    return w


async def test_the_state_of_the_tickets(huddle):
    w = huddle
    box = w.frame.locator("#rv-tickets")
    names = box.locator(".jt-row[data-id] .open")
    await expect(box.locator("[aria-pressed=true]")).to_have_text("Late (1)")   # what presses most is open
    for tab, there in (("Late (1)", ["ISS.20 Late one"]), ("No owner (1)", ["ISS.21 Nobodys"]), ("No date (1)", ["ISS.22 Dayless"]), ("Differs from Jira (1)", ["ISS.23 Closed there"])):
        await box.get_by_role("button", name=tab, exact=True).click()
        await expect(names).to_have_text(there)
    await expect(box).to_contain_text("Closed in Jira, still open here.")
    await expect(box).to_contain_text("2 open questions and risks have no ticket, so nobody owns them yet.")
    people = box.locator("[data-person]")
    assert await people.evaluate_all("l => l.map(p => p.dataset.person)") == ["acc-2", "acc-1", "none"]   # by name, nobody last
    cells = await people.evaluate_all("l => l.map(p => [...p.children].map(c => (c.querySelector(':scope > div') ?? c).textContent))")
    assert [c[:4] for c in cells] == [["Second Member", "2", "1", "1"], ["Test Student", "1", "None", "None"], ["No owner yet", "1", "None", "None"]]
    await box.locator("[data-person=acc-2]").get_by_role("button").click()   # person by person
    await expect(names).to_have_text(["ISS.20 Late one", "ISS.22 Dayless"])
    await expect(box.get_by_label("Owner")).to_have_value("acc-2")


async def test_what_happened_to_the_tickets_since_the_last_look(huddle):
    w = huddle
    box = w.frame.locator("#rv-tickets")
    await expect(box.get_by_role("button", name="Changed")).to_have_count(0)
    await box.get_by_role("button", name="Mark the tickets as looked at").click()
    await expect(box).to_contain_text("You last looked on")
    later = datetime.now(timezone.utc) + timedelta(seconds=30)
    w.jira.issues["CAP-5"].update(status="Done", updated=later, status_at=later)
    w.jira.issues["CAP-1"].update(duedate=on(9), updated=later)
    await w.open("review")
    await box.get_by_role("button", name="Changed (2)").click()
    rows = box.locator(".jt-row[data-id]")
    await expect(rows.filter(has_text="ISS.24 Fine")).to_contain_text("Closed since")
    await expect(rows.filter(has_text="ISS.20 Late one")).to_contain_text("Changed since")


async def test_a_comment_from_a_ticket_is_for_its_owner(huddle):
    w = huddle
    await w.frame.locator("#rv-tickets").get_by_role("button", name="Comment on ISS.20 Late one").click()
    d = w.frame.locator("dialog[open]")
    await expect(d).to_contain_text("On ISS.20 Late one")
    await expect(d.get_by_label("Who should fix it")).to_have_value("acc-2")
    await d.get_by_label("What needs to change?").fill("What holds this up?")
    await d.get_by_label("By when").fill(on(2))
    await d.get_by_role("button", name="Post and create ticket").click()
    await expect(w.frame.locator("dialog[open]")).to_contain_text("CAP-7 is ready, for Second Member, by ")


async def test_the_page_in_one_line(huddle):
    """For whoever has two minutes: what needs them, and one press to each list."""
    w = huddle
    now = w.frame.locator(".rv-now button")
    await expect(now).to_have_text(["1 late ticket", "1 ticket without an owner", "2 questions and risks without a ticket"])
    await now.nth(1).click()
    await expect(w.frame.locator("#rv-tickets [aria-pressed=true]")).to_have_text("No owner (1)")
    await expect(w.frame.locator("#rv-tickets [aria-pressed=true]")).to_be_focused()
    await w.frame.get_by_role("button", name="Mark all as looked at").click()
    docs = w.frame.locator("#rv-docs [data-group]")
    await expect(docs).to_have_count(1)   # only the one with an open comment. The rest is one press away
    await w.frame.get_by_role("button", name=re.compile(r"Show \d+ others without changes")).click()
    assert await docs.count() > 1
    w.teammate(w.ids["need"], name="Know within 5 seconds")
    f = await w.open("review")
    await expect(now.last).to_have_text("1 changed item")
    await now.last.click()
    await expect(f.locator("#rv-docs-h")).to_be_focused()


@pytest.mark.parametrize("busy", [False, True])
async def test_the_tickets_when_jira_has_no_time(huddle, busy):
    """What was read before stays on the page, with its time."""
    w = huddle
    if busy:
        w.jira.rest_until = time.time() + 900
    else:
        w.jira.down = re.compile("/rest/api/3/")
    await w.inner.evaluate("() => { const now = Date.now; Date.now = () => now() + 61000; }")
    await go(w.frame, "jira")
    await go(w.frame, "review")
    await expect(w.frame.locator("#view > .panel").first).to_contain_text("Dates and people may be out of date.")
    if busy:
        await expect(w.frame.locator("#view > .panel").first).to_contain_text(re.compile(r"slow down\. Try again in 1[45] minutes\."))
    await expect(w.frame.locator("#rv-tickets")).to_contain_text("Read from Jira at")
    await expect(w.frame.locator("#rv-tickets .jt-row[data-id]")).to_have_count(1)


async def test_the_sign_in_ends_on_this_page(huddle):
    w = huddle
    w.jira.expire_access_tokens()
    w.jira.revoke_refresh_tokens()
    await go(w.frame, "jira")
    await w.frame.locator("#jira-reload").click()
    await w.frame.locator("#jira-connect").wait_for()
    await go(w.frame, "review")
    await expect(w.frame.locator(".rv-jira")).to_contain_text("Your Jira sign-in has ended.")
    await expect(w.frame.locator("#rv-tickets")).to_have_count(0)


async def test_the_tickets_when_jira_is_down(huddle):
    w = huddle
    w.jira.down = re.compile("/rest/api/3/")
    f = await w.open("review")
    await expect(f.locator("#view > .panel").first).to_contain_text("Dates and people are missing until then.")
    await expect(f.locator("#rv-tickets")).to_contain_text("The tickets could not be read yet.")
    w.jira.down = None
    await f.get_by_role("button", name="Try again").click()
    await expect(f.locator("#rv-tickets .jt-row[data-id]")).to_have_count(1)


async def test_a_team_without_tickets(review):  # noqa: F811
    w = review
    await w.become("name@habib.edu.pk", "review")
    await expect(w.frame.locator("#rv-tickets")).to_contain_text("2 open questions and risks have no ticket")
    await expect(w.frame.locator("#rv-tickets .jt")).to_have_count(0)
