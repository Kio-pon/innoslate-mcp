"""Rows the second reading of the standard found wrong: blocks are known by what they are, and numbers by the table of the standard."""
from __future__ import annotations

import pytest
import samples
import samples_standard as standard
from page_list import go
from test_standard import APP, pages  # noqa: F401

GAPS = "() => { const m = {}; for (const x of Gaps.find(app)) (m[x.e.name] ??= []).push(x.rule.id); return m; }"
NUMBERS = "() => { const m = {}; for (const f of Naming.study(app.ctx.g).findings) if (['missing', 'odd', 'parent', 'taken'].includes(f.code)) m[f.item.name] = [f.code, f.fix?.number ?? null]; return m; }"


def blocks(store):
    i, a = standard.clean(store), store.add
    for n, (name, kind) in enumerate([("Repeat for every pallet", "LOOP"), ("Wait for both", "SYNC"), ("Truck or van", "OR"), ("Push the cart", "SERIAL")], 50):
        store.E[a("Action", f"ACT.1.1.{n}", name, links=[("decomposes", i["sc1"])])]["controlType"] = kind
    a("Action", "ACT.1.1.60", "Weigh the cart", links=[("decomposes", i["sc1"]), ("related to", i["ast"])])
    return i


async def test_a_block_is_known_by_what_it_is(pages):  # noqa: F811
    _, f, js = await pages(blocks, "guide")
    await js.evaluate(APP)
    found = await js.evaluate(GAPS)
    assert sorted(n for n, rules in found.items() if "C9" in rules) == ["Push the cart", "Weigh the cart"], found


def numbers(store):
    i, a = standard.clean(store), store.add

    def req(number, name, home="sr"):
        a("Requirement", number, name, "The system shall work.", links=[("sourced by", i[home]), ("traced from", i["n1"])])
    req("SR.2.1", "Second document")
    req("SYS.3.1", "Third document", "sys")
    req("SUBSYS.2.1", "Other document", "sub")
    req("sr.1.9", "Small letters")
    req("SR.1.8", "Good one")
    i["h"] = a("Statement", "SR.1.5", "Night rules", links=[("sourced by", i["sr"])])
    a("Requirement", "", "Under a heading", "The system shall work in the dark.", links=[("decomposes", i["h"]), ("traced from", i["n1"])])
    a("Asset", "", "Driver", labels=["Personnel"])
    a("Asset", "", "Yard office", links=[("decomposes", i["today"])])
    a("Asset", "", "Somewhere")
    a("Asset", "", "Acme lamp", labels=["Selected Component"])
    a("Asset", "", "Acme lens", labels=["Selected Component"], links=[("decomposes", i["read"])])
    a("Asset", "", "Power", labels=["Subsystem"], links=[("decomposes", i["ast"])])
    return i


async def test_numbers_follow_the_table(pages):  # noqa: F811
    _, f, js = await pages(numbers, "guide")
    await js.evaluate(APP)
    got = await js.evaluate(NUMBERS)
    assert sorted([got.pop("Driver")[1], got.pop("Yard office")[1]]) == ["EXT.2", "EXT.3"]
    assert got == {"Second document": ["odd", "SR.1.10"], "Third document": ["odd", "SYS.1.4"], "Other document": ["odd", "SUBSYS.1.5"], "Small letters": ["odd", "SR.1.9"],
                   "Under a heading": ["missing", "SR.1.5.1"], "Somewhere": ["missing", None], "Acme lamp": ["missing", None], "Acme lens": ["missing", "AST.1.1.2"], "Power": ["missing", "AST.1.3"]}
    found = await js.evaluate(GAPS)
    assert sorted(n for n, rules in found.items() if "A16" in rules) == ["Other document", "Second document", "Small letters", "Third document", "Under a heading"]


async def test_help_warns_before_auto_number(pages):  # noqa: F811
    _, f, js = await pages(standard.clean, "guide")
    await go(f, "screens")
    assert "Do not do this in an approved document." in await f.locator("#view").inner_text()
