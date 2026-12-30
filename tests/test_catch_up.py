"""After a teammate's change only that change is read, and the project is then the same as when all of it is read again."""
from __future__ import annotations

import copy
import time

import samples
from project_pages import pages  # noqa: F401  the fixture

# The project as the page has it, in one order: items, links and labels.
NOW = """async fresh => { const m = await connector.model({ fresh }), by = (a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1;
  return m.items.map(e => ({ ...e, rels: [...e.rels].sort(by) })).sort((a, b) => a.id - b.id); }"""


async def reopened(page, pages):  # noqa: F811
    """What the page asks Innoslate for when somebody opens it again."""
    await page.frame_locator("iframe[title='Project overview']").locator("#back").click()
    page.store.gets.clear()
    _, f, js = await pages.again("requirements")
    return f, js, [g for g in page.store.gets if g.endswith("/entities") or g.endswith("/schema")]


async def same(js) -> bool:
    return await js.evaluate(NOW, False) == await js.evaluate(NOW, True)


def edited(store, eid, **change):
    assert store.save([copy.deepcopy(store.E[eid]) | change], "teammate")[0] == 200


async def test_only_what_a_teammate_changed_is_read(pages):  # noqa: F811
    page, _, _ = await pages(samples.chain, "requirements")
    s, i = page.store, page.ids
    edited(s, i["r1"], name="Alert within 4 seconds")   # the first entry of the history, so there is nothing to compare with yet
    await reopened(page, pages)
    edited(s, i["r1"], name="Alert within 3 seconds")
    f, js, all_ = await reopened(page, pages)
    assert not all_
    await f.get_by_text("Alert within 3 seconds").first.wait_for()
    assert await same(js)


async def test_new_linked_and_deleted_items_come_along(pages):  # noqa: F811
    page, _, _ = await pages(samples.chain, "requirements")
    s, i = page.store, page.ids
    edited(s, i["n1"], name="Know at once")
    await reopened(page, pages)
    # a new requirement for a need. The history names only the requirement, the need got a link as well
    new = s.add("Requirement", "SR.1.9", "Ring a bell", "The system shall ring a bell.", links=[("traced from", i["n4"]), ("sourced by", i["sr"])])
    now = int(time.time() * 1000) + 5
    s.changes.insert(0, s.change(None, s.E[new], "teammate", now))
    s.delete(i["risk"], now + 1)
    f, js, all_ = await reopened(page, pages)
    assert not all_
    await f.get_by_text("Ring a bell").first.wait_for()
    items = {e["id"]: e for e in await js.evaluate(NOW, False)}
    assert i["risk"] not in items and new in {r["targetId"] for r in items[i["n4"]]["rels"]}
    assert not [e["id"] for e in items.values() if i["risk"] in {r["targetId"] for r in e["rels"]}]
    assert await same(js)


async def test_everything_is_read_when_the_list_of_changes_is_not_enough(pages):  # noqa: F811
    page, _, _ = await pages(samples.chain, "requirements")
    s, i = page.store, page.ids
    edited(s, i["r1"], name="One")
    await reopened(page, pages)
    for n in range(61):   # more than one look at the history shows
        edited(s, i["r2"], name=f"Weekly summary {n}")
    _, js, all_ = await reopened(page, pages)
    assert all_ and await same(js)
