"""Invented projects for the fake Innoslate: a small one that covers every stage, and a big one."""
from __future__ import annotations


def empty(store) -> dict:
    return {}


def chain(store) -> dict:
    """A machine-alert system. UN.1.1 is complete up to a passed validation, UN.1.2 has a failed test, UN.1.3 stops at its requirement, UN.1.4 has nothing."""
    a, i = store.add, {}
    doc = {"labels": ["Requirements Document"]}
    i["un"], i["sr"] = a("Artifact", "UN.1", "User Needs Document", **doc), a("Artifact", "SR.1", "Stakeholder Requirements Document", **doc)
    i["sys"], i["vr"] = a("Artifact", "SYS.1", "System Requirements Document", **doc), a("Artifact", "VR.1", "Verification Requirements Document", **doc)
    i["suite"], i["users"] = a("Artifact", "TS.1", "Verification Tests", labels=["Test Suite"]), a("Artifact", "TS.2", "Validation with Users", labels=["Test Suite"])
    for k, n, name, text in [("n1", 1, "Know when a machine stops", "Supervisors need to know when a machine stops."), ("n2", 2, "Weekly summary", "Managers need a weekly summary of downtime."),
                             ("n3", 3, "Who confirmed", "Supervisors need to see who confirmed each alert."), ("n4", 4, "Small screens", "Operators need to read alerts on a phone.")]:
        i[k] = a("Statement", f"UN.1.{n}", name, text, links=[("sourced by", i["un"])])
    for k, n, name, text, need, kind in [
            ("r1", 1, "Alert within 5 seconds", "The system shall alert the supervisor within 5 seconds of a machine stopping.", "n1", "Performance"),
            ("r2", 2, "Weekly downtime summary", "The system shall send each manager a downtime summary every Monday.", "n2", "Functional"),
            ("r3", 3, "Record who confirmed", "The system shall record who confirmed each alert.", "n3", "Functional")]:
        i[k] = a("Requirement", f"SR.1.{n}", name, text, [f"{kind} Requirement"], {"Rationale": "Asked for in the interview.", "Status": "Draft"}, [("sourced by", i["sr"]), ("traced from", i[need])])
    for k, n, name, text, req in [("s1", 1, "Detect a stop in 2 seconds", "The system shall detect a machine stop within 2 seconds.", "r1"), ("s2", 2, "Deliver in 3 seconds", "The system shall deliver each alert within 3 seconds of detecting a stop.", "r1"),
                                  ("s3", 3, "Total downtime per machine", "The system shall add up the downtime of each machine for the past seven days.", "r2")]:
        i[k] = a("Requirement", f"SYS.1.{n}", name, text, ["Functional Requirement"], {"Status": "Draft"}, [("sourced by", i["sys"]), ("traced from", i[req])])
    for k, n, name, text, req in [("f1", 1, "Detect a machine stop", "Compare the vibration reading with the limit.", "s1"), ("f2", 2, "Send an alert", "Send the machine name and the time to the supervisor.", "s2"), ("f3", 3, "Build the weekly summary", "Add up the stops and email the total.", "s3")]:
        i[k] = a("Action", f"F.{n}", name, text, ["Function"], links=[("satisfies", i[req])])
    for k, n, name, text, fn in [("p1", 1, "Vibration sensor", "Reads the vibration of one machine.", ["f1"]), ("p2", 2, "Alert server", "Decides when to send an alert and keeps the history.", ["f1", "f2", "f3"])]:
        i[k] = a("Asset", f"C.{n}", name, text, links=[("performs", i[x]) for x in fn])
    i["c1"] = a("Conduit", "CN.1", "Sensor to server", "Readings over Wi-Fi.", ["Wireless"], links=[("connects to", i["p1"]), ("connects to", i["p2"])])
    for k, n, name, text, reqs, how in [("v1", 1, "Time an alert", "Stop one machine and time the alert. Pass if it arrives within 5 seconds in 10 of 10 tries.", ["r1", "s1", "s2"], "Test"),
                                        ("v2", 2, "Compare the summary", "Compare one summary with a stopwatch log. Pass if they differ by less than 1 minute.", ["r2", "s3"], "Analysis")]:
        i[k] = a("Requirement", f"VR.1.{n}", name, text, [how], links=[("sourced by", i["vr"]), *[("verifies", i[r]) for r in reqs]])
    for k, n, name, chk, st, got in [("t1", 1, "Alert time after a stop", "v1", "Passed", "Longest time was 4.1 seconds."), ("t2", 2, "Summary against the log", "v2", "Failed", "The summary was 14 minutes short.")]:
        i[k] = a("Test Case", f"TC.{n}", name, "Follow the check.", attrs={"Set Up": "One machine and a stopwatch.", "Expected Result": "As the check says.", "Actual Result": got, "Status": st}, links=[("references", i["suite"]), ("verifies", i[chk])])
    i["u1"] = a("Test Case", "VAL.1", "One shift with two supervisors", "Two supervisors use it for one shift.", attrs={"Expected Result": "They stop walking the floor to check.", "Actual Result": "Both said the alerts were enough.", "Status": "Passed"}, links=[("references", i["users"]), ("traced from", i["n1"])])
    i["risk"] = a("Risk", "R.1", "Late alerts when Wi-Fi drops", "The Wi-Fi drops on the factory floor, so alerts arrive late.", ["Technical"], {"Probability": 60, "Consequence": 80, "Status": "Open", "Consequence Description": "Supervisors stop trusting the alerts."}, [("caused by", i["p1"])])
    i["m1"] = a("Measure", "M.1", "Alert time", "Time from a machine stop to the alert.", ["TPM"], {"Threshold Value": "5", "Objective Value": "2", "Projected Value": "3.4", "Units": "s"}, [("specifies", i["s1"])])
    i["m2"] = a("Measure", "M.2", "Battery life", "Time a sensor runs on one charge.", attrs={"Threshold Value": "30", "Objective Value": "60", "Projected Value": "21", "Units": "days"})
    i["issue"] = a("Issue", "ISS.1", "Alert history length", "How long are alerts kept?", attrs={"Status": "Open", "Priority": "Moderate"}, links=[("caused by", i["r3"])])
    return i


