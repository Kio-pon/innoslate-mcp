"""The verbs, the numbers and the reasons the standard asks for, on a form while it is written and on Check the project."""
from __future__ import annotations

import samples_standard as standard
from playwright.async_api import expect
from project_pages import pages  # noqa: F401
from test_gaps import APP


def spoken(store) -> dict:
    i, a = standard.clean(store), store.add
    a("Statement", "UN.1.3", "Loader: carry ten pallets", "The loader can move 10 pallets in one go.", links=[("sourced by", i["un"]), ("traced from", i["x1"])])
    a("Requirement", "SR.1.3", "Quick log", "The system must list the last 20 crossings.", ["Functional Requirement"], links=[("sourced by", i["sr"]), ("traced from", i["n1"]), ("satisfied by", i["sc1"])])
    a("Requirement", "SR.1.4", "Old log", "The system must list the last 30 crossings.", ["Functional Requirement"], {"Rationale": "The clerk keeps 30 lines on paper."}, links=[("sourced by", i["sr"]), ("traced from", i["n1"]), ("satisfied by", i["sc1"])])
    a("Requirement", "SUBSYS.1.5", "Read speed", "The crossing detection shall read a tag in time.", ["Performance Requirement"], links=[("sourced by", i["sub"]), ("traced from", i["b1"]), ("satisfied by", i["read"])])
    a("Requirement", "SUBSYS.1.6", "Read angle", "The crossing detection shall read a tag at TBD degrees.", ["Performance Requirement"], links=[("sourced by", i["sub"]), ("traced from", i["b1"]), ("satisfied by", i["read"])])
    return i


async def test_the_project_is_checked_for_numbers_as_the_standard_asks(pages):  # noqa: F811
    _, f, js = await pages(spoken, "check")
    await expect(f.locator("#ck-binds")).to_contain_text('Says "10"')
    await expect(f.locator("#ck-amount")).to_contain_text("1 technical requirement has no number")
    await expect(f.locator("#ck-amount")).to_contain_text("SUBSYS.1.5")
    await expect(f.locator("#ck-whence")).to_contain_text("1 number has no reason beside it")
    await expect(f.locator("#ck-whence")).to_contain_text("SR.1.3")
    await expect(f.locator("#ck-wording")).to_have_count(0)


async def test_a_requirement_form_knows_the_verbs(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "guide")
    await js.evaluate(APP)
    await js.evaluate("() => void app.create('system', [])")
    sheet = f.locator("dialog.sheet[open]")
    text, notes = sheet.locator(".main-text"), sheet.locator(".issues li")
    for words, says in [("The system must list each crossing.", None), ("The system should list each crossing.", "Check: 'should': states a goal"), ("The system will list each crossing.", "Fix: 'will': states a fact"),
                        ("The system may list each crossing.", "Fix: 'may'"), ("The system shall list each crossing and must store it.", 'says "shall" and "must"')]:
        await text.fill(words)
        await (expect(notes).to_have_count(0) if says is None else expect(notes.filter(has_text=says)).to_have_count(1))
    # the label decides whether a number is owed
    await text.fill("The system shall list each crossing.")
    await expect(notes).to_have_count(0)
    await sheet.get_by_label("Type", exact=True).select_option(label="Performance Requirement")
    await expect(notes).to_have_text(["Check: a technical requirement has a number with its unit, or TBD"])
    await text.fill("The system shall list TBD crossings.")
    await expect(notes.filter(has_text="technical requirement")).to_have_count(0)


def early(store) -> dict:
    """Week three: a need nobody answered yet and a requirement without a check. Both are work left for the gate. A part, a risk and a step without a number are not."""
    i, a = standard.clean(store), store.add
    a("Statement", "UN.1.3", "Driver: see the gate", "The driver can see the gate.", links=[("sourced by", i["un"]), ("traced from", i["x1"])])
    a("Requirement", "SR.1.3", "Gate light", "The system shall light the gate.", ["Functional Requirement"], links=[("sourced by", i["sr"]), ("traced from", i["n1"]), ("satisfied by", i["sc1"])])
    a("Asset", "", "Acme lamp", "Lights the gate.", ["Selected Component"], links=[("decomposes", i["read"])])
    a("Risk", "", "The lamp breaks", "https://example.atlassian.net/browse/LD-8", links=[("caused by", i["part"])])
    a("Action", "", "Switch on the lamp", links=[("decomposes", i["st2"]), ("performed by", i["read"])])
    a("Action", "", "Bring the pallet", links=[("performed by", i["loader"])])
    return i


async def test_coverage_waits_for_its_gate_and_missing_numbers_do_not(pages):  # noqa: F811
    _, f, js = await pages(early, "check")
    numbers = f.locator("#ck-number")
    await expect(numbers).to_contain_text("3 items have no number")
    for name in ("Acme lamp", "The lamp breaks", "Switch on the lamp"):
        await expect(numbers).to_contain_text(name)
    await expect(numbers).not_to_contain_text("Bring the pallet")   # on a context diagram only
    for one in ("need", "target", "check"):
        await expect(f.locator(f"#ck-{one}")).to_have_count(0)
    await f.get_by_role("button", name="Open Missing links").click()
    await expect(f.get_by_role("button", name="By gate 2 (")).to_be_visible()
