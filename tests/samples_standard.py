"""An invented project that follows the artifacts and relationships standard v1.1 to the letter."""
from __future__ import annotations

TICKET = "https://example.atlassian.net/browse/LD-"


def template(store) -> None:
    """The labels a team's template project carries on top of what Innoslate ships with."""
    c = store.class_id
    store.schema["labels"] += [{"id": 9001, "name": "Scenario", "classIds": [c["Action"]]}, {"id": 9002, "name": "Selected Component", "classIds": [c["Asset"]]}, {"id": 9003, "name": "Notes Document", "classIds": [c["Artifact"]]}]


def empty(store) -> dict:
    template(store)
    return {}


def clean(store) -> dict:
    """A loading bay that notes what crosses its door. Every row of the standard's searches is empty here."""
    template(store)
    a, i = store.add, {}
    doc = lambda key, number, name, label="Requirements Document", **k: i.__setitem__(key, a("Artifact", number, name, labels=[label], **k))  # noqa: E731
    i["src"] = a("Artifact", "ART.1", "INT_Loader_2026-01-14")
    doc("ex", "EX.1", "Extracts from INT_Loader_2026-01-14", "Notes Document", text="Loader and clerk, on a site visit.", links=[("sourced by", i["src"])])
    doc("sd", "SD.1", "List of Stakeholders", "Notes Document")
    for n, words in enumerate(["If I have to stop, the truck waits.", "Nobody writes down what left at night."], 1):
        i[f"x{n}"] = a("Statement", f"EX.1.{n}", " ".join(words.split()[:4]), words, links=[("sourced by", i["ex"])])
    doc("un", "UN.1", "User Needs Document")
    i["n1"] = a("Statement", "UN.1.1", "Loader: load without stopping", "The loader can walk through the door without stopping.", links=[("sourced by", i["un"]), ("traced from", i["x1"])])
    i["n2"] = a("Statement", "UN.1.2", "Clerk: see what left", "The clerk can see what left the building at night.", links=[("sourced by", i["un"]), ("traced from", i["x2"])])

    i["top"] = a("Action", "ACT.1", "Run the loading bay")
    for n, name, kind in [(1, "Load a truck by day", "Nominal, H"), (2, "Load a truck at night", "Abnormal, M")]:
        i[f"sc{n}"] = a("Action", f"ACT.1.{n}", name, f"{kind}. Loader and clerk. Starts when a pallet arrives, ends when the truck leaves.", ["Scenario"], links=[("decomposes", i["top"])])
    i["ast"] = a("Asset", "AST.1", "Crossing log", "Notes what crosses the door.", ["System"])
    i["read"] = a("Asset", "AST.1.1", "Crossing detection", "Notices every item in the opening. Grouped because it all sits at the door.", ["Subsystem"], links=[("decomposes", i["ast"])])
    i["keep"] = a("Asset", "AST.1.2", "Record keeping", "Keeps the list of crossings. Grouped because it all runs on the office computer.", ["Subsystem"], links=[("decomposes", i["ast"])])
    i["part"] = a("Asset", "AST.1.1.1", "Acme RX-9", "Reads tags at 4 m.", ["Selected Component"], links=[("decomposes", i["read"])])
    i["loader"] = a("Asset", "EXT.1", "Loader", "Carries the items.", ["Personnel"])
    i["gate"] = a("Conduit", "", "Loading operation", links=[("connects to", i["ast"]), ("connects to", i["loader"])])
    i["wire"] = a("Conduit", "", "Crossing report", links=[("connects to", i["read"]), ("connects to", i["keep"])])
    i["st1"] = a("Action", "ACT.1.1.1", "Carry an item through the door", links=[("decomposes", i["sc1"]), ("performed by", i["loader"])])
    i["st2"] = a("Action", "ACT.1.1.2", "Note the crossing", links=[("decomposes", i["sc1"]), ("performed by", i["ast"])])
    i["st3"] = a("Action", "ACT.1.2.1", "Show the list of the night", links=[("decomposes", i["sc2"]), ("performed by", i["ast"])])
    i["la1"] = a("Action", "ACT.1.1.2.1", "Detect an item crossing", links=[("decomposes", i["st2"]), ("performed by", i["read"])])
    i["la2"] = a("Action", "ACT.1.1.2.2", "Store the crossing", links=[("decomposes", i["st2"]), ("performed by", i["keep"])])

    i["study"] = a("Artifact", "ART.2", "Choice of system concept", "Beam, camera or tag.", ["Trade Study"])
    i["std"] = a("Artifact", "ART.3", "ISO 18000-63:2021", labels=["Standard"])
    i["report"] = a("Artifact", "ART.4", "Sizing of the reader", labels=["Report"])
    doc("sr", "SR.1", "Stakeholder Requirements Document")
    doc("sys", "SYS.1", "System Requirements Document")
    doc("sub", "SUBSYS.1", "Subsystem Requirements Document")
    doc("plan1", "VR.1", "Stakeholder Verification Requirements")
    doc("plan2", "VR.2", "System Verification Requirements")
    doc("plan3", "VR.3", "Subsystem Verification Requirements")

    def req(key, number, name, text, kind, home, up, *more, why=None):
        i[key] = a("Requirement", number, name, text, [f"{kind} Requirement"], links=[("sourced by", i[home]), ("traced from", i[up]), *more], attrs={"Rationale": why} if why else None)
    req("r1", "SR.1.1", "Hands-free passage", "The system shall note each item without the loader stopping.", "Functional", "sr", "n1", ("satisfied by", i["sc1"]))
    req("r2", "SR.1.2", "Night list", "The system shall list what left the building at night.", "Functional", "sr", "n2", ("satisfied by", i["sc2"]))
    req("s1", "SYS.1.1", "Detection rate", "The system shall note 99 % of the items that cross the door.", "Performance", "sys", "r1", ("satisfied by", i["read"]), ("sourced by", i["study"]))
    req("s2", "SYS.1.2", "List of crossings", "The system shall show the crossings of the last 24 h.", "Functional", "sys", "r2", ("satisfied by", i["keep"]))
    req("s3", "SYS.1.3", "Door width", "The system shall work across an opening 3 m wide.", "Interface", "sys", "r1", ("satisfied by", i["gate"]), ("satisfied by", i["read"]), ("sourced by", i["std"]))
    req("b1", "SUBSYS.1.1", "Item detection", "The crossing detection shall detect each item that crosses.", "Functional", "sub", "s1", ("satisfied by", i["read"]), ("satisfied by", i["la1"]))
    req("b2", "SUBSYS.1.2", "Read range", "The crossing detection shall read a tag at 4 m.", "Performance", "sub", "b1", ("satisfied by", i["read"]), ("satisfied by", i["part"]), ("sourced by", i["report"]), why="Worst case 3.2 m at the far door post, margin 25 %.")
    req("b3", "SUBSYS.1.3", "Crossing storage", "The record keeping shall store each crossing.", "Functional", "sub", "s2", ("satisfied by", i["keep"]), ("satisfied by", i["la2"]))
    req("b4", "SUBSYS.1.4", "Crossing message", "The crossing detection shall report each crossing within 1 s.", "Interface", "sub", "s3", ("satisfied by", i["read"]), ("satisfied by", i["wire"]), ("sourced by", i["std"]))

    i["plan"] = a("Artifact", "TS.1", "Test Plan", labels=["Test Suite"])
    i["g1"] = a("Test Case", "TS.1.1", "Development, Integration, Verification", links=[("references", i["plan"])])
    i["g2"] = a("Test Case", "TS.1.2", "System Validation", links=[("references", i["plan"])])
    for level, keys in ((1, ("r1", "r2")), (2, ("s1", "s2", "s3")), (3, ("b1", "b2", "b3", "b4"))):
        for n, key in enumerate(keys, 1):
            name = store.E[i[key]]["name"]
            i["v" + key] = a("Requirement", f"VR.{level}.{n}", name, f"Log of ten crossings. Run the crossing and compare. Pass if all ten are right{', judged by the loader at the door' if level == 1 else ''}.",
                             ["Verification Requirement", "Test"], links=[("sourced by", i[f"plan{level}"]), ("verifies", i[key])])
    run = {"Set Up": "Ten tagged items at the door.", "Expected Result": "Ten lines in the log."}
    i["t1"] = a("Test Case", "TS.1.1.1", "Carry ten items through", attrs=run, links=[("decomposes", i["g1"]), *[("verifies", i["v" + k]) for k in ("s1", "s2", "s3", "b1", "b2", "b3", "b4")]])
    i["t2"] = a("Test Case", "TS.1.2.1", "One night with the clerk", attrs=run, links=[("decomposes", i["g2"]), ("verifies", i["vr1"]), ("verifies", i["vr2"])])

    i["dec1"] = a("Decision", "DEC.1", "Beam and tag chosen as the concept", attrs={"Justification": "The only pair that sees untagged items.", "Assumptions": "Every pallet has a tag."}, links=[("result of", i["study"])])
    i["risk"] = a("Risk", "RSK.1", "Tag masked by metal", f"{TICKET}1", attrs={"Probability": 40, "Consequence": 60, "Consequence Description": "Items leave unseen."}, links=[("caused by", i["part"]), ("mitigated by", i["b2"])])
    i["issue"] = a("Issue", "ISS.1", "How wide is the door?", f"{TICKET}2", links=[("caused by", i["s3"])])
    return i


