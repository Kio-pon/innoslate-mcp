"""The practice project: the invented factory of the tests, tested twice, with the rest that a guide needs on top. Everything in it is made up."""
from __future__ import annotations

import base64
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "tests"), str(ROOT / "src")]
import samples  # noqa: E402
import samples_standard  # noqa: E402
from fake_innoslate import ORG, PID, USER, Store  # noqa: E402

NOW, DAY = 1_790_000_000_000, 86_400_000   # the stand-in moves every date, so that NOW is the moment somebody opens the demo
SITE = "https://practice.atlassian.net"
INTERVIEW = """Interview on the night shift. Practice text, nobody said this.

Interviewer: How do you find out that a machine has stopped?
Supervisor: I walk the whole floor to find out which machine stopped.
Interviewer: And at the machine itself?
Operator: I cannot hear the alarm with my ear protection on.
"""
STUDY = ("<p>Which sensor notices a stop?</p><p>Weighted scores. Each option is rated from 1 (poor) to 5 (strong) on every criterion.</p><table><thead><tr><th>Criterion</th><th>Weight</th><th>Vibration sensor</th><th>Camera</th></tr></thead><tbody>"
         "<tr><td>Cost</td><td>1</td><td>4</td><td>2</td></tr><tr><td>Works in the dark</td><td>3</td><td>5</td><td>1</td></tr><tr><td>Weighted total</td><td></td><td>4.75</td><td>1.25</td></tr></tbody></table>")


