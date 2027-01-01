"""In-memory stand-in for Atlassian OAuth 2.0 (3LO), the token server, and Jira Cloud REST API v3.

Derived from the ``plain`` board concept and edit/error semantics of the project's
``FakeJira`` helper (no private board setup, epics, or components). Wraps it in a local
``ThreadingHTTPServer`` so the built browser extension can talk to it directly.
"""
from __future__ import annotations

import json
import re
import secrets
import socket
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlparse

TZ = timezone(timedelta(hours=5))

PLAIN = {
    "statuses": ["To Do", "In Progress", "Done"],
    "start": "To Do",
    "done": {"Done"},
    "doing": {"In Progress"},
    "flows": {
        "To Do": ["In Progress", "Done"],
        "In Progress": ["To Do", "Done"],
        "Done": ["To Do", "In Progress"],
    },
    "priorities": ["Highest", "High", "Medium", "Low"],
    "default_priority": "Medium",
    "unsettable": set(),
}

DEFAULT_TYPES = [
    {"id": "10001", "name": "Task", "subtask": False},
    {"id": "10002", "name": "Bug", "subtask": False},
    {"id": "10003", "name": "Sub-task", "subtask": True},
]

DEFAULT_FIELDS = [
    {"fieldId": "project", "key": "project", "name": "Project", "required": True, "hasDefaultValue": False},
    {"fieldId": "issuetype", "key": "issuetype", "name": "Issue Type", "required": True, "hasDefaultValue": False},
    {"fieldId": "summary", "key": "summary", "name": "Summary", "required": True, "hasDefaultValue": False},
    {"fieldId": "description", "key": "description", "name": "Description", "required": False, "hasDefaultValue": False},
    {"fieldId": "assignee", "key": "assignee", "name": "Assignee", "required": False, "hasDefaultValue": False},
    {"fieldId": "duedate", "key": "duedate", "name": "Due date", "required": False, "hasDefaultValue": False},
]

def required(name: str, field_id: str, *, default: bool = False) -> dict:
    return {"fieldId": field_id, "key": field_id, "name": name, "required": True, "hasDefaultValue": default}


SPRINT_FIELD = {"id": "customfield_10733", "name": "Sprint", "custom": True, "schema": {"type": "array", "items": "json", "custom": "com.pyxis.greenhopper.jira:gh-sprint", "customId": 10733}}

DEFAULT_PEOPLE = [
    {"accountId": "acc-1", "displayName": "Test Student", "active": True, "accountType": "atlassian"},
    {"accountId": "acc-2", "displayName": "Second Member", "active": True, "accountType": "atlassian"},
    {"accountId": "acc-inactive", "displayName": "Left Team", "active": False, "accountType": "atlassian"},
    {"accountId": "acc-app", "displayName": "Automation Bot", "active": True, "accountType": "app"},
]

DEFAULT_SCOPES = ["read:jira-work", "write:jira-work", "read:jira-user"]


def jira_time(dt: datetime) -> str:
    return dt.astimezone(TZ).strftime("%Y-%m-%dT%H:%M:%S.000%z")


