"""The instructor's page: what came back, what is late, and what changed since the last look. And that students lose nothing by it."""
from __future__ import annotations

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
    await expect(w.frame.locator("#view")).to_contain_text("Sign in with Jira once, so your comments can have a person and a date.")
    await expect(w.frame.locator("#rv-comments")).to_contain_text("No comments yet.")
    await expect(w.frame.locator("[data-group='kind:issues']")).to_contain_text("2 items")