def project() -> dict:
    s = Store(schema="full")
    samples_standard.template(s)
    i = samples.rounds(s, 2)
    a, link = s.add, s.link
    s.E[i["un"]]["name"] = "Supervisor needs"
    samples.ran(s, i["t1"], "Passed", "Longest time was 3.1 seconds.")   # testing has started again since the last round

    # evidence: one interview that nobody has written down yet, one that is, and who the project is for
    s.files = {"practice-interview": {"name": "INT_Night-shift.txt", "mime": "text/plain", "size": len(INTERVIEW), "data": base64.b64encode(INTERVIEW.encode()).decode()}}
    i["interview"] = a("Artifact", "ART.1", "INT_Night-shift", attrs={"File": "practice-interview"})
    i["visit"] = a("Artifact", "ART.2", "INT_Factory-visit")
    i["ex"] = a("Artifact", "EX.1", "Extracts from INT_Factory-visit", labels=["Notes Document"], links=[("sourced by", i["visit"])])
    for n, words, need in [(1, "A machine can stand still for an hour before anybody notices.", "n1"), (2, "On Monday I add up the lost hours by hand.", "n2")]:
        a("Statement", f"EX.1.{n}", " ".join(words.split()[:5]), words, links=[("sourced by", i["ex"]), ("traced to", i[need])])
    i["sd"] = a("Artifact", "SD.1", "List of Stakeholders", labels=["Notes Document"])
    rows = [("Supervisor", "Decides what happens when a machine stops."), ("Operator", "Works at the machine."), ("Manager", "Pays for lost hours.")]
    s.E[i["sd"]]["description"] = "<table><thead><tr><th>Stakeholder</th><th>What they have to do with the project</th></tr></thead><tbody>" + "".join(f"<tr><td>{who}</td><td>{what}</td></tr>" for who, what in rows) + "</tbody></table>"

    # a scenario with two steps, a part inside a part, what they weigh and cost
    i["top"] = a("Action", "ACT.1", "Watch the factory floor")
    i["scene"] = a("Action", "ACT.1.1", "A machine stops at night", "Starts when a machine stops, ends when the supervisor has confirmed the alert.", ["Scenario"], links=[("decomposes", i["top"]), ("satisfies", i["r1"])])
    i["person"] = a("Asset", "EXT.1", "Supervisor", "Confirms the alert.", ["Personnel"])
    for n, name, who, takes in [(1, "Notice the stop", "p1", 2), (2, "Send the alert", "p2", 3), (3, "Confirm the alert", "person", None)]:
        a("Action", f"ACT.1.1.{n}", name, attrs=takes and {"Duration": {"value": takes, "units": "SECONDS"}}, links=[("decomposes", i["scene"]), ("performed by", i[who])])
    named = {x["name"]: x["id"] for x in s.schema["labels"]}
    for k in ("p1", "p2"):   # a chosen part goes in a subsystem
        s.E[i[k]]["labelIds"].append(named["Subsystem"])
    i["cell"] = a("Asset", "C.1.1", "Battery", "Runs the sensor.", links=[("decomposes", i["p1"])])
    a("Characteristic", "", "Weight of Battery", attrs={"Value": "0.4", "Units": "kg"}, links=[("specifies", i["cell"])])
    a("Cost", "", "Cost of Battery", attrs={"Amount": 1200, "Units": "Rs"}, links=[("incurred by", i["cell"])])

    # deciding, and what Jira knows about it. The first line of an item with a ticket is the ticket's address
    i["study"] = a("Artifact", "ART.3", "Vibration sensor or camera", labels=["Trade Study"])
    s.E[i["study"]]["description"] = STUDY
    i["dec"] = a("Decision", "DEC.1", "The vibration sensor", attrs={"Justification": "It works in the dark and costs less."}, links=[("result of", i["study"])])
    for key, n in (("risk", 1), ("issue", 2)):
        s.E[i[key]]["description"] = f"<p>{SITE}/browse/ALERT-{n}</p>" + s.E[i[key]]["description"]
    i["open"] = a("Issue", "ISS.2", "Who gets the alert at night?", "Nobody has said who is on duty.", attrs={"Status": "Open"}, links=[("caused by", i["r1"])])
    tickets = [{"key": "ALERT-1", "owner": "a", "status": "In Progress", "stage": "indeterminate", "due": -2}, {"key": "ALERT-2", "owner": "b", "status": "To Do", "stage": "new", "due": 5}, {"key": "ALERT-3", "owner": "a", "status": "To Do", "stage": "new", "due": 1},
               {"key": "ALERT-4", "owner": "b", "status": "Done", "stage": "done", "due": -1}]
    s.comments = [{"id": 1, "entityId": i["r1"], "projectId": PID, "resolved": False, "createdBy": "coach", "created": NOW - 4 * DAY, "description": f"<p>Say where the 5 seconds come from.</p><p>{SITE}/browse/ALERT-3</p>"},
                  {"id": 2, "entityId": i["n4"], "projectId": PID, "resolved": False, "createdBy": "coach", "created": NOW - DAY, "description": "<p>This one is about operators, not supervisors.</p>"},
                  {"id": 3, "entityId": i["v2"], "projectId": PID, "resolved": False, "createdBy": "coach", "created": NOW - 6 * DAY, "description": f"<p>Say how far the summary may be off.</p><p>{SITE}/browse/ALERT-4</p>"}]   # the team says that it is done

    # what was handed in two weeks ago, and one need that changed since
    s.members[PID] = {USER: 2, "teammate": 2, "coach": 3}
    for e in s.E.values():
        e["created"] = e["modified"] = NOW - 40 * DAY
    for n, b in enumerate(s.baselines):   # the two test rounds
        b["created"] = b["modified"] = NOW - (20 - 7 * n) * DAY
    s.changes = []
    for doc in ("un", "sr"):
        s.baseline("Gate 2", i[doc], NOW - 14 * DAY)
    s.rewrite(i["n2"], NOW - 3 * DAY, description="<p>Managers need a summary of downtime every Monday.</p>")

    # the ids of the links between a thing and its description are random, and a build should come out the same every time
    for e in s.E.values():
        e["globalId"] = f"I_{e['id']:012X}"
    return {"now": NOW, "org": ORG, "pid": PID, "user": USER, "name": "Factory alerts", "schema": s.schema, "items": list(s.E.values()), "changes": s.changes, "comments": s.comments, "baselines": s.baselines,
            "snapshots": s.snapshots, "files": s.files, "roles": [{"id": k, "name": v} for k, v in s.roles.items()], "users": [{"username": u, "roleId": r} for u, r in s.members[PID].items()],
            "next": s.next_id, "jira": {"site": {"id": "practice", "name": "Practice", "url": SITE}, "project": {"key": "ALERT", "name": "Factory alerts"}, "tickets": tickets}}


if __name__ == "__main__":
    p = project()
    print(len(p["items"]), "items", sorted(e["number"] for e in p["items"] if re.match("UN|EX", e["number"])))