class JiraStore:
    """In-memory Jira state: projects, issues, remote links, change log, and error queue."""

    def __init__(self):
        self.email = "ab12345@st.habib.edu.pk"   # of whoever signs in. None: the account does not show it
        self.me = "acc-1"                        # and their account
        self.lock = threading.Lock()
        self.p = PLAIN
        self.cloud_id = "cloud-1"
        self.site_url = "https://fake.atlassian.net"
        self.sites = [
            {
                "id": self.cloud_id,
                "name": "Fake Jira",
                "url": self.site_url,
                "scopes": list(DEFAULT_SCOPES),
            }
        ]
        self.projects = [
            {"key": "CAP", "name": "Capstone Project", "types": [dict(t) for t in DEFAULT_TYPES]},
            {"key": "ALT", "name": "Backup Project", "types": [dict(t) for t in DEFAULT_TYPES]},
        ]
        self.components: dict[str, list[dict]] = {}   # project key -> [{"name", "lead": an account id or None}]
        self.people = [dict(p) for p in DEFAULT_PEOPLE]
        self.type_fields: dict[tuple[str, str], list[dict]] = {}
        self.site_fields = [{"id": "summary", "name": "Summary", "custom": False, "schema": {"type": "string", "system": "summary"}}, {"id": "customfield_10020", "name": "Sprint", "custom": True, "schema": {"type": "string", "custom": "com.atlassian.jira.plugin.system.customfieldtypes:textfield"}}]
        self.issues: dict[str, dict] = {}
        self.counters: dict[str, int] = {}
        self.remotelinks: dict[str, dict[str, dict]] = {}  # key -> {globalId: obj}
        self.writes: list[tuple[str, str, str, str]] = []
        self.requests: list[dict] = []

        # OAuth state (made-up tokens only)
        self.auth_codes: dict[str, dict] = {}
        self.access_tokens: set[str] = set()
        self.refresh_tokens: set[str] = set()
        self.used_refresh_tokens: dict[str, float] = {}   # and when it was used
        self.leeway = 600.0                      # seconds in which a used refresh token still works, as Atlassian's documentation says. Later it ends every token
        self.refresh_calls = 0
        self.token_expires_in = 3600

        # What the real one does and a simple stand-in forgets
        self.index_lag = 5.0                     # seconds until a new ticket turns up in a search. Reading it by its key works at once
        self.moved: dict[str, str] = {}          # old key -> new key of a ticket that moved to another project
        self.strangers = 0                       # people of the site who come before the team and cannot own its tickets
        self.can_assign = True
        self.others: dict[str, "JiraStore"] = {}  # more sites of the same account, by their cloud id
        self.slow: list[tuple[re.Pattern, float]] = []   # a request whose path matches waits this long, then is handled as usual
        self.down: re.Pattern | None = None      # every request whose path matches gets a 503, until this is taken away
        self.rest_until = 0.0                    # until then every request to a site gets a 429 with the seconds that are left, as Atlassian's page on rate limiting says

        # Configurable behaviors
        self.auth_behavior: dict | None = None   # e.g. {"error": "access_denied"} or {"bad_state": True}
        self.token_behavior: dict | None = None  # e.g. {"status": 500} or {"no_refresh": True}
        self.queue: list[dict] = []              # ordered one-shot faults: {match, status, body, headers, drop, delay}

    def cat(self, status: str) -> tuple[str, str]:
        if status in self.p["done"]:
            return "done", "Done"
        if status in self.p["doing"]:
            return "indeterminate", "In Progress"
        return "new", "To Do"

    def issue_types_for(self, project_key: str) -> list[dict]:
        for proj in self.projects:
            if proj["key"] == project_key:
                return proj["types"]
        return []

    def type_name_by_id(self, project_key: str, type_id: str) -> str | None:
        for t in self.issue_types_for(project_key):
            if str(t["id"]) == str(type_id):
                return t["name"]
        return None

    def fields_for(self, project_key: str, type_id: str) -> list[dict]:
        return self.type_fields.get((project_key, str(type_id)), DEFAULT_FIELDS)

    def seed_issue(
        self,
        project_key: str,
        summary: str,
        *,
        itype: str = "Task",
        status: str | None = None,
        assignee_id: str | None = None,
        duedate: str | None = None,
        description: dict | None = None,
    ) -> str:
        with self.lock:
            return self._new(
                project_key,
                itype,
                summary,
                status=status,
                assignee_id=assignee_id,
                duedate=duedate,
                description=description,
            )

    def _new(
        self,
        project_key: str,
        itype: str,
        summary: str,
        *,
        status: str | None = None,
        assignee_id: str | None = None,
        duedate: str | None = None,
        description: dict | None = None,
    ) -> str:
        n = self.counters.get(project_key, 0) + 1
        self.counters[project_key] = n
        key = f"{project_key}-{n}"
        now = datetime.now(TZ)
        self.issues[key] = {
            "id": str(10000 + sum(self.counters.values())),
            "key": key,
            "project": project_key,
            "type": itype,
            "summary": summary,
            "status": status or self.p["start"],
            "priority": self.p["default_priority"],
            "duedate": duedate,
            "description": description,
            "assignee": assignee_id,
            "created": now,
            "updated": now,
            "history": [],
        }
        self.writes.append((jira_time(now), "api", key, "create"))
        return key

    def _person_obj(self, account_id: str | None) -> dict | None:
        if not account_id:
            return None
        for p in self.people:
            if p["accountId"] == account_id:
                return {"accountId": p["accountId"], "displayName": p["displayName"], "active": p["active"]}
        return {"accountId": account_id, "displayName": account_id, "active": True}

    def view(self, i: dict, fields: list[str] | None = None) -> dict:
        wanted = fields or ["summary", "status", "assignee", "duedate", "description", "issuetype", "project"]
        out: dict = {}
        for f in wanted:
            if f == "summary":
                out[f] = i["summary"]
            elif f == "status":
                ck, cn = self.cat(i["status"])
                out[f] = {"name": i["status"], "statusCategory": {"key": ck, "name": cn}}
            elif f == "duedate":
                out[f] = i["duedate"]
            elif f == "description":
                out[f] = i["description"]
            elif f == "assignee":
                out[f] = self._person_obj(i["assignee"])
            elif f == "priority":
                out[f] = {"name": i["priority"], "id": str(self.p["priorities"].index(i["priority"]) + 1)}
            elif f == "issuetype":
                out[f] = {"name": i["type"]}
            elif f == "project":
                out[f] = {"key": i["project"]}
            elif f in ("created", "updated"):
                out[f] = jira_time(i[f])
            elif f == "statuscategorychangedate":
                out[f] = jira_time(i.get("status_at", i["created"]))
            elif f in i.get("custom", {}):
                out[f] = i["custom"][f]
        return {"id": i["id"], "key": i["key"], "fields": out}

    def find(self, key: str) -> dict | None:
        """By its key, in any case, or by the key it had before it moved."""
        key = str(key).upper()
        return self.issues.get(self.moved.get(key, key))

    def move(self, key: str, to: str) -> str:
        with self.lock:
            item = self.issues.pop(key)
            n = self.counters[to] = self.counters.get(to, 0) + 1
            item.update(key=f"{to}-{n}", project=to)
            self.issues[item["key"]] = item
            self.moved[key] = item["key"]
            return item["key"]

    def delete(self, key: str):
        with self.lock:
            del self.issues[key]

    def search(self, jql: str) -> list[dict] | None:
        """The few kinds of JQL the extension uses. None for anything else, which the real one would refuse or read differently."""
        m = re.fullmatch(r'project = "([\w-]+)"(?: AND \((.+)\))? ORDER BY (created|key) DESC', jql)
        if not m or not any(p["key"] == m[1] for p in self.projects):
            return None
        now, words = datetime.now(TZ), lambda t: re.findall(r"[a-z0-9]+", t.lower())
        hits = [i for i in self.issues.values() if i["project"] == m[1] and (now - i["created"]).total_seconds() >= self.index_lag]
        if m[2]:
            tests = []
            for part in m[2].split(" OR "):
                if t := re.fullmatch(r'summary ~ "\\"(.*)\\""', part):
                    want = words(t[1])
                    tests.append(lambda i, want=want: any(words(i["summary"])[n : n + len(want)] == want for n in range(len(words(i["summary"])))))
                elif t := re.fullmatch(r'created >= "-(\d+)m"', part):
                    tests.append(lambda i, m=int(t[1]): (now - i["created"]).total_seconds() <= m * 60)
                else:
                    return None
            hits = [i for i in hits if any(t(i) for t in tests)]
        return sorted(hits, key=lambda i: i["created"] if m[3] == "created" else int(i["key"].rsplit("-", 1)[1]), reverse=True)

    def edit(self, i: dict, fields: dict) -> tuple[int, dict]:
        known = {"summary", "description", "duedate", "assignee", "priority", "labels"}
        for f in fields:
            if f in self.p["unsettable"]:
                return 400, {"errors": {f: f"Field '{f}' cannot be set. It is not on the appropriate screen, or unknown."}}
            if f not in known:
                return 400, {"errors": {f: "unknown field"}}
        now = datetime.now(TZ)
        for f, v in fields.items():
            if f == "summary":
                if not isinstance(v, str) or len(v) > 255:
                    return 400, {"errors": {"summary": "Summary must be a string up to 255 characters."}}
                if i["summary"] != v:
                    i["history"].append((jira_time(now), "api", "summary", i["summary"], v))
                    self.writes.append((jira_time(now), "api", i["key"], "summary"))
                    i["summary"] = v
            elif f == "duedate":
                i["duedate"] = v
                self.writes.append((jira_time(now), "api", i["key"], "duedate"))
            elif f == "description":
                i["description"] = v
                self.writes.append((jira_time(now), "api", i["key"], "description"))
            elif f == "assignee":
                i["assignee"] = v.get("id") if isinstance(v, dict) else v
                self.writes.append((jira_time(now), "api", i["key"], "assignee"))
            elif f == "priority":
                if isinstance(v, dict) and v.get("id"):
                    i["priority"] = self.p["priorities"][int(v["id"]) - 1]
                self.writes.append((jira_time(now), "api", i["key"], "priority"))
        i["updated"] = now
        return 204, {}

    def inject(
        self,
        match: str,
        status: int = 500,
        body: dict | None = None,
        *,
        headers: dict | None = None,
        drop: bool = False,
        delay: float = 0.0,
        method: str | None = None,
        after_handle: bool = False,
    ):
        """Queue a one-shot fault for the next request whose path matches regex ``match``."""
        with self.lock:
            self.queue.append(
                {
                    "match": re.compile(match),
                    "method": method,
                    "status": status,
                    "body": body if body is not None else {"errorMessages": [f"Injected {status}"]},
                    "headers": headers or {},
                    "drop": drop,
                    "delay": delay,
                    "after_handle": after_handle,
                }
            )

    def _pop_fault(self, method: str, path: str, after_handle: bool = False) -> dict | None:
        with self.lock:
            for idx, item in enumerate(self.queue):
                if item["after_handle"] == after_handle and item["match"].search(path):
                    if item["method"] and item["method"] != method:
                        continue
                    return self.queue.pop(idx)
        return None

    def expire_access_tokens(self):
        with self.lock:
            self.access_tokens.clear()

    def revoke_refresh_tokens(self):
        with self.lock:
            self.refresh_tokens.clear()

    def seed_tokens(self, access: str = "fake-access-seed", refresh: str = "fake-refresh-seed"):
        with self.lock:
            self.access_tokens.add(access)
            self.refresh_tokens.add(refresh)
        return access, refresh

    def clear_log(self):
        with self.lock:
            self.requests.clear()

    def log_request(self, method: str, path: str, query: str, body, status: int, headers: dict):
        # Never record bearer tokens or raw secrets in the log
        safe_headers = {
            k: ("<redacted>" if k.lower() in ("authorization", "cookie") else v)
            for k, v in headers.items()
        }
        with self.lock:
            self.requests.append(
                {
                    "t": time.time(),
                    "method": method,
                    "path": path,
                    "query": query,
                    "body": body,
                    "status": status,
                    "headers": safe_headers,
                }
            )


