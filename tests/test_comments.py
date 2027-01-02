"""Comments with a person and a date: the words in Innoslate, the person and the date in Jira, and what happens when only one of the two is there."""
from __future__ import annotations

import json
import re
from datetime import date, timedelta
from page_list import go

import pytest
from playwright.async_api import expect
from test_jira_tickets import LOOK, POST_ISSUE, SITE, door, ready, world  # noqa: F401  (fixtures)


def on(days: int) -> str:
    return (date.today() + timedelta(days)).isoformat()


@pytest.fixture
async def review(ready):
    """An instructor on a project with one document and two needs, signed in to Jira."""
    w = ready
    a = w.store.add
    w.ids["doc"] = a("Artifact", "UN.1", "User Needs Document", labels=["Requirements Document"])
    w.ids["need"] = a("Statement", "UN.1.1", "Know when a machine stops", "Supervisors need to know within 5 seconds.", links=[("sourced by", w.ids["doc"])])
    w.store.comments = []
    w.teammate(w.ids["need"])   # a change, so that the page reads the project again
    await w.open("comments")
    return w


def line(days: int) -> str:
    """The line of a comment that says its day, for whoever has no Jira."""
    d = date.today() + timedelta(days)
    return f"To do by {d.day} {'January February March April May June July August September October November December'.split()[d.month - 1]} {d.year}"


def said(w, item: str, words: str, ticket: str = "", **more) -> dict:
    """A comment that is there already."""
    c = {"id": 800 + len(w.store.comments), "entityId": w.ids[item], "projectId": 42, "resolved": False, "createdBy": "instructor", "modifiedBy": "instructor", "created": 1_798_000_000_000, "modified": 1_798_000_000_000,
         "description": f"<p>{words}</p>" + (f"<p>{SITE}/browse/{ticket}</p>" if ticket else ""), **more}
    w.store.comments.append(c)
    return c


async def write(w, item: str, words: str, owner: str | None = None, due: str | None = None):
    f = w.frame
    await f.get_by_role("button", name="Write a comment").click()
    d = f.locator("dialog[open]")
    await d.get_by_role("combobox", name="Find an item or a whole document").fill(item)
    await d.locator(".pick-list [role=option]").first.click()
    await d.get_by_label("What needs to change?").fill(words)
    if owner:
        await d.get_by_label("Who should fix it").select_option(owner)
    if due:
        await d.get_by_label("By when").fill(due)
    return d


def row(w, words: str):
    return w.frame.locator(".jt-row[data-comment]", has_text=words)


@pytest.mark.parametrize("item, what", [("UN.1.1", "need"), ("User Needs Document", "doc")], ids=["an item", "a whole document"])
async def test_a_comment_with_a_person_and_a_date(review, item, what):
    w = review
    d = await write(w, item, "Where does 5 seconds come from?\nName the source.", "acc-2", on(2))
    await d.get_by_role("button", name="Post and create ticket").click()
    await expect(w.frame.locator("dialog[open]")).to_contain_text("Everything is linked both ways.")
    await w.frame.get_by_role("button", name="Done", exact=True).click()
    c, t = w.store.comments[0], w.jira.issues["CAP-1"]
    assert c["entityId"] == w.ids[what] and c["description"] == f"<p>Where does 5 seconds come from?</p><p>Name the source.</p><p>{line(2)}</p><p>{SITE}/browse/CAP-1</p>"
    assert (t["assignee"], t["duedate"]) == ("acc-2", on(2)) and t["summary"].startswith(f"Comment on {'UN.1.1' if what == 'need' else 'UN.1'}: Where does 5 seconds")
    link = next(iter(w.jira.remotelinks["CAP-1"]))
    assert link.endswith(f"/{w.ids[what]}?comment={c['id']}") and link in json.dumps(t["description"])
    r = row(w, "Where does 5 seconds come from?")
    for words in ("student on UN.1", "CAP-1", "Second Member", "In 2 days"):
        await expect(r).to_contain_text(words)
    assert "atlassian.net" not in await r.inner_text()


async def test_a_ticket_that_carries_the_number_of_the_item_is_not_taken(review):
    w = review
    w.jira.index_lag = 0
    w.jira.seed_issue("CAP", "UN.1.1 Something else about this need")
    d = await write(w, "UN.1.1", "Name the source.", "acc-2", on(1))
    await d.get_by_role("button", name="Post and create ticket").click()
    await expect(w.frame.locator("dialog[open]")).to_contain_text("Everything is linked both ways.")
    assert w.jira.issues["CAP-1"]["summary"] == "UN.1.1 Something else about this need" and "CAP-2" in w.store.comments[0]["description"]


