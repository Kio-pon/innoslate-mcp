"""An open question or a risk gets its owner in the form that makes it, and its Jira ticket from the same save. Atlassian is the stand-in of fake_jira.py."""
from __future__ import annotations

import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_jira_tickets import POST_ISSUE, SITE, door, ready, world  # noqa: F401
from test_project_pages import by_number, linked
from test_standard import APP


async def save(f):
    await f.get_by_role("button", name="Preview and save").click()
    d = f.locator("dialog[open]")
    await expect(d.get_by_role("button", name="Save to Innoslate")).to_be_enabled()
    await d.get_by_role("button", name="Save to Innoslate").click()
    return d


def words(store, number):
    return by_number(store)[number]["description"]


async def test_a_question_is_saved_with_its_owner_and_ticket(ready):  # noqa: F811
    w = ready
    await w.frame.get_by_role("button", name="Add open question").click()
    sheet = w.frame.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("How long are alerts kept?")
    await sheet.get_by_label("Who will own it?").select_option("Second Member")
    await sheet.get_by_label("Resolve by").fill("2027-02-01")
    await sheet.get_by_role("button", name="Add open question", exact=True).click()
    assert not w.made()   # nothing leaves the draft before the save
    await w.frame.locator(".rows").get_by_role("button", name="Edit ISS.3").first.click()   # a draft keeps who was picked
    await expect(sheet.get_by_label("Who will own it?")).to_have_value("acc-2")
    await sheet.get_by_role("button", name="Close").click()
    d = await save(w.frame)
    await expect(d).to_contain_text("CAP-1 is ready, for Second Member, by Feb 1, 2027")
    t = w.jira.issues["CAP-1"]
    assert (t["summary"], t["assignee"], t["duedate"]) == ("ISS.3 How long are alerts kept?", "acc-2", "2027-02-01")
    assert words(w.store, "ISS.3").startswith(f"<p>{SITE}/browse/CAP-1</p>") and len(w.made()) == 1


async def test_an_owner_can_wait_and_an_open_ticket_can_be_joined(ready):  # noqa: F811
    w = ready
    key = w.jira.seed_issue("CAP", "Size the memory")
    await w.frame.get_by_role("button", name="Add risk", exact=True).first.click()
    sheet = w.frame.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("Memory runs full")
    await sheet.get_by_label("Or link an open ticket").fill(key)
    await sheet.get_by_role("button", name="Add and write another").click()
    await sheet.get_by_label("Name", exact=True).fill("Tag masked by metal")
    await expect(sheet.get_by_label("Who will own it?")).to_have_value("")
    await sheet.get_by_role("button", name="Add risk", exact=True).click()
    d = await save(w.frame)
    await expect(d).to_contain_text("Everything is linked both ways.")
    assert w.jira.issues[key]["summary"] == "RSK.3 Size the memory" and key in words(w.store, "RSK.3")
    (made,) = [t for k, t in w.jira.issues.items() if k != key]
    assert made["summary"] == "RSK.4 Tag masked by metal" and not made["assignee"]


async def test_a_refused_ticket_says_so_after_the_save(ready):  # noqa: F811
    w = ready
    w.jira.inject(POST_ISSUE, method="POST", status=400, body={"errorMessages": ["The project is closed."]})
    await w.frame.get_by_role("button", name="Add open question").click()
    sheet = w.frame.locator("dialog.sheet[open]")
    await sheet.get_by_label("Name", exact=True).fill("How cold?")
    await expect(sheet.get_by_label("Who will own it?")).to_be_visible()
    await sheet.get_by_role("button", name="Add open question", exact=True).click()
    d = await save(w.frame)
    await expect(d).to_contain_text("The project is closed.")
    assert "ISS.3" in by_number(w.store)
    await d.get_by_role("button", name="Try again").click()
    await expect(d).to_contain_text("Everything is linked both ways.")


async def test_a_tbd_asks_what_is_missing(ready):  # noqa: F811
    w = ready
    await w.inner.evaluate(APP)
    await w.inner.evaluate("() => app.create('requirements')")
    sheet = w.frame.locator("dialog.sheet[open]")
    ask = sheet.get_by_label("What is missing?")
    await expect(ask).to_be_hidden()
    await sheet.locator("textarea.main-text").fill("The system shall keep alerts for TBD days.")
    await ask.fill("How long are alerts kept?")
    await sheet.get_by_label("What goes wrong if the guess is off?").fill("The memory fills up.")
    await sheet.get_by_label("Who will own it?").select_option("Test Student")
    await sheet.get_by_role("button", name="Add stakeholder requirement", exact=True).click()
    d = await save(w.frame)
    await expect(d).to_contain_text("CAP-1 is ready, for Test Student")
    n = by_number(w.store)
    made = next(e for e in n.values() if "TBD" in e["description"])
    assert n["ISS.3"]["name"] == "How long are alerts kept?" and linked(w.store, n["ISS.3"]["id"], "caused by", made["id"])
    assert "If the guess is off: The memory fills up." in n["ISS.3"]["description"] and w.jira.issues["CAP-1"]["summary"].startswith("ISS.3 ")


async def test_without_jira_the_form_still_saves(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "risks")
    await js.evaluate(APP)
    await js.evaluate("id => app.create('system', [app.ctx.g.byId.get(id)])", page.ids["r1"])
    sheet = f.locator("dialog.sheet[open]")
    await sheet.locator("textarea.main-text").fill("The system shall work at TBD degrees.")
    await expect(sheet).to_contain_text("No owner yet: the Jira ticket is missing.")
    await sheet.get_by_label("What is missing?").fill("How cold does it get?")
    await sheet.get_by_role("button", name="Add system requirement", exact=True).click()
    d = await save(f)
    await expect(d).to_contain_text("Saved")
    n = by_number(page.store)
    assert linked(page.store, n["ISS.2"]["id"], "caused by", next(e for e in n.values() if "at TBD" in e["description"])["id"])
    await d.get_by_role("button", name="Done").click()
    assert await js.evaluate("() => Gaps.find(app).filter(x => x.rule.id === 'A17').map(x => x.e.number)") == ["ISS.2"]
    await js.evaluate("id => app.edit(app.ctx.g.byId.get(id))", n["ISS.2"]["id"])
    await expect(f.locator("dialog.sheet[open]")).to_contain_text("No Jira ticket yet, so nobody owns it.")


async def test_a_tbd_left_open_never_blocks(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "risks")
    await js.evaluate(APP)
    await js.evaluate("id => app.edit(app.ctx.g.byId.get(id))", page.ids["b1"])
    sheet = f.locator("dialog.sheet[open]")
    await sheet.locator("textarea.main-text").fill("The system shall tell one item in TBD seconds.")
    await expect(sheet.get_by_label("What is missing?")).to_be_visible()
    await sheet.get_by_role("button", name="Save to draft").click()
    await expect(sheet).to_have_count(0)
    await js.evaluate("() => app.go('gaps')")
    await expect(f.locator("#view")).to_contain_text("TBD, and no open question asks for the answer")
