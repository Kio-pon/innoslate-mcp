"""The traceability matrix with two user needs documents, and the pairs the standard needs."""
from __future__ import annotations

import re

import samples
import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages, save  # noqa: F401
from test_project_pages import linked

HEADS = "[...document.querySelectorAll('.mx-top')].map(n => n.textContent)"


def two(store):
    i = standard.clean(store)
    i["un2"] = store.add("Artifact", "UN.2", "Operator needs", labels=["Requirements Document"])
    for n, words in enumerate(["The operator can hear the bell.", "The operator can stop the belt."], 1):
        i[f"o{n}"] = store.add("Statement", f"UN.2.{n}", f"Operator: {words.split()[-1]}", words, links=[("sourced by", i["un2"])])
    return i


async def test_two_user_needs_documents_in_one_matrix(pages):  # noqa: F811
    page, f, js = await pages(two, "matrix")
    i, s = page.ids, page.store
    assert await js.evaluate(HEADS) == ["UN.1.1", "UN.1.2", "UN.2.1", "UN.2.2"], "the needs of both, one document after the other"
    await expect(f.locator("#view")).to_contain_text("2 empty columns of 4")
    pick = f.get_by_label("Columns: all documents")
    await pick.select_option(label="UN.2 Operator needs")
    assert await js.evaluate(HEADS) == ["UN.2.1", "UN.2.2"]
    await f.get_by_role("gridcell", name="SR.1.2, UN.2.1, not linked").click()
    await f.get_by_label("Columns: all documents").select_option(label="Columns: all documents")
    await expect(f.get_by_role("gridcell", name="SR.1.2, UN.2.1, linked")).to_be_visible()
    await expect(f.get_by_role("gridcell", name="SR.1.2, UN.1.2, linked")).to_be_visible()
    await f.get_by_role("button", name="Empty columns (1)").click()
    assert await js.evaluate(HEADS) == ["UN.2.2"]
    await save(f)
    assert linked(s, i["r2"], "traced from", i["o1"]) and linked(s, i["r2"], "traced from", i["n2"])


async def test_every_pair_opens_and_writes_the_link_of_the_standard(pages):  # noqa: F811
    page, f, js = await pages(two, "matrix")
    names = await f.locator("#pair option").all_text_contents()
    assert "Validation vs. verification plan" in names and "Scenarios vs. stakeholder requirements" in names and "Validation vs. user needs" not in names
    for name in names:
        await f.locator("#pair").select_option(label=name)
        await expect(f.locator("#view h1")).to_have_text("Traceability matrix")
    await f.locator("#pair").select_option(label="Scenarios vs. stakeholder requirements")
    await f.get_by_role("gridcell", name=re.compile(r"ACT\.1\.1, SR\.1\.2, not linked")).click()
    await save(f)
    assert linked(page.store, page.ids["r2"], "satisfied by", page.ids["sc1"])


async def test_an_older_project_keeps_validation_against_needs(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "matrix")
    await f.locator("#pair").select_option(label="Validation vs. user needs")
    await expect(f.get_by_role("gridcell", name="VAL.1, UN.1.1, linked")).to_be_visible()


FIVE = {"M7": (["SYS.1.1", "SYS.1.2", "SYS.1.3"], ["AST.1.1", "AST.1.2"]), "M9": (["SUBSYS.1.1", "SUBSYS.1.2", "SUBSYS.1.3", "SUBSYS.1.4"], ["AST.1.1", "AST.1.2"]), "M12": (["SUBSYS.1.2"], ["AST.1.1.1"]),
        "M14": ([f"VR.{a}.{b}" for a, n in ((1, 2), (2, 3), (3, 4)) for b in range(1, n + 1)], ["TS.1.1.1", "TS.1.2.1"]), "M15": (["SUBSYS.1.1", "SUBSYS.1.3"], ["ACT.1.1.2.1", "ACT.1.1.2.2"])}


async def test_the_five_matrices_of_the_standard(pages):  # noqa: F811
    page, f, js = await pages(standard.clean, "matrix")
    names = {n.split()[0]: n for n in await f.locator("#pair optgroup[label='From the standard'] option").all_text_contents()}
    assert list(names) == list(FIVE)
    for m, (rows, cols) in FIVE.items():
        await f.locator("#pair").select_option(label=names[m])
        await expect(f.get_by_role("columnheader").first).to_be_visible()
        assert sorted(await js.evaluate("[...document.querySelectorAll('.mx-side .num')].map(n => n.textContent)")) == rows, m
        assert sorted(await js.evaluate(HEADS)) == cols, m
        await expect(f.locator("#view")).to_contain_text("No empty rows")
        await expect(f.locator("#view")).to_contain_text("No empty columns")
    # M7 is filled in in Innoslate (test_recorded_there), the others here: the link is written as the standard names it, and an empty column is seen at once
    await f.locator("#pair").select_option(label=names["M9"])
    await f.get_by_role("gridcell", name="SUBSYS.1.3, AST.1.2, linked").click()
    await expect(f.locator("#view")).to_contain_text("1 empty row of 4")
    await expect(f.locator("#view")).to_contain_text("1 empty column of 2")
    await f.get_by_role("gridcell", name="SUBSYS.1.3, AST.1.1, not linked").click()
    await expect(f.locator("#msay")).to_contain_text("is met by")
    await save(f)
    assert linked(page.store, page.ids["b3"], "satisfied by", page.ids["read"]) and not linked(page.store, page.ids["b3"], "satisfied by", page.ids["keep"])