async def test_students_cannot_miss_it(review):
    w = review
    for words, item, days, who, status in (("Late one.", "need", -2, "acc-1", "To Do"), ("Later one.", "doc", 5, "acc-2", "To Do"), ("Fixed one.", "need", -1, "acc-2", "Done")):
        said(w, item, words, w.jira.seed_issue("CAP", f"Comment on it: {words}", assignee_id=who, duedate=on(days), status=status))
    said(w, "need", "Just a remark.")
    await w.open("overview")
    panel = w.frame.locator("#view > #comments")
    await expect(panel).to_contain_text("Open comments (4)")
    await expect(panel).to_contain_text("1 for you, 1 late, 1 waiting to be checked.")
    await expect(w.frame.locator(".cm-words")).to_have_text(["Late one.", "Fixed one."])   # the two that come first, all of them are one press away
    await expect(row(w, "Late one.")).to_contain_text("2 days late")
    await expect(row(w, "Late one.")).to_contain_text("(you)")
    await expect(row(w, "Fixed one.")).to_contain_text("Done in Jira. Somebody has to check it and resolve it here.")
    assert "late" not in (await row(w, "Fixed one.").inner_text()).lower()
    nav = w.frame.locator("[data-page=comments] .n")
    await go(w.frame, "measures")   # from any page
    await expect(nav).to_have_text("4 open, 1 late")
    await expect(nav).to_have_class("n bad")
    await go(w.frame, "comments")
    await expect(w.frame.locator(".cm-words")).to_have_text(["Late one.", "Fixed one.", "Later one.", "Just a remark."])
    await w.frame.get_by_role("button", name="For you (1)").click()
    await expect(w.frame.locator(".jt-row[data-comment]")).to_have_count(1)


async def test_without_jira_the_comment_is_still_posted(world):
    w = world
    w.store.comments = []
    await w.open("jira")
    await w.without()
    await go(w.frame, "comments")
    d = await write(w, "ISS.1", "Ask the sponsor.")
    await expect(d).to_contain_text("To say who should fix it, sign in with Jira first.")
    await expect(d.get_by_label("Who should fix it")).to_have_count(0)
    await d.get_by_role("button", name="Sign in with Jira").click()   # what was typed is kept on the way there and back
    await w.connect()
    await go(w.frame, "comments")
    await w.frame.get_by_role("button", name="Write a comment").click()
    d = w.frame.locator("dialog[open]")
    await expect(d.get_by_label("What needs to change?")).to_have_value("Ask the sponsor.")
    await d.get_by_role("button", name="Post comment").click()
    await row(w, "Ask the sponsor.").wait_for()
    await expect(w.frame.locator("#view")).to_contain_text("Your comment on ISS.1 is posted.")
    assert not w.jira.issues and w.store.comments[0]["description"] == "<p>Ask the sponsor.</p>"
    # and the date can follow later
    await row(w, "Ask the sponsor.").get_by_role("button", name="Add a person and a date").click()
    d = w.frame.locator("dialog[open]")
    await d.get_by_label("Resolve by").fill(on(3))
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert w.jira.issues["CAP-1"]["duedate"] == on(3) and w.store.comments[0]["description"] == f"<p>Ask the sponsor.</p><p>{line(3)}</p><p>{SITE}/browse/CAP-1</p>"


async def test_a_day_without_jira(world):
    """A comment can say until when without any ticket. Then its own day is the only one, and late is late."""
    w = world
    w.store.comments = []
    said(w, "iss", "Name the source.</p><p>" + line(-2))
    await w.open("comments")
    await expect(row(w, "Name the source.")).to_contain_text("2 days late")
    await expect(row(w, "Name the source.").locator(".cm-words")).to_have_text("Name the source.")
    d = await write(w, "ISS.1", "Ask the sponsor.", due=on(3))
    await d.get_by_role("button", name="Post comment").click()
    await expect(row(w, "Ask the sponsor.")).to_contain_text("In 3 days")
    assert w.store.comments[1]["description"] == f"<p>Ask the sponsor.</p><p>{line(3)}</p>" and not w.jira.issues