def faulty(store) -> dict:
    """The clean project with one fault for each row of the searches. Every item below is linked to everything but the one thing its row looks for."""
    i, a = clean(store), store.add
    L = lambda **k: [(rel.replace("_", " "), i[t]) for rel, ts in k.items() for t in ([ts] if isinstance(ts, str) else ts)]  # noqa: E731
    sr = dict(sourced_by="sr", traced_from="n1", verified_by="vr1", traced_to="s1")
    sys = dict(sourced_by="sys", traced_from="r1", verified_by="vs1", satisfied_by="read", traced_to="b1")
    sub = dict(sourced_by="sub", traced_from="s1", verified_by="vb1", satisfied_by="read")
    but = lambda d, *less, **more: L(**{k: v for k, v in d.items() if k not in less}, **more)  # noqa: E731
    req = lambda number, name, links, text="", *labels: a("Requirement", number, name, text or f"The system shall {name.lower()}.", labels, links=links)  # noqa: E731
    f = {}
    f["A1"] = req("SR.1.11", "Come from nowhere", but(sr, "traced_from"))
    f["A2"] = req("VR.1.12", "Check nothing", L(sourced_by="plan1", verified_by="t2"), "Look at it. Pass if it is there.")
    f["A3"] = a("Test Case", "TS.1.1.13", "Prove nothing", links=L(decomposes="g1"))
    f["A4"] = a("Statement", "UN.1.14", "Guard: rest", "The guard can sit down.", links=L(sourced_by="un", traced_to="r1"))
    f["A5"] = req("SUBSYS.1.15", "Belong to nobody", but(sub, "satisfied_by"))
    f["A6"] = a("Risk", "RSK.16", "Something breaks", f"{TICKET}16")
    f["A7"] = a("Issue", "ISS.17", "Which colour?", f"{TICKET}17")
    f["A8"] = a("Decision", "DEC.18", "Go left")
    f["A9"] = req("SYS.1.19", "Keep the list", L(**sys), "The system shall keep the list for TBD days.")
    f["A10"] = a("Asset", "AST.1.1.20", "Acme bracket", labels=["Selected Component"], links=L(decomposes="read"))
    f["A13"] = a("Artifact", "ART.21", "VID_Yard_2026-01-15")
    f["A14"] = a("Asset", "AST.22", "Acme cable", labels=["Selected Component"], links=L(satisfies="b2"))
    store.E[f["A14"]]["number"] = ""   # a part with no place has no number either
    f["A15"] = req("SR.1.23", "Never be called on", L(**sr), "", "Functional Requirement")
    f["A16"] = req("REQ-24", "Be numbered another way", L(**sys))
    f["A17"] = a("Issue", "ISS.25", "Who finds out?", links=L(caused_by="s1"))
    f["A18"] = a("Risk", "RSK.26", "Nobody looks after it", links=L(caused_by="s1"))
    f["B1"] = a("Statement", "UN.1.27", "Driver: see the gate", "The driver can see the gate.", links=L(sourced_by="un", traced_from="x1"))
    f["B3"] = a("Action", "ACT.1.28", "Close for a storm", labels=["Scenario"], links=L(decomposes="top"))
    f["B4"] = req("SR.1.29", "Never be checked", but(sr, "verified_by"))
    f["B5"] = req("SR.1.30", "Be left behind", but(sr, "traced_to"))
    f["B6"] = a("Conduit", "", "Power line", links=L(connects_to=["read", "keep"]))
    f["B7"] = a("Artifact", "ART.31", "Choice of battery", labels=["Trade Study"], links=L(source_of="b2"))
    f["B8"] = req("SYS.1.32", "Have no carrier", but(sys, "satisfied_by"))
    f["B9"] = req("SYS.1.33", "Go no further down", but(sys, "traced_to"))
    f["B10"] = req("SYS.1.34", "Weigh little", L(**sys), "The system shall weigh less than 4 kg.", "Performance Requirement")
    f["B11"] = req("VR.1.35", "Never run", L(sourced_by="plan1", verifies="r1"), "Look at it. Pass if it is there.")
    f["B12"] = req("SYS.1.36", "Work in the cold", L(**sys), "The system shall work at TBD degrees.")
    a("Issue", "ISS.36", "How cold?", f"{TICKET}36", links=[("caused by", f["B12"])])
    f["C9"] = a("Action", "ACT.1.1.37", "Wait for somebody", links=L(decomposes="sc1"))
    f["M15"] = a("Action", "ACT.1.1.2.38", "Blink a lamp", links=L(decomposes="st2", performed_by="read"))
    f["M7"] = a("Asset", "AST.1.39", "Decoration", labels=["Subsystem"], links=L(decomposes="ast", satisfies="b1"))
    f["M9"] = a("Asset", "AST.1.40", "Mounting", labels=["Subsystem"], links=L(decomposes="ast", satisfies="s1"))
    f["M12"] = req("SUBSYS.1.41", "Draw little power", [*L(**sub), ("sourced by", i["report"])], "The crossing detection shall draw under 2 W.", "Performance Requirement")
    return {**i, "faults": f}
