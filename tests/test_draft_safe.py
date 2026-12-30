"""A draft is never lost and never saved twice: two tabs, an answer that gets lost on the way, a browser that cannot keep anything."""
from __future__ import annotations

import re

import pytest
from page_list import go
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401  the fixture
from samples import chain

ALPHA, BETA, GAMMA = "Supervisors need a loud alarm.", "Operators need gloves that fit the tablet.", "Cleaners need to know when the floor is free."


async def add(f, text: str) -> None:
    await go(f, "needs")
    await f.locator("#view").get_by_role("button", name="Add user need", exact=True).first.click()
    sheet = f.locator("dialog.sheet[open]")
    await sheet.locator("textarea").first.fill(text)
    await sheet.get_by_role("button", name="Add user need", exact=True).click()
    await expect(f.locator("dialog")).to_have_count(0)


async def second_tab(page):
    """The same project once more, beside the first."""
    other = await page.context.new_page()
    other.set_default_timeout(10000)
    await other.goto(page.url)
    await other.get_by_role("button", name="Project overview").click()
    f = other.frame_locator("iframe[title='Project overview']")
    await f.locator("#work").wait_for()
    return other, f


async def preview(f) -> None:
    await f.locator("#save").click()
    await expect(f.get_by_role("button", name="Save to Innoslate")).to_be_enabled()


async def saved(f) -> None:
    await f.get_by_role("heading", name="Saved", exact=True).wait_for()
    await f.get_by_role("button", name="Done", exact=True).click()


def copies(page, text: str) -> int:
    return sum(text in e["description"] for e in page.store.E.values())


async def lose_answers(page, arrives: bool) -> None:
    """Innoslate stores the next saves, or never gets them. The page hears nothing either way."""
    async def lost(route):
        if route.request.method == "POST":
            if arrives:
                await route.fetch()
            return await route.abort()
        await route.continue_()
    await page.route(re.compile("/entities$"), lost)


async def test_two_tabs_keep_what_both_wrote(pages):  # noqa: F811
    page, one, _ = await pages(chain, "needs")
    other, two = await second_tab(page)
    await add(one, ALPHA)
    await expect(two.locator("#bar")).to_contain_text("1 user need in draft")
    await add(two, BETA)
    await expect(one.locator("#bar")).to_contain_text("2 user needs in draft")
    await page.reload()
    _, one, _ = await pages.again("overview")
    await expect(one.locator("#bar")).to_contain_text("2 user needs in draft")
    await go(one, "needs")
    for text in (ALPHA, BETA):
        await expect(one.locator("#view")).to_contain_text(text)
    await save(one)
    assert copies(page, ALPHA) == copies(page, BETA) == 1 and len({e["number"] for e in page.store.E.values()}) == len(page.store.E)


async def test_a_draft_saved_in_one_tab_is_not_saved_again_in_the_other(pages):  # noqa: F811
    page, one, _ = await pages(chain, "needs")
    other, two = await second_tab(page)
    await add(one, ALPHA)
    await preview(one)   # open here while the other tab saves
    await save(two)
    await expect(one.locator("#bar")).to_be_hidden()
    await one.get_by_role("button", name="Save to Innoslate").click()
    await expect(one.locator("dialog[open]")).to_contain_text("Your draft is empty now. It was saved or undone in another tab.")
    await one.get_by_role("button", name="Done", exact=True).click()
    await expect(one.locator("#view")).to_contain_text(ALPHA)
    assert copies(page, ALPHA) == 1


async def test_both_tabs_save_at_once(pages):  # noqa: F811
    """The second waits for the first. What was written meanwhile stays in the draft."""
    page, one, js = await pages(chain, "needs")
    other, two = await second_tab(page)
    await add(one, ALPHA)
    await preview(two)
    started = []

    async def slow(route):
        if route.request.method == "POST":
            started.append(1)
            await page.wait_for_timeout(1500)
        await route.continue_()
    await page.route(re.compile("/entities$"), slow)
    await preview(one)
    await one.get_by_role("button", name="Save to Innoslate").click()
    await two.get_by_role("button", name="Save to Innoslate").click()
    await saved(one)
    await expect(two.locator("dialog[open]")).to_contain_text("Your draft is empty now.")
    await two.get_by_role("button", name="Done", exact=True).click()
    assert copies(page, ALPHA) == 1
    await add(one, BETA)
    await preview(one)
    started.clear()
    await one.get_by_role("button", name="Save to Innoslate").click()
    while not started:
        await page.wait_for_timeout(20)
    await add(two, GAMMA)
    await saved(one)
    await expect(one.locator("#bar")).to_contain_text("1 user need in draft")
    await save(one)
    assert [copies(page, t) for t in (ALPHA, BETA, GAMMA)] == [1, 1, 1]


