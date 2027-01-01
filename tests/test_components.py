"""A subsystem's owner is the lead of the Jira component that carries its number. Atlassian is the stand-in of fake_jira.py."""
from __future__ import annotations

import pytest
import samples_standard as standard
import test_jira_tickets
from page_list import go
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_jira_tickets import door, ready, world  # noqa: F401
from test_standard import APP

MISSING = "() => Gaps.find(app).filter(x => x.rule.id === 'lead').map(x => x.e.number)"


@pytest.fixture
def strict(monkeypatch):
    """The stand-in Innoslate holds the project that follows the standard."""
    monkeypatch.setattr(test_jira_tickets, "questions", standard.clean)


async def components(w, *named):
    w.jira.components["CAP"] = [{"name": n, "lead": lead} for n, lead in named]
    await w.inner.evaluate(APP)
    await w.inner.evaluate("() => Jira.load(app, true)")


async def test_subsystems_without_an_owner_are_listed(strict, ready):  # noqa: F811
    w = ready
    await components(w, ("AST.1.10 Other", "acc-2"), ("AST.1.2 Record keeping", "acc-2"))
    assert await w.inner.evaluate(MISSING) == ["AST.1.1"]   # AST.1.10 is another one
    await components(w, ("ast.1.1 Crossing detection", None), ("AST.1.2 Record keeping", "acc-2"))
    assert await w.inner.evaluate(MISSING) == ["AST.1.1"]   # a component with no lead
    await go(w.frame, "gaps")
    await w.frame.locator("#gp-due-4").click()
    part = w.frame.locator(".ck", has_text="1 subsystem has no owner in Jira")
    await expect(part).to_contain_text("Crossing detection")
    await expect(part.get_by_role("button", name="Open components in Jira")).to_be_visible()
    await part.get_by_role("button", name="Open AST.1.1").click()
    await expect(w.frame.locator("#view")).to_contain_text("The Jira component ast.1.1 Crossing detection has no lead, so nobody owns this subsystem.")
    await components(w, ("AST.1.1 Crossing detection", "acc-1"), ("AST.1.2 Record keeping", "acc-2"))
    assert await w.inner.evaluate(MISSING) == []


async def test_the_page_of_a_subsystem_names_its_owner(strict, ready):  # noqa: F811
    w = ready
    await components(w, ("AST.1.2 Record keeping", "acc-2"))
    await w.inner.evaluate("id => app.open(app.ctx.g.byId.get(id))", w.ids["keep"])
    await expect(w.frame.locator("#view")).to_contain_text("Owner: Second Member, lead of the Jira component AST.1.2 Record keeping.")


async def test_nothing_is_said_when_jira_did_not_answer(strict, ready):  # noqa: F811
    w = ready
    w.jira.inject(r"/components", status=403, body={})
    await components(w)
    assert await w.inner.evaluate(MISSING) == []
    await w.inner.evaluate("id => app.open(app.ctx.g.byId.get(id))", w.ids["keep"])
    await expect(w.frame.locator("#view h1")).to_contain_text("Record keeping")
    await expect(w.frame.locator("#view")).not_to_contain_text("component")


async def test_without_a_sign_in_nothing_is_said(pages):  # noqa: F811
    _, _, js = await pages(standard.clean, "gaps")
    await js.evaluate(APP)
    assert await js.evaluate(MISSING) == []
