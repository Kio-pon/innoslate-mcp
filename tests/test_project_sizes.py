"""Every project page at the window sizes students have. 1536 by 722 is a laptop at 100%; the others are what zooming that window from 50% to 200% gives, a phone, and wide screens."""
from __future__ import annotations

from pathlib import Path

import pytest
import samples
from project_pages import pages  # noqa: F401

CHECK = (Path(__file__).parent / "layout_check.js").read_text(encoding="utf-8")
SIZES = [(320, 640), (390, 800), (768, 361), (1024, 481), (1229, 578), (1396, 656), (1536, 722), (1707, 802), (1920, 902), (2304, 1082), (3072, 1444), (3840, 1800)]


@pytest.mark.parametrize("fill", [samples.empty, samples.chain, samples.big], ids=["empty", "chain", "big"])
async def test_nothing_is_cut_off_or_left_unused(pages, fill):  # noqa: F811
    """Nothing sticks out, overlaps or is cut short, buttons are big enough to press, and a wide window is filled."""
    page, _, js = await pages(fill, "overview")
    names = [n for n in await js.evaluate("[...document.querySelectorAll('[data-page]')].map(b => b.dataset.page)") if n != "write"]
    assert not await js.evaluate(CHECK)
    await js.evaluate("document.querySelector('#view h1').style.cssText = 'width: 40px; overflow: hidden; white-space: nowrap'")
    assert any("CLIPPED" in x for x in await js.evaluate(CHECK)), "the check itself must notice a cut-off heading"
    faults = []
    for width, height in SIZES:
        await page.set_viewport_size({"width": width, "height": height})
        for name in names:
            await js.evaluate("n => { document.querySelector(`[data-page=${n}]`).click(); document.getAnimations().forEach(a => a.finish()); }", name)
            await js.wait_for_timeout(25)
            faults += [f"{name} at {width}: {x}" for x in await js.evaluate(CHECK)]
    assert not faults, "\n".join(faults[:40])