async def unanswered(pages, arrives: bool):  # noqa: F811
    """A new need, an edit and a link, saved while the answer gets lost."""
    page, f, js = await pages(chain, "needs")
    await add(f, ALPHA)
    await js.evaluate("""async r => { const m = await connector.model(), S = m.schema, e = m.items.find(x => x.id === r), t = S.relation('traced from').id;
      Draft.edit(e, { name: 'Alert at once' }); Draft.link(r, t, Draft.data().create[0].key, S.back(t)); }""", page.ids["r3"])
    await page.reload()
    page, f, js = await pages.again("needs")
    await lose_answers(page, arrives)
    await preview(f)
    await f.get_by_role("button", name="Save to Innoslate").click()
    window = f.locator("dialog[open]")
    await expect(window).to_contain_text("Innoslate did not answer, so this may already be saved. Your draft is still here. \"Try again\" first looks at what arrived, so nothing is saved twice.")
    await page.unroute(re.compile("/entities$"))
    return page, f, js, window


def right(page) -> bool:
    """Everything is there, once."""
    s, r = page.store, page.store.E[page.ids["r3"]]
    [need] = [e for e in s.E.values() if ALPHA in e["description"]]
    return r["name"] == "Alert at once" and need["id"] in {x["targetId"] for x in r["rels"]} and len({e["number"] for e in s.E.values()}) == len(s.E)


@pytest.mark.parametrize("arrives", [True, False])
async def test_a_lost_answer_makes_no_second_copy(pages, arrives):  # noqa: F811
    page, f, _, window = await unanswered(pages, arrives)
    assert copies(page, ALPHA) == arrives
    await window.get_by_role("button", name="Try again").click()
    await saved(f)
    await expect(f.locator("#bar")).to_be_hidden()
    assert right(page) and len(page.store.posts) == 1


async def test_a_lost_answer_and_a_new_page(pages):  # noqa: F811
    """The page was closed before anybody tried again. Opening it finds what arrived."""
    page, _, _, _ = await unanswered(pages, True)
    await page.reload()
    page, f, _ = await pages.again("needs")
    await expect(f.locator("#bar")).to_be_hidden()
    assert right(page) and len(page.store.posts) == 1


async def test_what_is_written_after_a_lost_answer_is_kept(pages):  # noqa: F811
    page, f, js, window = await unanswered(pages, True)
    await window.get_by_role("button", name="Keep editing").click()
    await expect(f.locator("dialog")).to_have_count(0)
    await js.evaluate("() => { const c = Draft.data().create[0]; Draft.edit({ id: c.key }, { name: 'Louder' }); }")
    await add(f, BETA)
    await f.locator("#save").click()
    await expect(window).to_contain_text("Your last save did arrive. 2 changes ready to save.")   # the new need and the other name
    await f.get_by_role("button", name="Save to Innoslate").click()
    await saved(f)
    await expect(f.locator("#bar")).to_be_hidden()
    [need] = [e for e in page.store.E.values() if ALPHA in e["description"]]
    assert need["name"] == "Louder" and right(page) and copies(page, BETA) == 1


async def test_an_edit_alone_and_a_lost_answer(pages):  # noqa: F811
    page, f, js = await pages(chain, "requirements")
    await js.evaluate("async r => { const e = (await connector.model()).items.find(x => x.id === r); Draft.edit(e, { name: 'Alert at once', html: '<p>The system shall alert at once.</p>' }); }", page.ids["r3"])
    await page.reload()
    page, f, js = await pages.again("requirements")
    await lose_answers(page, True)
    await preview(f)
    await f.get_by_role("button", name="Save to Innoslate").click()
    again = f.get_by_role("button", name="Try again")
    await expect(again).to_be_enabled()
    await page.unroute(re.compile("/entities$"))
    await again.click()
    await saved(f)
    await expect(f.locator("#bar")).to_be_hidden()
    assert len(page.store.posts) == 1


async def test_a_browser_that_cannot_keep_the_draft_says_so(pages):  # noqa: F811
    page, f, js = await pages(chain, "needs")
    warning = f.locator("#bar").get_by_text("This browser cannot keep your draft. Save before you close this page.")
    await add(f, ALPHA)
    await expect(warning).to_have_count(0)
    await js.evaluate("() => { let s = 'x'.repeat(1 << 20), n = 0; while (s.length) try { localStorage.setItem('zz' + n++, s); } catch { s = s.slice(0, s.length >> 1); } }")
    await add(f, BETA)
    await expect(warning).to_be_visible()
    await expect(f.locator("#bar")).to_contain_text("2 user needs in draft")
    await js.evaluate("() => Object.keys(localStorage).filter(k => k.startsWith('zz')).forEach(k => localStorage.removeItem(k))")
    await add(f, GAMMA)   # there is room again, so all of it is kept
    await expect(warning).to_have_count(0)
    await page.reload()
    _, f, _ = await pages.again("needs")
    await expect(f.locator("#bar")).to_contain_text("3 user needs in draft")
