"""Document check: three answers for each document, and no answer is made up."""
from __future__ import annotations

import samples
import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages  # noqa: F401

READ = "() => [...document.querySelectorAll('.gp-docs tbody tr')].map(r => [r.dataset.doc, ...[...r.children].slice(0, 4).map(c => c.innerText.replace(/\\s+/g, ' ').trim())])"


async def test_three_answers_for_each_document(pages):  # noqa: F811
    def fill(store):
        i = standard.clean(store)
        store.quality(i["sr"])   # somebody pressed Quality Check on two documents
        store.quality(i["sys"])
        prop = {p["name"]: str(p["id"]) for p in store.schema["properties"] if p["type"] in ("QUALITY", "QUALITY_SCORE")}
        store.E[i["s2"]]["attrs"][prop["Quality Score"]] = 56
        store.E[i["s3"]]["attrs"] = {k: v for k, v in store.E[i["s3"]]["attrs"].items() if k not in prop.values()}   # written after the check was run
        store.E[i["r1"]]["attrs"][prop["Quality Score"]] = 78   # the most a computer can give
        i["un2"] = store.add("Artifact", "UN.2", "Operator needs", labels=["Requirements Document"])
        return i
    page, f, js = await pages(fill, "docs")
    rows = {(r[0], r[1].split(" ")[0]): r[2:] for r in await js.evaluate(READ)}
    assert rows == {
        ("people", "SD.1"): ["There, but still empty", "Innoslate only checks requirements", "Not checked yet"],
        ("needs", "UN.1"): ["Yes, with 2 user needs", "Innoslate only checks requirements", "Not checked yet"],
        ("needs", "UN.2"): ["There, but still empty", "Innoslate only checks requirements", "Not checked yet"],
        ("req1", "SR.1"): ["Yes, with 2 requirements", "Yes, all 2 pass", "Not checked yet"],
        ("check1", "VR.1"): ["Yes, with 2 checks", "Not used for checks", "Not checked yet"],
        ("req2", "SYS.1"): ["Yes, with 3 requirements", "1 of 3 pass, 1 not checked yet Did not pass: SYS.1.2", "Not checked yet"],
        ("check2", "VR.2"): ["Yes, with 3 checks", "Not used for checks", "Not checked yet"],
        ("req3", "SUBSYS.1"): ["Yes, with 4 requirements", "Not checked yet", "Not checked yet"],
        ("check3", "VR.3"): ["Yes, with 4 checks", "Not used for checks", "Not checked yet"],
        ("tests", "TS.1"): ["Yes, with 2 tests", "Innoslate only checks requirements", "Not checked yet"]}
    await expect(f.locator("#dc-h")).to_have_text("8 of 10 documents written")
    assert await f.locator(".gp-docs input, .gp-docs select").count() == 0, "there is no way to save the third answer yet"
    await f.get_by_role("button", name="SYS.1.2", exact=True).click()
    await expect(f.locator("dialog.sheet[open]")).to_contain_text("SYS.1.2 List of crossings")


async def test_what_is_missing_says_when_it_is_due(pages):  # noqa: F811
    _, f, js = await pages(samples.empty, "docs")
    rows = await js.evaluate(READ)
    assert len(rows) == 9 and all(r[3:] == ["Nothing to check yet", "Not checked yet"] for r in rows)
    assert [r[1:3] for r in rows[:2]] == [["List of Stakeholders", "Not there yet, due by gate 2"], ["User Needs Document", "Not there yet, due by gate 2"]]


async def test_an_older_project_with_one_plan_for_all_levels(pages):  # noqa: F811
    _, f, js = await pages(samples.chain, "docs")
    rows = {(r[0], r[1]): r[2] for r in await js.evaluate(READ)}
    # The same document stands on two lines, so each line says which document of the course it is.
    twice = [f"VR.1 Verification Requirements Document {x} Verification Requirements" for x in ("Stakeholder", "System")]
    assert rows[("check1", twice[0])] == "Yes, with 2 checks" and rows[("check2", twice[1])] == "Yes, with 2 checks"
    assert rows[("check3", "Subsystem Verification Requirements")].startswith("Not there yet") and any(k == "tests" and name.startswith("TS.2 Validation with Users") for k, name in rows)
