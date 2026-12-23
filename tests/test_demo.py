"""The guided page: form -> plan -> save, with the engine talking to the fake Innoslate."""
from __future__ import annotations

import io
import time

import pytest
from conftest import DirectSession
from starlette.testclient import TestClient

from innoslate_mcp.api import InnoslateAPI
from innoslate_mcp.demo import stakeholder as sr
from innoslate_mcp.demo.app import build_app
from innoslate_mcp.urls import parse_project_url


class Session(DirectSession):
    async def login(self, project, wait_seconds=300):
        DirectSession.login(self)
        return {"logged_in": True, "status": 200, "how": "test"}

    async def close(self):
        pass


GOOD = "The system shall notify the supervisor within 5 seconds of a machine stopping."


@pytest.fixture
def client(fake):
    app = build_app(Session(fake.base))
    with TestClient(app, base_url="http://127.0.0.1:8790") as c:
        c.headers["X-Demo-Token"] = app.state.demo.token
        assert c.post("/api/connect", json={"url": fake.project_url}).status_code == 200
        for _ in range(100):
            if c.get("/api/status").json()["state"] == "ready":
                break
            time.sleep(0.02)
        yield c


def row(need, text=GOOD, **k):
    return {"key": "r1", "text": text, "need": need, "kind": "Functional Requirement", "rationale": "Stops cost money.", **k}


def test_new_documents_new_need(client, fake):
    form = {"needs": [{"key": "n1", "text": "Supervisors need to know when a machine stops."}], "rows": [row("n1")],
            "un_doc": "new", "sr_doc": "new"}
    p = client.post("/api/preview", json=form).json()
    assert [i["number"] for i in p["items"]] == ["UN.2", "UN.2.1", "SR.2", "SR.2.1"]
    assert not fake.store.posts, "a preview must not write"
    s = client.post("/api/save", json={**form, "confirm": p["token"]}).json()
    assert s["ok"], s
    by = {e["number"]: e for e in fake.store.E.values() if e["createdBy"] == "student"}
    trace = {(r["relationId"], r["targetId"]) for r in by["SR.2.1"]["rels"]}
    assert (81, by["UN.2.1"]["id"]) in trace and (78, by["SR.2"]["id"]) in trace
    assert by["UN.2"]["labelIds"] == by["SR.2"]["labelIds"] == [22], "unlabelled documents are missing from the Documents page"
    assert by["SR.2.1"]["labelIds"] == [103] and by["SR.2.1"]["attrs"]["52"] == "Stops cost money."


def test_numbering_continues_in_an_existing_document(client, fake):
    form = {"rows": [row(2101), row("2102", "The system shall list each broken rule with its time.")], "un_doc": 2001, "sr_doc": 1002}
    p = client.post("/api/preview", json=form).json()
    assert [i["number"] for i in p["items"]] == ["SR.1.2", "SR.1.3"]
    before = fake.store.E[1150]["version"]
    assert client.post("/api/save", json={**form, "confirm": p["token"]}).json()["ok"]
    assert fake.store.E[1150]["version"] == before, "existing requirements stay untouched"


def test_user_needs_can_be_saved_alone(client, fake):
    form = {"needs": [{"key": "n1", "text": "Supervisors need to know the time."}], "rows": [], "un_doc": 2001, "sr_doc": "new"}
    p = client.post("/api/preview", json=form).json()
    assert [i["number"] for i in p["items"]] == ["UN.1.4"], "no empty requirements document"
    s = client.post("/api/save", json={**form, "confirm": p["token"]}).json()
    assert s["ok"] and s["open"].endswith("/documents/2001")


def test_save_needs_a_fresh_preview(client, fake):
    form = {"rows": [row(2101)], "un_doc": 2001, "sr_doc": 1002}
    assert client.post("/api/save", json=form).status_code == 409
    p = client.post("/api/preview", json=form).json()
    assert client.post("/api/save", json={**form, "confirm": p["token"]}).status_code == 200
    again = client.post("/api/save", json={**form, "confirm": p["token"]})   # double click, or a teammate added one
    assert again.status_code == 409 and again.json()["stale"]
    assert sum(e["number"] == "SR.1.2" for e in fake.store.E.values()) == 1


