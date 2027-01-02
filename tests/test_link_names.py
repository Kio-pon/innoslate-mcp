"""On the standard a link counts only when it has the name the standard gives it. An older project counts any."""
import pytest
import samples_standard as standard
from playwright.async_api import expect
from test_standard import APP, pages  # noqa: F401

FOUND = "() => { const m = {}; for (const x of Gaps.find(app)) (m[x.e.number] ??= []).push(x.rule.id); return m; }"


def planted(link):
    """A clean project with new items, each joined to the next stage by this link, or by the right one."""
    def fill(store):
        i, a = standard.clean(store), store.add
        say = lambda right: link or right  # noqa: E731
        a("Statement", "UN.1.50", "Loader: sit", "The loader can sit.", links=[("sourced by", i["un"]), ("traced from", i["x1"]), (say("traced to"), i["r1"])])
        a("Requirement", "SR.1.51", "Carried", "The system shall work.", links=[("sourced by", i["sr"]), ("traced from", i["n1"]), ("verified by", i["vr1"]), (say("traced to"), i["s1"])])
        a("Requirement", "SYS.1.51", "Checked", "The system shall work.", links=[("sourced by", i["sys"]), ("traced from", i["r1"]), (say("verified by"), i["vs1"]), ("satisfied by", i["read"])])
        a("Issue", "ISS.51", "Who?", "Who loads it?", links=[(say("caused by"), i["r1"])])
        return i
    return fill


@pytest.mark.parametrize("link", [None, "related to"])
async def test_the_name_of_a_link_counts(pages, link):  # noqa: F811
    page, f, js = await pages(planted(link), "guide")
    await js.evaluate(APP)
    found = await js.evaluate(FOUND)
    for number, rule in (("UN.1.50", "B1"), ("SR.1.51", "B5"), ("SYS.1.51", "B4"), ("ISS.51", "A7")):
        assert (rule in found.get(number, [])) is bool(link), (number, rule, found.get(number))
    assert await js.evaluate("() => { const g = app.ctx.g, e = n => g.items.find(x => x.number === n); return [g.reaches(e('UN.1.50'), ['requirements']), g.reaches(e('SR.1.51'), ['system']), g.reaches(e('SYS.1.51'), ['checks'])]; }") == [not link] * 3


@pytest.mark.parametrize("matrix,row,col", [("M14", "VR.1.50", "TS.1.2.1"), ("M9", "SUBSYS.1.50", "AST.1.1")])
async def test_a_dot_in_a_matrix_is_the_right_link(pages, matrix, row, col):  # noqa: F811
    """A square with only a wrong link is empty, and a click adds the right one."""
    def fill(store):
        i, by = standard.clean(store), lambda n: next(e["id"] for e in store.E.values() if e["number"] == n)
        store.add("Requirement", row, "Alone", "The unit shall show it.", links=[("sourced by", by(row.rsplit(".", 1)[0])), ("related to", by(col))])
        return i
    page, f, js = await pages(fill, "guide")
    await js.evaluate(APP)
    await js.evaluate("m => app.go('matrix', { filter: m })", matrix)
    cell = f.get_by_role("gridcell", name=f"{row}, {col}, not linked")
    await cell.click()
    await expect(f.get_by_role("gridcell", name=f"{row}, {col}, linked")).to_be_visible()
    assert await js.evaluate("() => Draft.data().link.map(l => app.ctx.S.relationName(l.rel))") in (["verified by"], ["verifies"], ["satisfied by"], ["satisfies"])