def big(store) -> dict:
    """200 needs, 1,000 requirements, 400 functions and some very long text."""
    a, i = store.add, chain(store)
    for n in range(5, 201):
        text = "Supervisors need " + "one_very_long_word_without_any_break_" * 9 if n == 5 else f"Operators need to see reading {n} from the line, together with the time it was taken and the name of the machine it came from."
        need = a("Statement", f"UN.1.{n}", f"Reading {n}", text, links=[("sourced by", i["un"])])
        for m in range(5):
            r = a("Requirement", f"SR.1.{(n - 5) * 5 + m + 4}", f"Show reading {n}.{m}", f"The system shall show reading {n}.{m} within {m + 1} seconds of measuring it.", ["Performance Requirement"], links=[("sourced by", i["sr"]), ("traced from", need)])
            if m < 2:
                a("Action", f"F.{(n - 5) * 2 + m + 4}", f"Show reading {n}.{m}", "Draw the value on the screen.", links=[("satisfies", r), ("performed by", i["p2"])])
    return i


def ran(store, test: int, status: str | None, actual: str = "") -> None:
    """Somebody runs a test and saves what happened, in the live plan."""
    of = {p["name"]: str(p["id"]) for p in store.schema["properties"] if p.get("classId") == store.class_id["Test Case"]}
    store.E[test]["attrs"] |= {of["Status"]: status, of["Actual Result"]: actual}


def rounds(store, n: int = 2) -> dict:
    """chain, tested n times: TC.2 fails in the first round and passes after it, TC.3 does the opposite in the third. The live plan is empty, as Innoslate leaves it."""
    i, day = chain(store), 86_400_000
    i["t3"] = store.add("Test Case", "TC.3", "Alert on a second phone", attrs={"Expected Result": "Both phones ring."}, links=[("references", i["suite"]), ("verifies", i["v1"])])
    for k in range(1, n + 1):
        ran(store, i["t1"], "Passed", f"Longest time was {3 + k / 10} seconds.")
        ran(store, i["t2"], "Failed" if k == 1 else "Passed", "The summary was 14 minutes short." if k == 1 else "Differs by 20 seconds.")
        ran(store, i["t3"], [None, "Passed", "Failed"][min(k, 3) - 1], ["", "Both rang.", "The second phone stayed silent."][min(k, 3) - 1])
        store.cycle(f"Round {k}", i["suite"], 1_785_000_000_000 + 7 * k * day)
    return i
