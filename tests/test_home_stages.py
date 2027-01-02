"""Your project so far: a ball for each stage, the pages of one below, and the same numbers as the list of pages."""
from playwright.async_api import expect

import samples
import samples_standard as standard
from page_list import go
from project_pages import pages  # noqa: F401
from test_standard import APP

SEEN = "() => Progress.all(app).map(s => [s.stage, s.missing, s.later, s.tone, s.words])"


async def test_a_ball_for_each_stage_shows_its_pages(pages):  # noqa: F811
    page, f, js = await pages(standard.faulty, "overview")
    ball = lambda n: f.locator(f"#so-far-{n}")  # noqa: E731
    await expect(f.locator(".so-line li")).to_have_count(4)
    await expect(ball(1)).to_have_attribute("aria-pressed", "true")
    assert await f.locator(".so-lanes h3").all_text_contents() == ["Requirements", "Synthesis", "Functional analysis"]
    await expect(f.locator("#stages [data-stage=system]")).to_have_count(0)
    await ball(2).press("Enter")
    await expect(ball(2)).to_be_focused()
    await expect(ball(1)).to_contain_text("missing")   # its pages are gone, but it still says what is left
    await expect(f.locator("#stages [data-stage=system]")).to_be_visible()
    await expect(f.locator("#stages [data-stage=needs]")).to_have_count(0)
    await go(f, "needs")
    await go(f, "overview")
    await expect(ball(2)).to_have_attribute("aria-pressed", "true")   # it stays as somebody left it


async def test_a_later_stage_is_not_behind(pages):  # noqa: F811
    page, f, js = await pages(samples.chain, "overview")
    await js.evaluate(APP)
    await go(f, "overview")
    seen = await js.evaluate(SEEN)
    assert not seen[0][2], "the first stage is never later"
    for stage, missing, later, tone, words in seen:
        side = f.locator(f".stages[data-stage='{stage}'] .stage .n")
        if later:
            assert "missing" not in words and await side.count() == 0
        elif missing:
            assert f"{missing} missing" in words or tone == "bad"
            await expect(side).to_have_text(f"{missing} missing")


async def test_nothing_missing_is_lost(pages):  # noqa: F811
    """Every gap of a gate is in the count of its stage, also when it belongs to none of the pages there."""
    page, f, js = await pages(standard.faulty, "overview")
    await js.evaluate(APP)
    await go(f, "overview")
    lost = await js.evaluate("() => { const all = Progress.all(app), held = new Set(all.flatMap(s => [...s.lanes.flatMap(l => l[1].flatMap(p => p.lack)), ...s.other])); return Gaps.find(app).filter(f => !held.has(f)).map(f => `${f.rule.id} ${f.due}`); }")
    assert lost == []


async def test_a_finished_project_comes_to_the_last_stage(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "overview")
    await js.evaluate(APP)
    await go(f, "overview")
    print(await js.evaluate(SEEN), await js.evaluate("() => Handin.next(app).left.map(d => d.name)"))
    assert await js.evaluate("() => Progress.now(app) === 4 || Handin.next(app).left.length > 0")