async def test_the_day_moved_in_jira(review):
    """Jira's date counts. The copy in the comment stays until somebody presses the button, and the page says so."""
    w = review
    c = said(w, "need", f"Name the source.</p><p>{line(2)}", w.jira.seed_issue("CAP", "Comment on UN.1.1", duedate=on(6)))
    await w.open("comments")
    r = row(w, "Name the source.")
    await expect(r).to_contain_text("In 6 days")
    await expect(r).to_contain_text("The comment still says")
    await r.get_by_role("button", name="Update the comment").click()
    await expect(r).to_contain_text("The comment now says")   # where the button was, and it does not go away by itself
    assert c["description"] == f"<p>Name the source.</p><p>{line(6)}</p><p>{SITE}/browse/CAP-1</p>"
    await expect(r).not_to_contain_text("The comment still says")
    w.jira.issues["CAP-1"]["duedate"] = None
    await w.open("comments")
    await expect(r).to_contain_text("Jira has no date any more.")
    await r.get_by_role("button", name="Update the comment").click()
    await expect(w.frame.locator("#view")).to_contain_text("The old date is gone from the comment.")
    assert c["description"] == f"<p>Name the source.</p><p>{SITE}/browse/CAP-1</p>"


async def test_without_jira_the_copy_is_called_a_copy(world):
    w = world
    w.store.comments = []
    said(w, "iss", f"Name the source.</p><p>{line(-1)}", "CAP-1")
    await w.open("jira")
    await w.without()
    await go(w.frame, "comments")
    r = row(w, "Name the source.")
    await expect(r).to_contain_text("Jira says who should fix it, and may have a newer date. Sign in to see it.")
    await expect(r).to_contain_text("That date has passed")
    await expect(r.locator(".bad")).to_have_count(0)   # nobody is called late on an old copy
    await expect(w.frame.locator("[data-page=comments] .n")).to_have_text("1 open")


async def test_a_student_without_jira_is_told_where_the_date_is(world):
    w = world
    w.store.comments = []
    said(w, "iss", "Name the source.", "CAP-1")
    await w.open("jira")
    await w.without()
    await expect(row(w, "Name the source.")).to_contain_text("Jira shows who should fix it and by when. Sign in to see it.")
    await expect(row(w, "Name the source.").get_by_role("link", name="Open CAP-1 in Jira")).to_be_visible()


async def test_jira_refuses_and_the_comment_stays(review):
    w = review
    w.jira.inject(POST_ISSUE, method="POST", status=400, body={"errors": {"assignee": "That person cannot be assigned."}})
    d = await write(w, "UN.1.1", "Name the source.", "acc-2", on(2))
    await d.get_by_role("button", name="Post and create ticket").click()
    d = w.frame.locator("dialog[open]")
    await expect(d).to_contain_text("That person cannot be assigned.")
    assert len(w.store.comments) == 1 and not w.jira.issues
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert len(w.store.comments) == 1 and len(w.jira.issues) == 1


async def test_the_ticket_is_made_but_its_address_does_not_reach_innoslate(review):
    w = review
    stop = lambda route: route.fulfill(status=500, body="") if route.request.method == "PUT" else route.continue_()
    await w.page.route("**/comments", stop)
    d = await write(w, "UN.1.1", "Name the source.", "acc-2", on(2))
    await d.get_by_role("button", name="Post and create ticket").click()
    await expect(w.frame.locator("dialog[open]")).to_contain_text("CAP-1 is in Jira, but its link isn't saved in Innoslate yet.")
    await w.page.unroute("**/comments", stop)
    await w.open("comments")   # the window was closed. It is finished later, and no second ticket is made
    await row(w, "Name the source.").get_by_role("button", name="Add a person").click()
    d = w.frame.locator("dialog[open]")
    await expect(d).to_contain_text("CAP-1 was already created.")
    await d.get_by_role("button", name="Create ticket").click()
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert list(w.jira.issues) == ["CAP-1"] and w.store.comments[0]["description"].count("CAP-1") == 1


async def test_a_lost_answer_from_jira_makes_no_second_ticket(review):
    w = review
    w.jira.index_lag = 3600
    w.jira.inject(POST_ISSUE, method="POST", drop=True, after_handle=True)
    d = await write(w, "UN.1.1", "Name the source.", "acc-2", on(2))
    await d.get_by_role("button", name="Post and create ticket").click()
    await expect(w.frame.locator("dialog[open]")).to_contain_text("Everything is linked both ways.")
    assert list(w.jira.issues) == ["CAP-1"]


@pytest.mark.parametrize("arrived", [True, False])
async def test_a_lost_answer_from_innoslate_posts_no_second_comment(review, arrived):
    w = review

    async def lose(route):
        if route.request.method == "POST":
            if arrived:
                await route.fetch()
            return await route.abort()
        await route.continue_()
    await w.page.route("**/comments", lose)
    d = await write(w, "UN.1.1", "Name the source.")
    await d.get_by_role("button", name="Post comment").click()
    if arrived:
        await row(w, "Name the source.").wait_for()
    else:
        await expect(d).to_contain_text("your comment wasn't posted. Try again.")
        await w.page.unroute("**/comments", lose)
        await d.get_by_role("button", name="Post comment").click()
        await row(w, "Name the source.").wait_for()
    assert len(w.store.comments) == 1


