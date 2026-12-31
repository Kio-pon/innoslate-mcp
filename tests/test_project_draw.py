"""The diagram editor in the built extension: draws like a student in a real browser, saves through the dashboard's own preview, and looks at what reaches Innoslate."""
from __future__ import annotations

import json
import pathlib
import re

import pytest
from fake_innoslate import PASSWORD, USER, FakeInnoslate
from playwright.sync_api import expect, sync_playwright
from test_extension import builder

HERE = pathlib.Path(__file__).resolve().parent
LIST = [("A machine stops at night", "action"), ("The Wi-Fi is down", "action"), ("Context of the alert system", "parts"), ("Machine alert system", "parts"), ("Alert people when a machine stops", "usecase")]
SHIM = "async ([raws, sent]) => { const { schema: S } = await connector.model(); window.Practice = { raws: () => raws, sent, S, id: n => raws.find(e => e.name === n)?.id }; }"
PREVIEW = """async () => {
  const { items, schema: S } = await connector.model(), d = Draft.data(), all = new Map(Draft.apply(items).map(e => [e.id, e])), n = id => [all.get(id).number, all.get(id).name].filter(Boolean).join(' '), out = {}, put = (k, v) => (out[k] ??= []).push(v);
  const verb = m => { const at = rel => Object.entries(DrawModel.RELS).find(([, r]) => S.relation(r[0]).id === rel), l = at(m.rel) ? m : { ...m, a: m.b, b: m.a, rel: m.back }, [k, r] = at(l.rel); return k === 'inside' ? `${n(l.a)} has ${n(l.b)} inside it` : `${n(l.a)} ${r[1]} ${n(l.b)}${l.of && Object.values(l.of)[0] === false ? ', and the step does not wait for it' : ''}`; };
  for (const c of d.create) put('New items', n(c.key)); for (const u of d.update) if (Object.keys(u.set).some(k => k !== 'drawing')) put('Changed items', n(u.id));
  for (const l of d.link) put('New links', verb(l)); for (const l of d.unlink) put('Links taken away', verb(l));
  for (const li of document.querySelectorAll('dialog[open] .list li')) if (li.querySelector('.num')?.textContent === 'Draw') { const [title, ...lines] = [...li.querySelectorAll('p')].map(p => p.textContent); for (const t of lines) t.startsWith('Off this diagram') ? put('Off this diagram, kept in the project', t.split(': ').slice(1).join(': ')) : put('The drawing of ' + title, t); }
  for (const li of document.querySelectorAll('dialog[open] .issues li')) put('Do this first', li.textContent);
  return out; }"""
PROJECT = (HERE / "drawing_project.json").read_text(encoding="utf-8")

class Frame:
    """The dashboard in its frame, with the mouse and the keys of the page around it."""
    def __init__(self, page, fake): self.page, self.fake, self.mouse, self.keyboard = page, fake, page.mouse, page.keyboard
    @property
    def f(self): return next(f for f in self.page.frames if f.url.startswith("chrome-extension://"))
    def __getattr__(self, name): return getattr(self.f, name)
    def on(self, *a): self.page.on(*a)
    def wait_for_timeout(self, n): self.page.wait_for_timeout(n)
    def expect_download(self): return self.page.expect_download(timeout=30000)   # a Word file takes over 5 seconds to make on a busy laptop
    def screenshot(self, **k): self.page.screenshot(**k)
    def reload(self): self.f.goto(self.f.url)
    def evaluate(self, js, arg=None):
        if "Practice" in js: self.f.evaluate(SHIM, [list(self.fake.store.E.values()), self.fake.store.posts[-1] if self.fake.store.posts else None])
        return self.f.evaluate(js, arg)
SHOTS = pathlib.Path(__import__("tempfile").mkdtemp(prefix="draw-"))


class Editor:
    """The page as a person sees it: boxes are found by the words on them."""
    def __init__(self, page, base): self.p, self.base = page, base
    def open(self, n, fresh=True, dark=False):
        name, kind = LIST[n]; f = self.p.f; ref = next(e["id"] for e in self.p.fake.store.E.values() if e["name"] == name)
        if fresh: self.p.fake.store.E = {e["id"]: e for e in json.loads(PROJECT)}; f.evaluate("sessionStorage.clear(); Object.keys(localStorage).filter(k => k.startsWith('project-draft')).forEach(k => localStorage.removeItem(k)); window.known = null")
        url = re.sub(r"[#&](view|item|type)=[^&#]*|#.*", "", f.url); f.goto(f"{url}&view=draw&item={ref}&type={kind}{'#dark' if dark else ''}"); f.wait_for_selector(".dw-stage svg")
    def box(self, words): return self.p.locator(f'.dw-stage [data-key][role=button][aria-label*="{words}"]').first
    def middle(self, loc, dx=0, dy=0):
        r = loc.bounding_box(); return r["x"] + r["width"] / 2 + dx, r["y"] + r["height"] / 2 + dy
    def body(self, words, dx=0, dy=0): return self.middle(self.box(words).locator(".body").first, dx, dy)
    def drag(self, a, b, steps=8):
        m = self.p.mouse; m.move(*a); m.down(); m.move(a[0] + 6, a[1] + 6); m.move(*b, steps=steps); m.move(*b); m.up()
    def line(self, key):
        """A point in the middle of a line, on the page."""
        x, y = self.p.evaluate("""k => { const n = document.querySelector(`[data-line="${CSS.escape(k)}"] .body`), q = n.getPointAtLength(n.getTotalLength() / 2), m = n.getScreenCTM(); return [q.x * m.a + m.e, q.y * m.d + m.f]; }""", key); r = self.p.f.frame_element().bounding_box(); return x + r["x"], y + r["y"]
    def lines(self): return self.p.eval_on_selector_all(".dw-line.order", "l => l.map(n => n.dataset.line)")
    def tool(self, words): return self.middle(self.p.locator(".dw-palette button", has_text=words).first)
    def name(self, words):
        t = self.p.locator(".dw-name"); expect(t).to_be_focused(); t.fill(words); t.press("Enter"); expect(t).to_have_count(0)
    def drop(self, tool, at, name=None):
        self.drag(self.tool(tool), at)
        if name: self.name(name)
    def pull(self, a, b, name=None):
        self.p.mouse.move(*self.body(a)); h = self.p.locator(f'.dw-handle[data-from="{self.box(a).get_attribute("data-key")}"]'); self.drag(self.middle(h), self.body(b))
        if name: self.name(name)
    def key(self, *keys):
        for k in keys: self.p.keyboard.press(k)
    def preview(self, ready=True):
        if not self.p.locator("dialog[open]").count(): self.p.locator("#save").click()
        d = self.p.locator("dialog[open]"); expect(d.get_by_role("heading", name="Check your changes before saving")).to_be_visible(); go = d.get_by_role("button", name="Save to Innoslate"); expect(go).to_be_enabled() if ready else expect(d.locator(".issues li").first).to_be_visible()
        return self.p.f.evaluate(PREVIEW)
    def back(self): self.p.locator("dialog[open]").get_by_role("button", name="Keep editing").click(); expect(self.p.locator("dialog[open]")).to_have_count(0)
    def save(self):
        d = self.p.locator("dialog[open]"); d.get_by_role("button", name="Save to Innoslate").click(); expect(d.get_by_role("heading", name=re.compile("^Saved"))).to_be_visible(); assert d.locator("h2").first.inner_text() == "Saved", d.inner_text()[:600]
        d.get_by_role("button", name="Done", exact=True).click(); expect(self.p.locator("dialog[open]")).to_have_count(0); expect(self.p.locator("#bar")).to_be_hidden()
    def words(self, root):
        """The order of the steps with the draft on top."""
        return self.p.evaluate("""async n => { const { items, schema: S } = await connector.model(), all = Draft.apply(items); return DrawSave.orderWords(DrawSave.open(all, S, all.find(e => e.name === n).id, 'action').state); }""", root)
    def order(self, root): return self.p.evaluate("""n => { const R = Practice, o = DrawModel.open(R.raws(), R.S, R.id(n), 'action'); return DrawSave.orderWords(o.state); }""", root)
    def shot(self, name): self.p.screenshot(path=str(SHOTS / f"{name}.png"))