class FakeJira:
    """Local HTTP server playing Atlassian OAuth 2.0 (3LO), token server, and Jira REST API v3."""

    def __init__(self, port: int = 0):
        self.store = JiraStore()
        self.port = port
        self._server: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self.base = ""

    def __enter__(self) -> "FakeJira":
        store = self.store

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, format, *args):
                pass

            def _send_json(self, status: int, payload, extra_headers: dict | None = None):
                raw = b"" if status == 204 else json.dumps(payload).encode("utf-8")
                self.send_response(status)
                if status != 204:
                    self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Connection", "close")
                for k, v in (extra_headers or {}).items():
                    self.send_header(k, str(v))
                self.end_headers()
                if raw:
                    self.wfile.write(raw)

            def _send_redirect(self, location: str):
                self.send_response(302)
                self.send_header("Location", location)
                self.send_header("Content-Length", "0")
                self.send_header("Connection", "close")
                self.end_headers()

            def _read_body(self):
                length = int(self.headers.get("Content-Length") or 0)
                if not length:
                    return None
                raw = self.rfile.read(length)
                try:
                    return json.loads(raw.decode("utf-8"))
                except Exception:
                    return raw.decode("utf-8", errors="replace")

            def _check_auth(self) -> bool:
                auth = self.headers.get("Authorization") or ""
                if not auth.startswith("Bearer "):
                    return False
                tok = auth[7:].strip()
                with store.lock:
                    return tok in store.access_tokens

            def _handle(self, method: str):
                parsed = urlparse(self.path)
                path = parsed.path
                query = parse_qs(parsed.query)
                body = self._read_body() if method in ("POST", "PUT", "PATCH") else None
                hdrs = dict(self.headers.items())
                for match, seconds in store.slow:
                    if match.search(path):
                        time.sleep(seconds)

                if store.down and store.down.search(path):
                    store.log_request(method, path, parsed.query, body, 503, hdrs)
                    return self._send_json(503, {})

                fault = store._pop_fault(method, path, after_handle=False)
                if fault:
                    if fault["delay"]:
                        time.sleep(fault["delay"])
                    if fault["drop"]:
                        store.log_request(method, path, parsed.query, body, 0, hdrs)
                        try:
                            self.connection.shutdown(socket.SHUT_RDWR)
                        except OSError:
                            pass
                        self.connection.close()
                        return
                    store.log_request(method, path, parsed.query, body, fault["status"], hdrs)
                    self._send_json(fault["status"], fault["body"], fault["headers"])
                    return

                # 1. OAuth authorize endpoint
                if method == "GET" and path == "/authorize":
                    redirect_uri = query.get("redirect_uri", [""])[0]
                    state = query.get("state", [""])[0]
                    beh = store.auth_behavior
                    store.auth_behavior = None
                    if beh and beh.get("error"):
                        loc = f"{redirect_uri}?{urlencode({'error': beh['error'], 'state': state})}"
                        store.log_request(method, path, parsed.query, None, 302, hdrs)
                        return self._send_redirect(loc)
                    if beh and beh.get("bad_state"):
                        state = "wrong-state-" + secrets.token_hex(4)
                    if beh and beh.get("no_code"):
                        loc = f"{redirect_uri}?{urlencode({'state': state})}"
                        store.log_request(method, path, parsed.query, None, 302, hdrs)
                        return self._send_redirect(loc)
                    if beh and beh.get("page"):   # Atlassian's own page, waiting for the student to press Accept
                        store.log_request(method, path, parsed.query, None, 200, hdrs)
                        raw = b"<!doctype html><title>Accept access</title><h1>Allow Innoslate to use Jira?</h1>"
                        self.send_response(200)
                        self.send_header("Content-Type", "text/html")
                        self.send_header("Content-Length", str(len(raw)))
                        self.end_headers()
                        self.wfile.write(raw)
                        return
                    code = "code-" + secrets.token_hex(8)
                    with store.lock:
                        store.auth_codes[code] = {"redirect_uri": redirect_uri, "scope": query.get("scope", [""])[0]}
                    loc = f"{redirect_uri}?{urlencode({'code': code, 'state': state})}"
                    store.log_request(method, path, parsed.query, None, 302, hdrs)
                    return self._send_redirect(loc)

                # 2. Extension's Worker token exchange (/token) & Atlassian's (/oauth/token)
                if method == "POST" and path in ("/token", "/oauth/token"):
                    beh = store.token_behavior
                    store.token_behavior = None
                    if beh and beh.get("status"):
                        store.log_request(method, path, parsed.query, body, beh["status"], hdrs)
                        return self._send_json(beh["status"], beh.get("body", {"error": "server_error"}))
                    if path == "/oauth/token" and isinstance(body, dict) and body.get("grant_type") == "refresh_token":
                        return self._do_refresh(method, path, parsed.query, body, hdrs)
                    if not isinstance(body, dict):
                        store.log_request(method, path, parsed.query, body, 400, hdrs)
                        return self._send_json(400, {"error": "bad_request"})
                    code = body.get("code")
                    with store.lock:
                        info = store.auth_codes.pop(code, None)
                    if not info or (body.get("redirect_uri") and info["redirect_uri"] != body.get("redirect_uri")):
                        store.log_request(method, path, parsed.query, body, 400, hdrs)
                        return self._send_json(400, {"error": "invalid_grant"})
                    acc = "fake-at-" + secrets.token_hex(8)
                    resp = {"access_token": acc, "expires_in": store.token_expires_in, "scope": info["scope"]}
                    with store.lock:
                        store.access_tokens.add(acc)
                        if not (beh and beh.get("no_refresh")):
                            ref = "fake-rt-" + secrets.token_hex(8)
                            store.refresh_tokens.add(ref)
                            resp["refresh_token"] = ref
                    store.log_request(method, path, parsed.query, body, 200, hdrs)
                    return self._send_json(200, resp)

                # 3. Refresh token exchange (strictly single-use rotating refresh tokens)
                if method == "POST" and path == "/refresh":
                    beh = store.token_behavior
                    store.token_behavior = None
                    if beh and beh.get("status"):
                        store.log_request(method, path, parsed.query, body, beh["status"], hdrs)
                        return self._send_json(beh["status"], beh.get("body", {"error": "server_error"}))
                    return self._do_refresh(method, path, parsed.query, body, hdrs)

                # 4. Accessible resources
                if method == "GET" and path == "/oauth/token/accessible-resources":
                    if not self._check_auth():
                        store.log_request(method, path, parsed.query, None, 401, hdrs)
                        return self._send_json(401, {"message": "Unauthorized"})
                    store.log_request(method, path, parsed.query, None, 200, hdrs)
                    return self._send_json(200, store.sites)

                # 5. Jira REST API v3 under /ex/jira/{cloudId}/rest/api/3/...
                m_api = re.fullmatch(r"/ex/jira/([^/]+)/rest/api/3/(.*)", path)
                if not m_api:
                    store.log_request(method, path, parsed.query, body, 404, hdrs)
                    return self._send_json(404, {"errorMessages": [f"Unknown path: {path}"]})

                cloud_id, sub = m_api.group(1), m_api.group(2)
                if not self._check_auth() or not any(s["id"] == cloud_id for s in store.sites):   # a sign-in is good for the sites that were picked and no other
                    store.log_request(method, path, parsed.query, body, 401, hdrs)
                    return self._send_json(401, {"message": "Client must be authenticated"})
                if (left := store.rest_until - time.time()) > 0:
                    store.log_request(method, path, parsed.query, body, 429, hdrs)
                    return self._send_json(429, {"errorMessages": ["Rate limit exceeded."]}, {"Retry-After": int(left) + 1, "RateLimit-Reason": "jira-quota-global-based"})

                site = store if cloud_id == store.cloud_id else store.others.get(cloud_id)
                if not site:
                    store.log_request(method, path, parsed.query, body, 404, hdrs)
                    return self._send_json(404, {"errorMessages": ["Cloud ID not found."]})

                status, resp = self._jira(site, method, sub, query, body)

                after = store._pop_fault(method, path, after_handle=True)
                if after:
                    if after["delay"]:
                        time.sleep(after["delay"])
                    if after["drop"]:
                        store.log_request(method, path, parsed.query, body, 0, hdrs)
                        try:
                            self.connection.shutdown(socket.SHUT_RDWR)
                        except OSError:
                            pass
                        self.connection.close()
                        return
                    store.log_request(method, path, parsed.query, body, after["status"], hdrs)
                    return self._send_json(after["status"], after["body"], after["headers"])

                store.log_request(method, path, parsed.query, body, status, hdrs)
                return self._send_json(status, resp)

            def _do_refresh(self, method, path, raw_q, body, hdrs):
                refused = False
                with store.lock:
                    store.refresh_calls += 1
                    rt = body.get("refresh_token") if isinstance(body, dict) else None
                    again = rt in store.used_refresh_tokens and time.time() - store.used_refresh_tokens[rt] <= store.leeway
                    if not rt or (rt not in store.refresh_tokens and not again):
                        refused = True
                        if rt in store.used_refresh_tokens:   # it counts as stolen, so nothing that came from it works any more
                            store.refresh_tokens.clear()
                    else:
                        # Single-use rotation
                        store.refresh_tokens.discard(rt)
                        store.used_refresh_tokens.setdefault(rt, time.time())
                        acc = "fake-at-" + secrets.token_hex(8)
                        new_rt = "fake-rt-" + secrets.token_hex(8)
                        store.access_tokens.add(acc)
                        store.refresh_tokens.add(new_rt)
                if refused:
                    store.log_request(method, path, raw_q, body, 400, hdrs)
                    return self._send_json(400, {"error": "refused", "error_description": "invalid_grant"})
                store.log_request(method, path, raw_q, body, 200, hdrs)
                after = store._pop_fault(method, path, after_handle=True)
                if after:   # the renewal was made, and its answer never arrived
                    self.connection.shutdown(socket.SHUT_RDWR)
                    self.connection.close()
                    return
                return self._send_json(
                    200,
                    {"access_token": acc, "refresh_token": new_rt, "expires_in": store.token_expires_in},
                )

            def _jira(self, store: JiraStore, method: str, sub: str, query: dict, body) -> tuple[int, object]:
                if method == "GET" and sub == "myself":
                    return 200, {**store._person_obj(store.me), **({"emailAddress": store.email} if store.email else {})}

                if method == "GET" and sub == "field":
                    return 200, store.site_fields

                if method == "GET" and sub == "project/search":
                    may = query.get("action", ["view"])[0]
                    q = query.get("query", [""])[0].lower()
                    max_r = min(int(query.get("maxResults", ["50"])[0]), 100)
                    start_at = int(query.get("startAt", ["0"])[0])
                    matches = [
                        {"key": p["key"], "name": p["name"], "id": p["key"]}
                        for p in store.projects
                        if (not q or q in p["name"].lower() or q in p["key"].lower()) and may in p.get("actions", ["view", "browse", "create"])
                    ]
                    if query.get("orderBy", [""])[0] == "name":
                        matches.sort(key=lambda p: p["name"].lower())
                    if not matches:   # not an empty list, says Atlassian's own description
                        return 404, {"errorMessages": ["No projects matching the search criteria were found."]}
                    page = matches[start_at : start_at + max_r]
                    return 200, {
                        "startAt": start_at,
                        "maxResults": max_r,
                        "total": len(matches),
                        "isLast": start_at + len(page) >= len(matches),
                        "values": page,
                    }

                m_parts = re.fullmatch(r"project/([^/]+)/components", sub)
                if method == "GET" and m_parts:
                    if not any(p["key"] == m_parts.group(1) for p in store.projects):
                        return 404, {"errorMessages": ["No project could be found."]}
                    return 200, [{"id": str(n), "name": c["name"], **({"lead": store._person_obj(c["lead"])} if c.get("lead") else {})} for n, c in enumerate(store.components.get(m_parts.group(1), []), 10000)]

                if "createmeta" in sub and int(query.get("maxResults", ["50"])[0]) > 200:
                    return 400, {"errorMessages": ["Parameter 'maxResults' must not exceed the limit '200'"]}

                m_types = re.fullmatch(r"issue/createmeta/([^/]+)/issuetypes", sub)
                if method == "GET" and m_types:
                    pkey = m_types.group(1)
                    types = store.issue_types_for(pkey)
                    if not types:
                        return 404, {"errorMessages": [f"Project {pkey} not found."]}
                    return 200, {
                        "startAt": 0,
                        "maxResults": int(query.get("maxResults", ["50"])[0]),
                        "total": len(types),
                        "issueTypes": types[: int(query.get("maxResults", ["50"])[0])],
                    }

                m_fields = re.fullmatch(r"issue/createmeta/([^/]+)/issuetypes/([^/]+)", sub)
                if method == "GET" and m_fields:
                    pkey, tid = m_fields.group(1), m_fields.group(2)
                    if not store.type_name_by_id(pkey, tid):
                        return 404, {"errorMessages": ["Issue type not found."]}
                    fields = store.fields_for(pkey, tid)
                    return 200, {
                        "startAt": 0,
                        "maxResults": int(query.get("maxResults", ["50"])[0]),
                        "total": len(fields),
                        "fields": fields[: int(query.get("maxResults", ["50"])[0])],
                    }

                if method == "GET" and sub == "user/assignable/search":
                    pkey = query.get("project", [""])[0]
                    if not pkey:
                        return 400, {"errorMessages": ["project is required"]}
                    # The first maxResults people of the whole site are taken, and only those of them who can own a ticket come back
                    most = min(int(query.get("maxResults", ["50"])[0]), 1000)
                    return 200, store.people[: max(0, most - store.strangers)]

                if method == "GET" and sub == "search/jql":
                    hits = store.search(query.get("jql", [""])[0])
                    if hits is None:
                        return 400, {"errorMessages": ["Error in the JQL Query"], "errors": {}}
                    most = int(query.get("maxResults", ["50"])[0])
                    fields = ",".join(query.get("fields", [])).split(",") if query.get("fields") else []
                    more = len(hits) > most   # there is no total, only a token for the next page
                    return 200, {"issues": [store.view(i, fields) if fields else {"id": i["id"]} for i in hits[:most]], "isLast": not more, **({"nextPageToken": f"after-{most}"} if more else {})}

                if sub == "search":
                    return 410, {"errorMessages": ["The requested API has been removed. Please migrate to the /rest/api/3/search/jql API."]}

                if method == "POST" and sub == "issue":
                    fields = (body or {}).get("fields") or {}
                    pkey = (fields.get("project") or {}).get("key")
                    if not any(p["key"] == pkey for p in store.projects):
                        return 400, {"errors": {"project": "Project does not exist."}}
                    it_obj = fields.get("issuetype") or {}
                    itype = it_obj.get("name") or store.type_name_by_id(pkey, str(it_obj.get("id", "")))
                    if not itype:
                        return 400, {"errors": {"issuetype": "Issue type is required."}}
                    summary = fields.get("summary") or ""
                    if not summary or len(summary) > 255:
                        return 400, {"errors": {"summary": "Summary is required and max 255 chars."}}
                    assignee_obj = fields.get("assignee")
                    assignee_id = None
                    if assignee_obj is not None:
                        # Atlassian's own example for this request: "assignee": {"id": "5b109f2e9729b51b54dc274d"}
                        if "id" not in assignee_obj:
                            return 400, {"errors": {"assignee": "expected Object containing an 'id'"}}
                        assignee_id = assignee_obj["id"]
                        if not store.can_assign:
                            return 400, {"errors": {"assignee": "You do not have permission to assign issues."}}
                    allowed = {f["fieldId"]: f for f in store.fields_for(pkey, it_obj.get("id", ""))}
                    wrong = {f: f"Field '{f}' cannot be set. It is not on the appropriate screen, or unknown." for f in fields if f not in allowed}
                    wrong |= {k: f"{f['name']} is required." for k, f in allowed.items() if f["required"] and not f["hasDefaultValue"] and not fields.get(k)}
                    if wrong:
                        return 400, {"errorMessages": [], "errors": wrong}
                    with store.lock:
                        key = store._new(
                            pkey,
                            itype,
                            summary,
                            assignee_id=assignee_id,
                            duedate=fields.get("duedate"),
                            description=fields.get("description"),
                        )
                    return 201, {"id": store.issues[key]["id"], "key": key, "self": f"{store.site_url}/rest/api/3/issue/{key}"}

                if method == "POST" and sub == "issue/bulkfetch":
                    keys = (body or {}).get("issueIdsOrKeys") or []
                    if not keys or len(keys) > 100:   # up to 1000 for some requests, 100 for every request
                        return 400, {"errorMessages": ["Between 1 and 100 issueIdsOrKeys."]}
                    fields = (body or {}).get("fields") or ["summary", "assignee", "status", "duedate"]
                    issues_out, errs_out = [], []
                    with store.lock:
                        for k in keys:
                            item = store.find(k)
                            if item:
                                issues_out.append(store.view(item, fields))
                            else:
                                errs_out.append({"id": k, "errorMessage": "Issue does not exist or you do not have permission to see it."})
                    return 200, {"issues": sorted(issues_out, key=lambda i: int(i["id"])), "issueErrors": errs_out}

                m_link = re.fullmatch(r"issue/([^/]+)/remotelink", sub)
                if method == "POST" and m_link:
                    key = m_link.group(1)
                    with store.lock:
                        if key not in store.issues:
                            return 404, {"errorMessages": ["Issue does not exist."]}
                        gid = (body or {}).get("globalId") or secrets.token_hex(6)
                        if len(gid) > 255:
                            return 400, {"errorMessages": ["globalId exceeds 255 characters."]}
                        store.remotelinks.setdefault(key, {})[gid] = body
                        store.writes.append((jira_time(datetime.now(TZ)), "api", key, "remotelink"))
                    return 201, {"id": len(store.remotelinks[key]), "globalId": gid}

                m_issue = re.fullmatch(r"issue/([^/]+)", sub)
                if m_issue:
                    key = m_issue.group(1)
                    with store.lock:
                        item = store.find(key)
                        if not item:
                            return 404, {"errorMessages": ["Issue does not exist."]}
                        if method == "GET":
                            f_param = query.get("fields", ["summary,status"])[0].split(",")
                            return 200, store.view(item, f_param)
                        if method == "PUT":
                            return store.edit(item, (body or {}).get("fields") or {})

                return 404, {"errorMessages": [f"Unhandled Jira endpoint: {method} {sub}"]}

            def do_GET(self):
                self._handle("GET")

            def do_POST(self):
                self._handle("POST")

            def do_PUT(self):
                self._handle("PUT")

            def do_DELETE(self):
                self._handle("DELETE")

        self._server = type("Server", (ThreadingHTTPServer,), {"request_queue_size": 128})(("127.0.0.1", self.port), Handler)
        self.port = self._server.server_address[1]
        self.base = f"http://127.0.0.1:{self.port}"
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()
        return self

    def __exit__(self, *exc):
        if self._server:
            self._server.shutdown()
            self._server.server_close()
        if self._thread:
            self._thread.join(timeout=2)