async def test_resolved_here_and_open_in_jira(review):
    w = review
    said(w, "need", "Name the source.", w.jira.seed_issue("CAP", "Comment", assignee_id="acc-2", duedate=on(-4)))
    await w.open("comments")
    r = row(w, "Name the source.")
    await expect(r).to_contain_text("4 days late")
    await r.get_by_role("button", name="Resolve").click()
    await expect(w.frame.locator("#view")).to_contain_text("CAP-1 is still open in Jira, so close it there too.")
    await expect(r).to_contain_text("Resolved here, but CAP-1 is still open in Jira.")
    assert w.store.comments[0]["resolved"] and "CAP-1" in w.store.comments[0]["description"] and w.jira.issues["CAP-1"]["status"] == "To Do"
    assert "late" not in (await r.inner_text()).lower()
    w.jira.issues["CAP-1"]["status"] = "Done"
    await w.open("comments")
    await expect(r).to_have_count(0)
    await w.frame.get_by_role("button", name="Resolved (1)").click()
    await expect(r).to_contain_text("Resolved by student")


async def test_what_the_window_refuses(review):
    w = review
    d = await write(w, "UN.1.1", "Name the source.", "acc-2")
    for due, words in ((None, "Pick a date too"), (on(-1), "That date has passed.")):
        if due:
            await d.get_by_label("By when").fill(due)
        await d.get_by_role("button", name="Post and create ticket").click()
        await expect(d.get_by_role("alert")).to_contain_text(words)
    assert not w.store.comments and not w.jira.issues


async def test_a_comment_on_the_page_of_an_item(review):
    w = review
    said(w, "need", "Name the source.", w.jira.seed_issue("CAP", "Comment", assignee_id="acc-2", duedate=on(1)))
    await w.open("overview")
    await row(w, "Name the source.").get_by_role("button", name="Reply").click()
    form = w.frame.locator("#item-comments")
    await expect(form.locator(".comment")).to_contain_text(re.compile(r"Name the source\..*CAP-1, for Second Member, by .*, tomorrow", re.S))
    assert "atlassian.net" not in await form.locator(".comment").inner_text()
    await form.get_by_role("button", name="Write a new comment instead").click()
    await form.get_by_label("New comment").fill("And the unit.")
    await form.get_by_role("button", name="Pick a person and a date").click()
    d = w.frame.locator("dialog.wide[open]")
    await expect(d.get_by_label("What needs to change?")).to_have_value("And the unit.")
    await d.get_by_label("By when").fill(on(1))
    await d.get_by_role("button", name="Post and create ticket").click()
    await expect(w.frame.locator("dialog.wide[open]")).to_contain_text("Everything is linked both ways.")
    await w.frame.get_by_role("button", name="Done", exact=True).click()
    await expect(form.locator(".comment")).to_have_count(2)


async def test_a_closed_ticket_without_a_change_says_so(review):
    w = review
    for item, later in (("need", 1000), ("doc", -1000)):   # the comment came after the last change, and before it
        said(w, item, f"Fix the {item}.", w.jira.seed_issue("CAP", "Comment", assignee_id="acc-2", duedate=on(1), status="Done"), created=w.store.E[w.ids[item]]["modified"] + later)
    await w.open("comments")
    await expect(row(w, "Fix the need.")).to_contain_text("Done in Jira, but UN.1.1 has not changed since this comment.")
    await expect(row(w, "Fix the doc.")).to_contain_text("Done in Jira. Somebody has to check it")


async def test_with_the_keyboard_alone(review):
    w = review
    k = w.page.keyboard
    await w.frame.locator("#add-comment").focus()
    await k.press("Enter")
    await w.frame.get_by_label("By when").wait_for()
    await k.type("UN.1.1")
    await k.press("Enter")
    await k.type("Name the source.")
    post = w.frame.get_by_role("button", name="Post comment")
    for _ in range(9):
        await k.press("Tab")
        if await post.evaluate("b => b === document.activeElement"):
            break
    await k.press("Enter")
    await expect(w.frame.locator("#view")).to_contain_text("Your comment on UN.1.1 is posted.")
    await expect(w.frame.locator("#add-comment")).to_be_focused()   # and goes on from here