def eq(got, want, what=""):
    assert got == want, f"{what}\n   got: {got}\n  want: {want}"
def has(group, *words):
    for w in words: assert any(w in g for g in group), f"missing: {w}\n  in: {group}"


@pytest.fixture(scope="module")
def browser(tmp_path_factory):
    where = tmp_path_factory.mktemp("draw"); ext = builder.build(where / "ext", for_tests=True)
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(str(where / "profile"), channel="chromium", headless=True, viewport={"width": 1600, "height": 980}, accept_downloads=True, args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
        yield ctx
        ctx.close()


@pytest.fixture
def e(browser):
    """The dashboard on an invented project that the stand-in for Innoslate holds."""
    with FakeInnoslate(schema="full") as fake:
        for x in json.loads(PROJECT): fake.store.E[x["id"]] = x
        fake.store.next_id = 5000
        page = browser.new_page(); page.set_default_timeout(6000); errors = []; page.on("pageerror", lambda x: errors.append(str(x)))
        page.goto(fake.project_url); page.fill("input[type=password]", PASSWORD); page.locator("input:visible:not([type=password])").first.fill(USER); page.keyboard.press("Enter")
        page.get_by_role("button", name="Project overview").click(); page.frame_locator("iframe[title='Project overview']").locator("#work").wait_for()
        yield Editor(Frame(page, fake), fake.project_url)
        page.close(); assert not errors, errors


def test_a_whole_action_diagram(e):
    """From an empty page to a saved diagram with inputs, outputs, a choice and two paths at the same time."""
    e.open(1); e.shot("empty")
    e.drop("Step", e.line("o::0"), "Try to send the alert")
    e.drop("Choice", e.line("o::1"), "Did the alert arrive?")
    path = [l for l in e.lines() if l not in ("o::0", "o::1", "o::2")]; eq(len(path), 2, "a new choice has two paths")
    e.drop("Step", e.line(path[0]), "Mark the alert as sent"); e.drop("Step", e.line(path[1]), "Keep the alert")
    e.drop("Same time", e.line("o::2"))
    both = [l for l in e.lines() if l.endswith(":0") and l != "o::0" and not l.startswith(path[0][:-1]) and not l.startswith(path[1][:-1])]; eq(len(both), 2, "two paths at the same time")
    e.drop("Step", e.line(both[0]), "Look at the machine"); e.drop("Step", e.line(both[1]), "Turn on the siren")
    # who does the two paths
    e.p.locator(".dw-box.bar").first.click(position={"x": 8, "y": 6}); lanes = e.p.get_by_label("Who does this path"); lanes.nth(0).select_option(label="EXT.2 Night supervisor"); lanes.nth(1).select_option(label="AST.1.2 Controller")
    # an input or output between two steps, and one that is an input only
    e.pull("Try to send the alert", "Did the alert arrive?", "Answer from the network")
    e.drop("Input or output", e.body("Look at the machine", dx=-20), "Machine log")
    e.p.keyboard.press("Escape"); e.shot("whole")
    g = e.preview()
    has(g["New items"], "ACT.1.2.1 Try to send the alert", "ACT.1.2.2 Did the alert arrive?", "ACT.1.2.3 Mark the alert as sent", "ACT.1.2.4 Keep the alert", "ACT.1.2.5 Look at the machine", "ACT.1.2.6 Turn on the siren", "Answer from the network", "Machine log"); eq(len(g["New items"]), 8)
    has(g["New links"], "Answer from the network comes out of ACT.1.2.1 Try to send the alert", "Answer from the network goes into ACT.1.2.2 Did the alert arrive?", "Machine log goes into ACT.1.2.5 Look at the machine", "ACT.1.2.5 Look at the machine is done by EXT.2 Night supervisor", "ACT.1.2.6 Turn on the siren is done by AST.1.2 Controller", "ACT.1.2 The Wi-Fi is down has ACT.1.2.1 Try to send the alert inside it"); eq(len(g["New links"]), 11)
    assert "Links taken away" not in g and "Changed items" not in g, g.keys()
    e.shot("preview"); e.save()
    eq(e.order("The Wi-Fi is down"), "Try to send the alert, then Did the alert arrive? (Yes: Mark the alert as sent; No: Keep the alert), then at the same time (Night supervisor: Look at the machine; Controller: Turn on the siren)")
    e.p.reload(); e.p.wait_for_selector(".dw-stage svg"); expect(e.box("Turn on the siren")).to_be_visible(); expect(e.p.locator("#bar")).to_be_hidden()

def test_what_is_sent(e):
    """The items that go to Innoslate have both ends of every link, a chain with every step, and a place for every box."""
    e.open(1); e.p.locator(".dw-stage").focus(); e.key("s"); e.name("One"); e.key("c"); e.name("Two?"); e.key("Escape"); e.preview(); e.save()
    r = e.p.evaluate("""() => { const p = Practice.sent, S = Practice.S, ids = new Set(p.map(x => x.id)), top = p.find(x => x.name === 'The Wi-Fi is down'), layout = JSON.parse(top.diagrams.LML_ACTION.layout), chain = []; (function go(n) { for (; n; n = n.successor) { chain.push(n.id); Object.values(n.branches ?? {}).forEach(go); } })(top.controlStep);
      return { oneWay: p.flatMap(x => x.rels.filter(r => ids.has(r.targetId) && !p.find(y => y.id === r.targetId).rels.some(b => b.targetId === x.id && b.relationId === S.back(r.relationId)))).length, sum: layout.checksum === chain.slice(1).sort().join(), sizes: [...new Set(layout.vertexes.map(v => v.width + 'x' + v.height))].sort(), type: p.find(x => x.name === 'Two?').controlType, branches: p.find(x => x.name === 'Two?').branches.map(b => [b.name, b.order]), names: p.map(x => x.name).sort() }; }""")
    eq(r, {"oneWay": 0, "sum": True, "sizes": ["100x70", "130x70", "15x70", "50x50"], "type": "OR", "branches": [["Yes", 0], ["No", 1]], "names": ["One", "The Wi-Fi is down", "Two?"]})

def test_undo_redo(e):
    e.open(0); before = e.p.locator(".dw-box").count()
    e.drop("Step", e.line("o::1"), "Check the clock"); expect(e.box("Check the clock")).to_be_visible(); expect(e.p.locator("#bar")).to_contain_text("in draft")
    e.key("Control+z", "Control+z"); eq(e.p.locator(".dw-box").count(), before); expect(e.p.locator("#bar")).to_be_hidden()
    e.key("Control+y"); eq(e.p.locator(".dw-box").count(), before + 1); e.key("Control+Shift+z"); expect(e.box("Check the clock")).to_be_visible()
    e.p.get_by_role("button", name="Drop my drawing").click(); eq(e.p.locator(".dw-box").count(), before); e.p.get_by_role("button", name="Undo").first.click(); expect(e.box("Check the clock")).to_be_visible()

def test_move_a_step_to_another_line(e):
    """A step that goes into somebody's path is done by them, and no longer by the one it left."""
    e.open(0); e.p.get_by_role("button", name="Show the whole drawing").click()
    e.drag(e.body("Confirm the alert"), e.line("o:1B:1")); g = e.preview()
    has(g["New links"], "ACT.1.1.8 Confirm the alert is done by AST.1.2 Controller"); has(g["Links taken away"], "ACT.1.1.8 Confirm the alert is done by EXT.2 Night supervisor"); assert "New items" not in g; has(g["The drawing of ACT.1.1 A machine stops at night"], "Controller: Turn on the warning light, then Confirm the alert"); e.save()

def test_move_a_box_keeps_the_order(e):
    e.open(0); x0 = e.body("Wait one second"); e.drag(x0, (x0[0] + 60, x0[1] + 70)); g = e.preview(); eq(list(g), ["The drawing of ACT.1.1 A machine stops at night"]); has(g["The drawing of ACT.1.1 A machine stops at night"], "Places of"); e.save(); x1 = e.body("Wait one second"); e.p.reload(); e.p.wait_for_selector(".dw-stage svg")
    x2 = e.body("Wait one second"); assert abs(x2[1] - x0[1]) > 30, (x0, x1, x2)
    e.p.get_by_role("button", name="Arrange").click(); has(e.preview()["The drawing of ACT.1.1 A machine stops at night"], "Places of")

def test_taking_off_deletes_nothing(e):
    e.open(0); e.box("Write down the time").locator(".body").click(); e.key("Delete"); expect(e.p.locator(".dw-news")).to_contain_text("stays in the project")
    g = e.preview(); eq(g["Links taken away"], ["ACT.1.1 A machine stops at night has ACT.1.1.3 Write down the time of the stop inside it"]); eq(g["Off this diagram, kept in the project"], ["ACT.1.1.3 Write down the time of the stop"]); assert "New items" not in g
    e.save(); r = e.p.evaluate("() => { const x = Practice.raws().find(x => x.number === 'ACT.1.1.3'), S = Practice.S; return [x.name, x.rels.map(r => S.relationName(r.relationId)).sort()]; }"); eq(r, ["Write down the time of the stop", ["generates", "performed by"]])

def test_taking_a_choice_off_keeps_its_steps(e):
    e.open(0); e.box("Choice: ACT.1.1.2").locator(".body").first.click(); e.key("Delete"); e.preview(); e.save()
    eq(e.order("A machine stops at night"), "Measure the vibration, then Write down the time of the stop, then Send the alert, then Wait one second, then at the same time (Night supervisor: Read the alert, then Confirm the alert; Controller: Turn on the warning light)")

def test_a_line_only_loses_its_link(e):
    e.open(0); e.p.mouse.click(*e.line(e.p.locator(".dw-line.into").first.get_attribute("data-line"))); expect(e.p.locator(".dw-side")).to_contain_text("goes into"); e.p.locator(".dw-tick input").uncheck(); has(e.preview()["New links"], "does not wait for it"); e.back()
    e.p.locator(".dw-side").get_by_role("button", name="Take this link away").click(); g = e.preview(); eq(len(g["Links taken away"]), 1); assert "Off this diagram, kept in the project" not in g, g
    e.back(); e.p.mouse.click(*e.line("o::1")); expect(e.p.locator(".dw-side")).to_contain_text("Order of the steps"); e.p.locator(".dw-stage").focus(); e.key("Delete"); expect(e.p.locator(".dw-news")).to_contain_text("drag a step to another line")

def test_several_boxes(e):
    e.open(0); e.box("Write down the time").locator(".body").click(); e.p.keyboard.down("Shift"); e.box("Send the alert").locator(".body").click(); e.p.keyboard.up("Shift"); expect(e.p.locator(".dw-side")).to_contain_text("2 picked")
    e.p.get_by_role("button", name="Do at the same time").click(); e.preview(); e.save(); eq(e.order("A machine stops at night").split("(Yes: ")[1].split("; No")[0], "at the same time (Write down the time of the stop; Send the alert)")
    s = e.p.locator(".dw-stage").bounding_box(); e.p.get_by_role("button", name="Show the whole drawing").click(); e.drag((s["x"] + 8, s["y"] + 8), (s["x"] + s["width"] - 20, s["y"] + s["height"] - 20)); expect(e.p.locator(".dw-side")).to_contain_text("picked"); n = int(re.match(r"\d+", e.p.locator(".dw-side h2").first.inner_text()).group()); eq(n, 15, "every step, block, input and output")
    y = e.body("Wait one second"); e.key("Shift+ArrowDown", "Shift+ArrowDown"); assert e.body("Wait one second")[1] > y[1]; assert "layouts" in e.p.evaluate("JSON.stringify(Draft.data().update)")

def test_only_the_keyboard(e):
    e.open(1); e.p.locator(".dw-stage").focus(); e.key("s"); e.name("First"); e.key("s"); e.name("Second"); e.key("s"); e.name("Third"); e.key("Alt+ArrowLeft"); expect(e.box("Third")).to_be_focused()
    e.key("ArrowLeft"); expect(e.box("First")).to_be_focused(); e.key("i"); e.name("A message"); e.key("Escape"); e.box("Second").focus(); e.key("Enter"); e.name("Second one"); e.key("Delete"); e.key("Control+s"); g = e.preview()
    has(g["New items"], "ACT.1.2.1 First", "ACT.1.2.3 Third", "A message"); eq(len(g["New items"]), 3); has(g["New links"], "A message comes out of ACT.1.2.1 First"); e.save(); eq(e.order("The Wi-Fi is down"), "First, then Third")

def test_without_dragging(e):
    """WCAG 2.2, 2.5.7: everything can be done with single presses of the pointer."""
    e.open(1); tool = lambda w: e.p.locator(".dw-palette button", has_text=w).first; expect(e.p.locator(".dw-side")).to_contain_text("Nothing is drawn yet.")
    for w in ("First", "Second"): tool("Step").click(); e.name(w)
    e.p.get_by_role("button", name="New output").click(); e.name("A message"); e.box("First").locator(".body").first.click(); side = e.p.locator(".dw-side"); field = side.get_by_role("combobox", name="Add to: Needs"); field.click(); field.fill("A mess"); e.p.get_by_role("option", name="A message").first.click()
    side.get_by_role("button", name="Later").click(); at = e.body("Second"); e.box("Second").locator(".body").first.click(); [side.get_by_role("button", name="Move down").click() for _ in range(3)]; assert e.body("Second")[1] > at[1] + 20, "the box did not move"
    g = e.preview(); has(g["New links"], "A message comes out of ACT.1.2.2 Second", "A message goes into ACT.1.2.1 First"); has(g["The drawing of ACT.1.2 The Wi-Fi is down"], "Second, then First"); e.save()
    e.open(0); e.box("Wait one second").locator(".body").first.click(); line = e.p.locator(".dw-side").get_by_label("Line", exact=True); assert "Yes: Did the machine stop?" in line.locator("option").all_inner_texts(); line.select_option(label="At the same time: Night supervisor"); g = e.preview()
    has(g["New links"], "Wait one second is done by EXT.2 Night supervisor"); has(g["The drawing of ACT.1.1 A machine stops at night"], "Confirm the alert, then Wait one second"); e.back()
    e.box("Did the machine stop?").locator(".body").first.click(); assert not any("Did the machine" in t for t in line.locator("option").all_inner_texts()), "a block can not go inside itself"
    e.open(2); e.box("EXT.1").locator(".body").first.click(); f = e.p.locator(".dw-side").get_by_role("combobox", name="Add to: Connect to"); f.click(); expect(e.p.get_by_role("option", name="Night supervisor")).to_have_count(0); e.p.get_by_role("option", name="Machine alert system").first.click(); e.name("Warning sound"); has(e.preview()["New items"], "Warning sound")

def test_both_notations(e):
    """LML 2.0: order lines whole, input and output lines dashed. SysML: the other way around, with a frame."""
    dash = lambda sel: set(e.p.eval_on_selector_all(sel + " .body", "l => l.map(n => n.getAttribute('stroke-dasharray') || 'whole')")); tab = lambda w: e.p.locator(".dw-tools .filter-tabs button", has_text=w).click()
    e.open(0); eq((dash(".dw-line.order"), dash(".dw-line.into")), ({"whole"}, {"5 4"})); expect(e.p.locator(".dw-stage")).to_contain_text("OR"); n = e.p.locator(".dw-box").count()
    tab("SysML"); eq((dash(".dw-line.order"), dash(".dw-line.into")), ({"5 4"}, {"whole"})); expect(e.p.locator(".dw-stage")).to_contain_text("act [activity] A machine stops at night"); eq(e.p.locator(".dw-box").count(), n); expect(e.p.locator("#bar")).to_be_hidden()
    e.box("Time of the stop").locator(".body").first.click(); e.p.locator(".dw-tick input").first.uncheck(); expect(e.p.locator(".dw-stage")).to_contain_text("«optional»")
    e.open(2); tab("SysML"); expect(e.p.locator(".dw-stage")).to_contain_text("ibd [block]"); expect(e.p.locator(".dw-stage")).to_contain_text("«external»")

def test_lane_follows_its_boxes(e):
    e.open(0); band = lambda: e.p.evaluate("() => { const s = DrawModel.open(Practice.raws(), Practice.S, Practice.id('A machine stops at night'), 'action').state, x = DrawModel.steps(s).find(y => s.items[y.n.item]?.name === 'Turn on the warning light').n.sid, a = DrawLayout.run(s), b = DrawLayout.run({ ...s, pos: { ['s:' + x]: [0, 200] } }), y = d => { const h = d.boxes.get('s:' + x).cy; return d.bands.some(q => q.y < h - 30 && q.y + q.h > h + 30); }; return [y(a), y(b)]; }"); eq(band(), [True, True])

def test_a_lane_has_room_around_its_steps(e):
    """The frame of who does it used to end on the edge of the step, and the first steps of two lanes did not stand under each other."""
    e.open(1); e.drop("Same time", e.line("o::0")); both = [l for l in e.lines() if l.endswith(":0") and l != "o::0"]
    e.drop("Step", e.line(both[0]), "Look at the machine"); e.drop("Step", e.line(both[1]), "Turn on the siren")
    e.p.locator(".dw-box.bar").first.click(position={"x": 8, "y": 6}); who = e.p.get_by_label("Who does this path"); who.nth(0).select_option(label="EXT.2 Night supervisor"); who.nth(1).select_option(label="AST.1.2 Controller")
    e.drop("Input or output", e.body("Look at the machine", dx=-20), "Machine log"); e.key("Escape")
    e.shot("lanes")
    room = e.p.evaluate("""() => { const at = n => n.getBBox(), steps = [...document.querySelectorAll('.dw-box:not(.bar)')].filter(n => /Look at|Turn on/.test(n.textContent)).map(n => at(n.querySelector('.body')));
      return [...document.querySelectorAll('.dw-lane')].map(l => { const b = at(l.querySelector('.body')), s = steps.find(s => s.y > b.y && s.y < b.y + b.height), t = at(l.querySelector('text')); return { below: b.y + b.height - s.y - s.height, name: s.y - t.y - t.height, x: s.x } }) }""")
    eq(len(room), 2); assert all(r["below"] >= 14 and r["name"] >= 6 for r in room), room; assert abs(room[0]["x"] - room[1]["x"]) < 1, room

def test_drawio_answers_apart(e):
    """In the draw.io file each answer has its own place, and each line keeps its way."""
    e.open(0); x = e.p.evaluate("() => DrawFiles.toDrawio(DrawModel.open(Practice.raws(), Practice.S, Practice.id('A machine stops at night'), 'action').state, 'x')")
    for w in ("Yes", "No"): m = re.search(rf'<object id="order\d+" label="{w}".*?</object>', x).group(0); assert re.search(r'mxGeometry x="0\.\d+"', m) and "<mxPoint" in m, m

def test_a_note_covers_nothing(e):
    e.open(0); e.p.locator(".dw-stage").focus(); e.key("n"); e.p.locator(".dw-name").fill("Ask the night shift"); e.key("Enter"); q = e.p.evaluate("() => { const r = [...document.querySelectorAll('.dw-stage [data-key][role=button]')].filter(n => !n.dataset.key.startsWith('p:')).map(n => [n.dataset.key, n.querySelector('.body').getBoundingClientRect()]), n = r.find(x => x[0].startsWith('n:'))[1]; return r.filter(([k, b]) => !k.startsWith('n:') && b.left < n.right && n.left < b.right && b.top < n.bottom && n.top < b.bottom).length; }"); eq(q, 0)
    has(e.preview()["The drawing of ACT.1.1 A machine stops at night"], "Notes on the drawing: 1")

def test_repeat(e):
    e.open(1); e.p.locator(".dw-stage").focus(); e.key("r"); e.name("Try again until it arrives"); path = [l for l in e.lines() if not l.startswith("o::")]; e.drop("Step", e.line(path[0]), "Send the alert again"); e.shot("repeat"); e.key("Escape"); has(e.preview()["The drawing of ACT.1.2 The Wi-Fi is down"], "Try again until it arrives (Again: Send the alert again; Done: nothing yet)"); e.save()

def test_no_name_no_save(e):
    e.open(1); e.drop("Step", e.line("o::0")); e.p.locator(".dw-name").press("Escape"); g = e.preview(False); has(g["Do this first"], "ACT.1.2.1 needs a name."); expect(e.p.get_by_role("button", name="Save to Innoslate")).to_be_disabled()

def test_the_same_name_twice(e):
    """A new item with the name of one the project has already is offered to be that one."""
    e.open(1); e.p.locator(".dw-stage").focus(); e.key("s"); e.name("Send the alert"); e.p.get_by_role("button", name="Use that one").click(); g = e.preview(); assert "New items" not in g, g; eq(g["New links"], ["ACT.1.2 The Wi-Fi is down has ACT.1.1.5 Send the alert inside it"]); e.save()
    eq(e.p.evaluate("Practice.raws().filter(x => x.name === 'Send the alert').length"), 1)

def somebody(e, change, *numbers):
    """A teammate saves in Innoslate while the student is drawing."""
    import copy
    with_ = [copy.deepcopy(x) for x in e.p.fake.store.E.values() if x["number"] in numbers]; change(*with_); code, said = e.p.fake.store.save(with_, "dana"); assert code == 200, said

def test_a_teammate_changed_the_name(e):
    """Their words stay, and so does the drawing."""
    e.open(0); e.drop("Step", e.line("o::1"), "Check the clock"); somebody(e, lambda x: x.update(name="A machine stops in the night"), "ACT.1.1")
    e.preview(); expect(e.p.locator("dialog[open]")).to_contain_text("Somebody edited this project"); e.save(); eq(e.order("A machine stops in the night").split(", then ")[:2], ["Measure the vibration", "Check the clock"])

def test_a_teammate_changed_the_diagram(e):
    """Nothing of theirs is overwritten, nothing of the student is lost, and both ways out are there."""
    e.open(0); e.drop("Step", e.line("o::1"), "Check the clock"); before = e.p.fake.store.E[102]["version"]
    def moved(x): x["diagrams"]["LML_ACTION"] = {"layout": json.dumps({"vertexes": [], "edges": [], "shapes": [], "checksum": "", "serialVersion": 2}), "modified": 1}
    somebody(e, moved, "ACT.1.1"); g = e.preview(False); has(g["Do this first"], "dana changed the diagram of ACT.1.1 A machine stops at night while you were drawing."); expect(e.p.locator("dialog[open]").get_by_role("button", name="Save to Innoslate")).to_be_disabled(); eq(e.p.fake.store.E[102]["version"], before + 1); e.back()
    expect(e.box("Check the clock")).to_be_visible(); expect(e.p.locator(".dw-news")).to_contain_text("dana changed this diagram")
    with e.p.expect_download() as d: e.p.get_by_role("button", name="Download it").click()
    assert "Check the clock" in pathlib.Path(d.value.path()).read_text(); e.p.get_by_role("button", name="Drop it").click(); expect(e.box("Check the clock")).to_have_count(0); expect(e.p.locator("#bar")).to_be_hidden()
    e.p.get_by_role("button", name="Bring it back").click(); expect(e.box("Check the clock")).to_be_visible()

def lost(e):
    """Saves, and the answer never comes. Innoslate did store it. Then back to the drawing."""
    entities = re.compile("/entities$"); page = e.p.page
    def swallow(route):
        if route.request.method != "POST": return route.continue_()
        route.fetch(); route.abort()
    page.route(entities, swallow); d = e.p.locator("dialog[open]"); d.get_by_role("button", name="Save to Innoslate").click(); expect(d.get_by_role("button", name="Try again")).to_be_enabled(); page.unroute(entities); e.back()

@pytest.mark.parametrize("new", [False, True])
def test_drawn_on_after_a_lost_answer(e, new):
    """What was drawn since is saved on top of what had arrived, and nobody else is blamed for it. new: the scenario itself was new too."""
    if new:
        e.p.locator("[data-page=diagrams]").click(); e.p.get_by_role("button", name="New diagram").click(); d = e.p.locator("dialog[open]"); d.get_by_label("Name").fill("The power goes out"); d.get_by_role("button", name="Start drawing").click(); expect(e.p.get_by_role("heading", name="The power goes out")).to_be_visible()
    else: e.open(1)
    root = "The power goes out" if new else "The Wi-Fi is down"
    e.p.locator(".dw-stage").focus(); e.key("s"); e.name("Switch to the battery"); e.preview(); lost(e)
    e.drop("Step", e.line("o::0"), "Tell the supervisor"); e.p.locator("#save").click(); d = e.p.locator("dialog[open]"); expect(d).to_contain_text("Your last save did arrive."); expect(d.get_by_role("button", name="Save to Innoslate")).to_be_enabled(); e.save()
    e.p.reload(); e.p.wait_for_selector(".dw-stage svg"); eq(e.words(root).split(", then "), ["Tell the supervisor", "Switch to the battery"])   # in front, so not where Innoslate itself puts a new step
    for n in (root, "Switch to the battery", "Tell the supervisor"): eq(sum(x["name"] == n for x in e.p.fake.store.E.values()), 1, n)
    assert "new:" not in json.dumps(list(e.p.fake.store.E.values()))

def test_only_taken_off_after_a_lost_answer(e):
    """No new item is in that save, so only the drawing can tell that it arrived."""
    off = lambda n: (e.box(n).locator(".body").first.click(), e.key("Delete"))
    e.open(0); off("Measure the vibration"); e.preview(); lost(e); off("Turn on the warning light"); e.preview(); e.save(); left = e.order("A machine stops at night"); assert "Send the alert" in left and "Measure the vibration" not in left and "Turn on the warning light" not in left, left

def test_left_unsaved(e):
    e.open(0); e.drop("Step", e.line("o::1"), "Check the clock"); e.p.reload(); e.p.wait_for_selector(".dw-stage svg"); expect(e.box("Check the clock")).to_be_visible(); expect(e.p.locator("#bar")).to_contain_text("in draft"); e.p.locator("[data-page=overview]").click(); e.p.locator("[data-page=diagrams]").click(); e.p.locator("#bar").get_by_role("button", name="Undo")

def test_context(e):
    e.open(2); s = e.p.locator(".dw-stage").bounding_box(); e.drop("Outside", (s["x"] + s["width"] / 2, s["y"] + s["height"] - 60), "Factory clock")
    e.pull("Factory clock", "Machine alert system", "Time of day"); side = e.p.locator(".dw-side"); side.get_by_label("What does Factory clock do?").fill("Tell the time"); side.get_by_label("What does Factory clock do?").press("Tab"); side.get_by_label("What does Machine alert system do?").fill("Feel the vibration"); side.get_by_label("What does Machine alert system do?").press("Tab"); e.shot("context")
    g = e.preview(); eq(sorted(g["New items"]), sorted(["Factory clock to Machine alert system", "Time of day", "EXT.4 Factory clock", "Tell the time"]))
    has(g["New links"], "Factory clock to Machine alert system connects to EXT.4 Factory clock", "Factory clock to Machine alert system connects to AST.1 Machine alert system", "Time of day is carried by Factory clock to Machine alert system", "Time of day comes out of Tell the time", "Time of day goes into Feel the vibration", "Tell the time is done by EXT.4 Factory clock"); eq(len(g["New links"]), 6)
    e.save(); e.p.reload(); e.p.wait_for_selector(".dw-stage svg"); expect(e.box("Factory clock")).to_be_visible()
    e.box("Factory clock").locator(".body").click(); e.key("Delete"); g = e.preview(); eq(g["Off this diagram, kept in the project"], ["EXT.4 Factory clock, Time of day"]); eq(len(g["Links taken away"]), 3); e.save()

def test_the_blue_dot_can_be_seen(e):
    """The page says to pull it, so it shows on the box under the mouse and on the picked one."""
    e.open(3); dot = e.p.locator(f'.dw-handle[data-from="{e.box("Controller").get_attribute("data-key")}"]'); e.p.mouse.move(2, 2); expect(dot).to_have_css("opacity", "0")
    e.p.mouse.move(*e.body("Controller")); expect(dot).to_have_css("opacity", "1"); e.p.mouse.move(2, 2); expect(dot).to_have_css("opacity", "0")
    e.box("Controller").locator(".body").click(); e.p.mouse.move(2, 2); expect(dot).to_have_css("opacity", "1")

def test_a_field_beside_the_drawing_takes_the_first_click(e):
    """Writing the name down draws the panel anew, which used to swallow the click that ended the name."""
    e.open(0); e.p.mouse.click(*e.tool("Step")); expect(e.p.locator(".dw-name")).to_be_focused(); e.p.keyboard.type("Check the clock"); e.p.mouse.click(*e.middle(e.p.get_by_role("combobox", name="Add to: Done by")))
    done = e.p.get_by_role("combobox", name="Add to: Done by"); expect(done).to_be_focused(); expect(e.box("Check the clock")).to_be_visible(); e.p.keyboard.type("x"); expect(done).to_have_value("x")

def test_a_button_beside_the_drawing_takes_the_first_click(e):
    e.open(0); e.p.mouse.click(*e.tool("Step")); expect(e.p.locator(".dw-name")).to_be_focused(); e.p.keyboard.type("Check the clock"); e.p.mouse.click(*e.middle(e.p.get_by_role("button", name="New input", exact=True)))
    expect(e.box("Check the clock")).to_be_visible(); expect(e.p.locator(".dw-name")).to_have_count(1); expect(e.p.locator(".dw-name")).to_be_focused()   # the new input waits for its name, and there is one of it

def test_no_line_between_two_outsiders(e):
    """Innoslate would not show it, so the editor says so and saves nothing."""
    e.open(2); e.pull("EXT.1", "Night supervisor"); expect(e.p.locator(".dw-news")).to_contain_text("Both boxes are outside the system."); expect(e.p.locator("#bar")).to_be_hidden()

def test_inside(e):
    e.open(3); s = e.p.locator(".dw-stage").bounding_box(); e.drop("Part", (s["x"] + 200, s["y"] + s["height"] - 70), "Battery"); e.pull("Battery", "Controller", "Power"); g = e.preview(); has(g["New items"], "AST.1.4 Battery"); has(g["New links"], "AST.1 Machine alert system has AST.1.4 Battery inside it"); e.back(); e.p.locator(".dw-stage").focus(); e.key("Escape"); expect(e.p.locator(".dw-side")).to_contain_text("say what"); e.preview(); e.save()

def test_use_cases(e):
    e.open(4); e.pull(": EXT.1 Machine", "A person stops the machine"); e.p.locator(".dw-stage").focus(); e.key("Escape", "s"); e.name("See old alerts"); g = e.preview(); has(g["New items"], "ACT.1.4 See old alerts"); has(g["New links"], "ACT.1.3 A person stops the machine is done by EXT.1 Machine"); e.save()

def test_drawio_there_and_back(e):
    """Every diagram goes to a draw.io file and comes back as the same items and links."""
    for n in (0, 2, 3, 4):
        e.open(n); r = e.p.evaluate("""async n => { const [name, kind] = [['A machine stops at night', 'action'], 0, ['Context of the alert system', 'parts'], ['Machine alert system', 'parts'], ['Alert people when a machine stops', 'usecase']][n], M = DrawModel, s = M.open(Practice.raws(), Practice.S, Practice.id(name), kind).state, back = (await DrawFiles.fromDrawio(DrawFiles.toDrawio(s, name), s)).state, c = M.changes(s, back);
          return { create: c.create.length, update: c.update, link: c.link.map(l => l.key), unlink: c.unlink.map(l => l.key), same: kind !== 'action' || DrawSave.orderWords(s) === DrawSave.orderWords(back) }; }""", n); eq(r, {"create": 0, "update": [], "link": [], "unlink": [], "same": True}, f"diagram {n}")
    e.open(1); e.p.locator(".dw-stage").focus(); e.key("r"); e.name("Until it arrives"); path = [l for l in e.lines() if not l.startswith("o::")]; e.drop("Step", e.line(path[0]), "Send again"); e.key("Escape"); e.key("s"); e.name("Stop"); e.preview(); e.save()
    with e.p.expect_download() as d: e.p.get_by_role("button", name="Download").click(); e.p.get_by_role("button", name="draw.io file", exact=True).click()
    f = pathlib.Path(d.value.path()).rename(SHOTS / "back.drawio"); e.p.locator('input[type=file]').set_input_files(str(f)); expect(e.p.locator(".dw-news")).to_contain_text("It has no new items"); eq(e.words("The Wi-Fi is down"), "Until it arrives (Again: Send again; Done: nothing yet), then Stop")

FLOWCHART = """<mxfile><diagram name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
<mxCell id="a" value="Start" style="ellipse;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell>
<mxCell id="b" value="Read the &lt;b&gt;sensor&lt;/b&gt;" style="rounded=1;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="80" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="p" value="Sensor value" style="shape=parallelogram;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="160" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="c" value="Too high?" style="rhombus;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="240" width="80" height="80" as="geometry"/></mxCell>
<mxCell id="d" value="Send the alarm" style="rounded=0;html=1;" vertex="1" parent="1"><mxGeometry x="200" y="240" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="e" value="Save the value" style="rounded=0;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="400" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="f" value="End" style="ellipse;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="500" width="80" height="40" as="geometry"/></mxCell>
<mxCell id="1a" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="1b" edge="1" parent="1" source="b" target="p"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="1c" edge="1" parent="1" source="p" target="c"><mxGeometry relative="1" as="geometry"/></mxCell>
<mxCell id="1d" value="Yes" edge="1" parent="1" source="c" target="d"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="1e" edge="1" parent="1" source="c" target="e"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="1l" value="No" style="edgeLabel;html=1;" vertex="1" connectable="0" parent="1e"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="1f" edge="1" parent="1" source="d" target="e"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="1g" edge="1" parent="1" source="e" target="f"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>"""
def test_a_flowchart_from_drawio(e):
    """A flowchart that was drawn in draw.io, also in the packed form draw.io can write."""
    e.open(1); f = SHOTS / "flow.drawio"; f.write_text(FLOWCHART); e.p.locator('input[type=file]').set_input_files(str(f)); expect(e.p.locator(".dw-news")).to_contain_text("5 new items"); g = e.preview(); has(g["New links"], "Sensor value comes out of ACT.1.2.1 Read the sensor", "Sensor value goes into ACT.1.2.2 Too high?"); e.save(); eq(e.order("The Wi-Fi is down"), "Read the sensor, then Too high? (Yes: Send the alarm; No: nothing yet), then Save the value")
    import base64, urllib.parse, zlib
    inner = re.search(r"<mxGraphModel>.*</mxGraphModel>", FLOWCHART, re.S).group(0); z = zlib.compressobj(9, zlib.DEFLATED, -15); packed = base64.b64encode(z.compress(urllib.parse.quote(inner, safe="~()*!.'").encode()) + z.flush()).decode()
    e.open(1); f.write_text(f'<mxfile><diagram name="Page-1">{packed}</diagram></mxfile>'); e.p.locator('input[type=file]').set_input_files(str(f)); expect(e.p.locator(".dw-news")).to_contain_text("5 new items")
    before = e.p.locator(".dw-box").count(); f.write_text(FLOWCHART.replace('</root>', '<mxCell id="1z" edge="1" parent="1" source="e" target="b"><mxGeometry relative="1" as="geometry"/></mxCell></root>')); e.p.locator('input[type=file]').set_input_files(str(f)); expect(e.p.locator(".dw-news")).to_contain_text("Put a diamond there"); eq(e.p.locator(".dw-box").count(), before, "a refused file changes nothing")

def test_files_to_hand_in(e):
    e.open(0)
    for words, start in (("Sharp picture (SVG)", b"<svg"), ("Picture (PNG)", b"\x89PNG"), ("Word", b"PK"), ("PDF", b"%PDF")):
        with e.p.expect_download() as d: e.p.get_by_role("button", name="Download").click(); e.p.locator(".of-menu:popover-open").get_by_role("button", name=words, exact=True).click()
        data = pathlib.Path(d.value.path()).read_bytes(); assert data.startswith(start), (words, data[:20]); (SHOTS / d.value.suggested_filename).write_bytes(data)
        if start == b"<svg": assert b"var(" not in data and b"dw-handle" not in data
    e.p.wait_for_timeout(200)

def test_no_help_from_outside(e):
    """Everything comes from the extension and from Innoslate, and nothing in it needs eval."""
    seen = []; e.p.on("request", lambda r: seen.append(r.url)); e.open(0); e.open(2); home = e.base.split("/acme")[0]; eq([u for u in seen if not u.startswith((home, "chrome-extension:", "data:", "blob:"))], [])
    o = HERE.parent / "extension" / "overview"; code = "".join(f.read_text() for f in [*(o / "draw").glob("*.js"), o / "pages" / "draw.js"]); assert not re.search(r"\beval\(|new Function|innerHTML|https?://(?!www\.w3\.org)", code)

def test_a_new_diagram(e):
    """From the Diagrams page to a saved drawing of a scenario that did not exist, and back into it with Edit."""
    e.p.locator("[data-page=diagrams]").click(); e.p.get_by_role("button", name="New diagram").click(); d = e.p.locator("dialog[open]"); d.get_by_label("Name").fill("The power goes out"); d.get_by_role("button", name="Start drawing").click(); expect(e.p.get_by_role("heading", name="The power goes out")).to_be_visible()
    e.p.locator(".dw-stage").focus(); e.key("s"); e.name("Switch to the battery"); e.key("s"); e.name("Tell the supervisor"); e.p.locator(".dw-stage").focus(); e.key("Escape"); g = e.preview(); has(g["New items"], "ACT.1.4 The power goes out", "ACT.1.4.1 Switch to the battery", "ACT.1.4.2 Tell the supervisor"); e.save()
    expect(e.box("Tell the supervisor")).to_be_visible(); eq(e.order("The power goes out"), "Switch to the battery, then Tell the supervisor"); top = next(x for x in e.p.fake.store.E.values() if x["name"] == "The power goes out"); assert any(r["targetId"] == 101 for r in top["rels"]) and top["globalId"].startswith("I_") and "new:" not in json.dumps(top)
    e.p.get_by_role("button", name="All diagrams").click(); e.p.locator("#view button.open", has_text="The power goes out").or_(e.p.locator("#view article button", has_text="The power goes out")).first.click(); e.p.get_by_role("button", name="Edit", exact=True).click(); expect(e.box("Switch to the battery")).to_be_visible()

def test_kept_while_looking_around(e):
    """The drawing is in the draft like everything else: another page and back, and the steps to undo are still there."""
    e.open(1); e.p.locator(".dw-stage").focus(); e.key("s"); e.name("First"); e.key("s"); e.name("Second"); e.p.locator("[data-page=overview]").click(); expect(e.p.locator("#bar")).to_contain_text("in draft"); e.p.evaluate("history.back()"); expect(e.box("Second")).to_be_visible()
    e.p.locator(".dw-tools").get_by_role("button", name="Undo").click(); e.p.locator(".dw-tools").get_by_role("button", name="Undo").click(); eq(e.words("The Wi-Fi is down"), "First")

def test_other_pages_keep_their_items(e):
    """A new item that was made on another page, and hangs on nothing yet, stays in the draft while somebody draws. So does a step that was made there and is taken off here."""
    e.open(1); e.p.evaluate("""async () => { const { schema: S } = await connector.model(), a = S.classId('Action'), up = S.relation('decomposes'); Draft.add({ classId: S.classId('Requirement'), number: 'SR.9', name: 'A loose requirement' }); const k = Draft.add({ classId: a, number: 'ACT.1.2.1', name: 'Made elsewhere' }); Draft.link(k, up.id, 103, up.back); }"""); e.p.reload(); e.p.wait_for_selector(".dw-stage svg"); expect(e.box("Made elsewhere")).to_be_visible()
    e.p.locator(".dw-stage").focus(); e.key("s"); e.name("Drawn here"); e.key("s"); e.name("A slip"); e.key("Delete"); e.box("Made elsewhere").locator(".body").first.click(); e.key("Delete")
    d = e.p.evaluate("Draft.data()"); eq(sorted(c["name"] for c in d["create"]), ["A loose requirement", "Drawn here", "Made elsewhere"]); eq(len(d["link"]), 1); eq(d["unlink"], []); e.p.get_by_role("button", name="Drop my drawing").click(); d = e.p.evaluate("Draft.data()"); eq(sorted(c["name"] for c in d["create"]), ["A loose requirement", "Made elsewhere"]); eq(len(d["link"]), 1)

def test_small_and_dark(e):
    """Every kind of drawing, and the window that starts one, fits a phone, a tablet and a laptop."""
    page = e.p.page
    try:
        for w, h in ((390, 844), (820, 1100), (1360, 860)):
            page.set_viewport_size({"width": w, "height": h}); page.emulate_media(color_scheme="dark" if w == 820 else "light")
            for n in range(5): e.open(n); eq(e.p.evaluate("[...document.querySelectorAll('html, #view, main')].every(n => n.scrollWidth <= n.clientWidth + 1)"), True, f"drawing {n} is too wide at {w}")
            page.screenshot(path=str(SHOTS / f"draw-{w}.png")); e.open(0); page.screenshot(path=str(SHOTS / f"action-{w}.png")); e.p.evaluate("window.app ?? 0"); e.p.get_by_role("button", name="All diagrams").click(); e.p.get_by_role("button", name="New diagram").click(); d = e.p.locator("dialog[open]"); eq(d.evaluate("n => n.scrollWidth <= n.clientWidth + 1"), True, f"the window is too wide at {w}"); page.wait_for_timeout(400); page.screenshot(path=str(SHOTS / f"new-{w}.png")); d.get_by_role("button", name="Cancel").click()
    finally: page.set_viewport_size({"width": 1600, "height": 980}); page.emulate_media(color_scheme="light")

def test_big(e):
    """60 steps with 30 inputs and outputs stay quick to change."""
    e.open(1); ms = e.p.evaluate("""() => { const M = DrawModel; let s = M.open(Practice.raws(), Practice.S, Practice.id('The Wi-Fi is down'), 'action').state, ids = []; for (let i = 0; i < 60; i++) { let id; [s, , id] = M.flow.add(s, { path: null, index: i }, { name: 'Step number ' + i }); ids.push(id); if (i % 2) { let io; [s, io] = M.add(s, 'Input/Output', { name: 'Thing ' + i }); s = M.link(M.link(s, 'out', io, ids[i - 1]), 'into', io, id); } } const t = performance.now(); DrawShapes.paint(s, DrawLayout.run(s)); return performance.now() - t; }"""); assert ms < 400, ms

def test_a_new_scenario_block(e):
    """On ACT.1 a new block is a scenario, with the label the other pages look for. A new context diagram gets the standard's name."""
    e.p.evaluate("location.search"); f = e.p.f; url = re.sub(r"[#&](view|item|type)=[^&#]*|#.*", "", f.url); e.p.fake.store.E[101]["diagrams"] = {}; f.goto(f"{url}&view=draw&item=101&type=action"); f.wait_for_selector(".dw-stage svg")
    e.p.locator(".dw-stage").focus(); e.key("s"); e.name("The night guard is away"); e.preview(); e.save(); new = next(x for x in e.p.fake.store.E.values() if x["name"] == "The night guard is away"); eq(new["number"], "ACT.1.4"); names = {x["id"]: x["name"] for x in e.p.fake.store.schema["labels"]}; print([names[l] for l in new["labelIds"]])
    e.p.get_by_role("button", name="All diagrams").click(); e.p.get_by_role("button", name="New diagram").click(); d = e.p.locator("dialog[open]"); d.get_by_label("What to draw").select_option(label="Context diagram"); expect(d.get_by_label("Name")).to_have_value(re.compile("^Context Diagram for")); d.get_by_role("button", name="Start drawing").click(); expect(e.p.locator(".dw-palette")).to_contain_text("Outside"); expect(e.p.locator("#bar")).to_contain_text("1 context diagram in draft")

def test_an_instructor_can_draw_too(e):
    """The instructor's view has every page from the start, and the same way to draw and to save."""
    e.p.get_by_label("View", exact=True).select_option(label="Instructor"); expect(e.p.locator("[data-page=review]")).to_be_visible(); e.p.locator("[data-page=diagrams]").click(); expect(e.p.locator("[data-page=diagrams]")).to_have_attribute("aria-current", "page")
    expect(e.p.locator(".dg-waits")).to_have_count(0); e.p.locator("#view button.open", has_text="A machine stops at night").first.click(); e.p.get_by_role("button", name="Edit", exact=True).click(); expect(e.box("Measure the vibration")).to_be_visible(); expect(e.p.locator("[data-page=diagrams]")).to_have_attribute("aria-current", "page")
    e.drop("Step", e.line("o::1"), "Look at the clock"); e.preview(); e.save(); assert "Look at the clock" in e.order("A machine stops at night"); e.p.get_by_role("button", name="All diagrams").click(); expect(e.p.get_by_role("heading", name="Diagrams", exact=True)).to_be_visible(); e.p.get_by_label("View", exact=True).select_option(label="Student")

def test_the_world_today_and_then_with_the_system(e):
    """The course draws the world twice. Today there is no system, and people pass things to each other. Then the system comes in, and the same people stand around it."""
    e.p.locator("[data-page=diagrams]").click()
    e.p.get_by_role("button", name="Draw: Context diagram").click(); d = e.p.locator("dialog[open]"); d.get_by_label("Diagram", exact=True).select_option(label="New context diagram"); d.get_by_label("Name").fill("Context Diagram for As-is Architecture"); d.get_by_role("button", name="Start drawing").click()
    eq(e.p.locator(".dw-palette button").all_inner_texts(), ["Person or thing", "Note"]); e.p.locator(".dw-stage").focus(); e.key("s"); e.name("Night guard"); e.p.locator(".dw-stage").focus(); e.key("Escape", "s"); e.name("Repair company"); e.p.get_by_role("button", name="Show the whole drawing").click(); e.pull("Night guard", "Repair company", "A phone call")
    g = e.preview(); has(g["New links"], "has EXT.4 Night guard inside it", "has EXT.5 Repair company inside it"); e.save(); e.p.reload(); e.p.wait_for_selector(".dw-stage svg"); expect(e.box("Night guard")).to_be_visible(); expect(e.p.locator(".dw-line").first).to_be_attached()
    names = {x["id"]: x["name"] for x in e.p.fake.store.schema["labels"]}; eq([names[l] for l in next(x for x in e.p.fake.store.E.values() if x["name"] == "Night guard")["labelIds"]], ["External System"])
    e.p.get_by_role("button", name="All diagrams").click(); e.p.get_by_role("button", name="Draw: Context diagram").click(); d.get_by_label("Diagram", exact=True).select_option(label="New context diagram"); d.get_by_label("Name").fill("Context Diagram for To-be Architecture"); d.get_by_role("button", name="Start drawing").click()
    e.p.locator(".dw-stage").focus(); e.key("s"); expect(e.box("AST.1 Machine alert system")).to_be_visible(); f = e.p.locator(".dw-known").get_by_role("combobox"); f.click(); f.fill("Night guard"); e.p.get_by_role("option", name="Night guard").first.click(); e.p.get_by_role("button", name="Show the whole drawing").click(); e.pull("Machine alert system", "Night guard", "An alert")
    g = e.preview(); assert "New items" in g and not any("AST" in x or "EXT" in x for x in g["New items"]), g["New items"]; has(g["New links"], "has AST.1 Machine alert system inside it"); assert not any("Night guard inside" in x for x in g["New links"]), g["New links"]; e.save()
