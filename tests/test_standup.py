"""What a standup asks, on Missing links: TBDs now and a week ago, risks nobody acts on, tickets that closed without an answer, and one chain."""
from __future__ import annotations

import time

import pytest
import samples_standard as standard
import test_jira_tickets
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_jira_page import ticket
from test_jira_tickets import door, ready, world  # noqa: F401
from test_standard import APP

DAY = 86_400_000


def tbd(store):
    i = standard.clean(store)
    now = int(time.time() * 1000)
    store.rewrite(i["s1"], now - 20 * DAY, description="<p>The system shall notice TBD items.</p>")
    store.rewrite(i["s2"], now - 20 * DAY, description="<p>The system shall keep the list for TBD weeks.</p>")
    store.rewrite(i["s2"], now - 2 * DAY, description="<p>The system shall keep the list for 4 weeks.</p>")   # somebody found out
    return i


async def test_tbds_now_and_a_week_ago(pages):  # noqa: F811
    page, f, js = await pages(tbd, "gaps")
    box = f.locator("#gp-standup")
    await expect(box).to_contain_text("1 requirement or check says TBD. A week ago it was 2.")
    await box.get_by_role("button", name="Show what says TBD").click()
    await expect(f.locator("#gp-due-5")).to_have_attribute("aria-pressed", "true")
    await expect(box).to_have_count(0)   # it belongs to the standup, not to a gate
    await expect(f.locator("[data-rule=B12]")).to_have_attribute("data-id", str(page.ids["s1"]))


async def test_risks_and_a_chain(pages):  # noqa: F811
    def idle(store):
        i = tbd(store)
        i["idle"] = store.add("Risk", "RSK.9", "The reader gets wet", "Rain reaches the door.", links=[("caused by", i["s1"])])
        return i
    _, f, _ = await pages(idle, "gaps")
    box = f.locator("#gp-standup")
    await expect(box).to_contain_text("has nothing that reduces it.")
    await expect(box).to_contain_text("Changed last: SYS.1.2")
    await box.get_by_role("button", name="Show the risks that nothing reduces").click()
    await expect(f.locator("#rk-h")).to_contain_text("Nothing reduces these risks (1)")


@pytest.fixture
def strict(monkeypatch):
    monkeypatch.setattr(test_jira_tickets, "questions", standard.clean)


async def test_a_ticket_that_closed_without_an_answer(strict, ready):  # noqa: F811
    w = ready
    w.ids["open"] = w.store.add("Issue", "ISS.8", "How wide is the door?", "Words.", links=[("caused by", w.ids["s1"])])
    key = ticket(w, "open", status="Done")
    await w.open("gaps")
    box = w.frame.locator("#gp-standup")
    await expect(box).to_contain_text(f"{key} is closed, but ISS.8 is still open. What was the answer?")
    await box.get_by_role("button", name="Open ISS.8").click()
    await expect(w.frame.locator("dialog.sheet[open]")).to_contain_text("closed in Jira but still open here")


async def test_an_older_project_is_left_as_it_was(pages):  # noqa: F811
    from samples import chain
    _, f, _ = await pages(chain, "gaps")
    await expect(f.locator("#gp-h")).to_be_visible()
    await expect(f.locator("#gp-standup")).to_have_count(0)
