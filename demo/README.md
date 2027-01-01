# The demo

The dashboard's own pages, unchanged, on an invented project that lives in the browser tab. Guides play on it: a pointer goes to the place, a ring marks it, a line says why, and the button is really pressed.

    python demo/build.py                          # builds build/demo
    python -m http.server -d build/demo 8000      # then open http://127.0.0.1:8000

It is plain files and works from any folder of any web server. It does not open as a `file://` page, because the browser keeps files apart there.

| File | What it is |
|---|---|
| `project.py` | The practice project, made from the sample of the tests. Add what a guide needs here. Keep it invented |
| `standin.js` | Answers for Innoslate and Jira |
| `screens.js`, `screens.css` | Two simple screens of Innoslate, a test and a part's diagram, so a guide can save there and come back. Anything else in Innoslate is only named |
| `player.js`, `player.css`, `index.html` | The panel, the pointer and the ring |
| `guides/*.js` | The guides, one file for each page of the dashboard. The build finds new files by itself |

## Write a guide

```js
Demo.guide({
  id: 'needs-first',                       // never used twice
  page: 'User needs',                      // a heading of the list: one of PARTS in player.js
  title: 'Write a user need',              // reads on from "How do I..."
  why: 'Everything later links back to a need.',   // 1 or 2 sentences
  start: {},                               // { page: 'diagrams', params: { item: 'ACT.1.1', type: 'LML_ACTION' }, as: 'instructor' }. Empty: Home, as a student
  steps: [
    { do: 'click', at: '[data-page=needs]', say: 'Open User needs.' },
    { do: 'type', at: { role: 'textbox', name: 'What do they need?' }, text: 'The operator can report a false alert.', say: 'Write what the person can do.' },
  ],
  ends: 'It stays a draft until you save it.',   // one sentence, or leave it out
});
```

`do`

- `click`: a button, a link, a tick box.
- `type`: puts `text` in the field and replaces what was there. A new line is `\n`.
- `pick`: chooses `option` in a list. Use the words, or a pattern such as `/^UN\.2 /` when the words depend on what somebody typed before.
- `look`: only points. The words beside the ring are `call`.

`at`

- `{ role, name }`: what a screen reader calls it. Roles: button, link, textbox, select, checkbox, radio, heading, option, window, region. The name is the whole name, or a pattern.
- Add `in` (another `at`) to search inside something, `nth: 0` when several are meant to fit.
- A CSS selector such as `'#save'` or `'[data-page=needs]'` when there is no good name, or `{ css: '.open', name: /Send the alert/ }` for both.
- With a window open, only that window is searched. Exactly one place has to fit, otherwise the step fails and says what it found.
- Name a place so that it still fits when somebody types other words than yours in "Let me try".

The words beside the ring come from the name of the place. Give `call` when that name is not what a person sees, such as `call: '+'`.

`say` is one short sentence: what to do. Add a reason only where the choice is not obvious. Leave out reassurance and anything the page already shows. Use the words that are on the page.

Each guide starts with the project as it was at first, so it may not count on another guide. On a phone the list of pages is behind a button, and the player opens it by itself.

## Check it

    pytest tests/test_practice.py -k "guide and needs"

This plays each guide to its end, at the size of a laptop and of a phone. A place that is not found fails with the guide and the step.

## For a script that takes pictures

```python
steps = await page.evaluate("id => Demo.open(id, { bare: true })", "needs-first")   # bare: only the dashboard, without the panel
while place := await page.evaluate("Demo.place()"):   # n, do, say, call, first, x, y, width, height. Nothing is pressed yet
    await page.screenshot(path=f"{place['n']}.png")
    await page.evaluate("Demo.next()")
```

`Demo.guides` is the list, in the order of the panel. `first` is true when the place is the button that opens the list of pages, which comes before the step itself on a phone. The step is then done in the same `next()`.