@pytest.mark.parametrize("form,msg", [
    ({"rows": []}, "user need or requirement"), ({"rows": [row("")]}, "which user need"),
    ({"rows": [{"rationale": "x", "need": "2101"}]}, "no text"), ({"rows": [row("999999")]}, "no longer exists"),
    ({"rows": [row(2101)], "sr_doc": 424242}, "Reload the project")])
def test_problems_are_explained(client, fake, form, msg):
    r = client.post("/api/preview", json=form)
    assert r.status_code == 400 and msg in r.json()["error"]
    assert not fake.store.posts


def test_checks_line_up_with_rows(client):
    rows = client.post("/api/check", json={"rows": [{"text": ""}, row("2101"), {"text": "It should be fast"}]}).json()["rows"]
    assert rows[0] == [] and not [n for n in rows[1] if n["level"] == "error"]
    assert any("user need" in n["text"] for n in rows[2]) and any("shall" in n["text"] for n in rows[2])


def test_checks_name_the_real_requirement(client):
    rows = client.post("/api/check", json={"rows": [row("2101", number="SR.1.2"), row("2101", number="SR.1.3")]}).json()["rows"]
    assert "duplicate of SR.1.2" in [n["text"] for n in rows[1]]


def test_nothing_is_cut_off(client, fake):
    long = "The system shall store " + "a very long note " * 400
    form = {"rows": [row(2101, f"The system shall log event {i}.") for i in range(130)] + [row(2101, long)], "un_doc": 2001, "sr_doc": 1002}
    p = client.post("/api/preview", json=form).json()
    assert client.post("/api/save", json={**form, "confirm": p["token"]}).json()["ok"]
    saved = {e["number"]: e for e in fake.store.E.values()}
    assert "SR.1.131" in saved and long.strip() in saved["SR.1.132"]["description"]


def test_only_this_page_may_call(client, fake):
    assert client.post("/api/preview", json={}, headers={"X-Demo-Token": "guess"}).status_code == 403
    assert client.get("/", headers={"Host": "evil.example"}).status_code == 400
    assert "__TOKEN__" not in client.get("/").text


def test_logged_out_asks_to_reconnect(client, fake):
    fake.store.sessions.clear()
    r = client.post("/api/project", json={})
    assert r.status_code == 401 and r.json()["reconnect"]


def test_word_file_keeps_every_link(client):
    from docx import Document
    needs = [{"key": k, "number": f"UN.1.{i}", "text": k} for i, k in enumerate("ab", 1)]
    r = client.post("/api/word", json={"needs": needs, "rows": [{"number": "SR.1.1", "text": GOOD, "from": ["a", "b"]}]})
    t = Document(io.BytesIO(r.content)).tables
    assert t[0].rows[1].cells[4].text == "UN.1.1, UN.1.2" and [x.cells[2].text for x in t[1].rows[1:]] == ["SR.1.1"] * 2


def test_word_file_has_the_trace_table(client):
    from docx import Document
    r = client.post("/api/word", json={"project": "P", "needs": [{"key": "a", "number": "UN.1.1", "text": "Need A"}, {"key": "b", "number": "UN.1.2", "text": "Need B"}],
                                       "rows": [{**row("a"), "number": "SR.1.1"}]})
    t = Document(io.BytesIO(r.content)).tables
    assert [c.text for c in t[0].rows[1].cells][0::4] == ["SR.1.1", "UN.1.1"]
    assert [r.cells[2].text for r in t[1].rows][1:] == ["SR.1.1", "None yet"]


@pytest.mark.parametrize("method", ["POST", "GET"])
async def test_id_reservation_on_new_and_old_servers(fake, method):
    fake.store.allocate_method = method
    s = Session(fake.base)
    await s.login(None)
    ids = await InnoslateAPI(s, parse_project_url(fake.project_url)).allocate_ids(3)
    assert len({i["id"] for i in ids}) == 3


def test_short_name():
    assert sr.short_name(GOOD) == "Notify the supervisor within 5 seconds"
    assert sr.short_name("Managers need a weekly summary of the") == "Managers need a weekly summary"
    assert sr.short_name("The system shall list the last 10 trial stops within 1 second.") == "List the last 10 trial stops"
    assert sr.short_name("Store the readings of sensor 12") == "Store the readings of sensor 12"
    assert sr.next_index("SR.1", ["SR.1.2", "SR.1.10", "SR.1.10.1", "SR.11.40"]) == 11
