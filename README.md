# innoslate-mcp

An MCP server that lets an AI assistant (Claude Code, Antigravity, Cursor, Claude Desktop, or any other MCP client) read and fill an [Innoslate](https://cloud.innoslate.com) project for you.

You log in to Innoslate in a browser window the server opens. You give the assistant your documents (PDF, DOCX, XLSX, slides, meeting transcripts) and the instructor's guide. The assistant surveys the project first, works out where each piece belongs and how it should be numbered, shows you the plan, and writes it only after you say yes.

It works on the free tier. Innoslate refuses API keys there, so every call goes through your own logged-in browser session, the same way the Innoslate web app makes them.

## What it does

**Login.** It opens Chromium on your project and you log in normally, SSO included. If you saved a username and password with `innoslate-mcp setup`, it types them for you. The assistant never sees the password, and no tool accepts one as an argument.

**First-run survey.** `innoslate_initialize` reads every entity, the schema, review comments and members, then writes two files the assistant reads before it touches anything. `PROJECT_MAP.md` has the documents with their full trees, diagrams, numbering in use, who made what, reviewer comments and things that look broken. `NOMENCLATURE.md` has the numbering per document, the numbers your guide PDFs ask for, and where the two clash.

**Reading.** Search, one entity in full, a document as a tree, comments, the schema. Local files: PDF, DOCX (tables kept), XLSX, PPTX, CSV, JSON, Markdown, VTT/SRT transcripts.

**Writing.** `innoslate_apply` takes a plain JSON plan (documents, items, labels, attributes, trace links) and saves it in one request. The first call is always a dry run. The real write needs the token that dry run returned, so nothing is written without a dry run of the exact same plan. After saving, it reads every entity back and checks it.

**Requirement checks.** A local linter catches "should", vague words, two requirements in one sentence, unsourced numbers and duplicates. `innoslate_quality_check` runs Innoslate's own Quality Check and returns each score.

**Files and reports.** It uploads evidence files to an Artifact's File property and downloads reports such as "Basic Document Output (DOCX)" or "RTM Output (XLSX)".

It has no delete tool (delete in the Innoslate UI), it does not guess your project URL, and it does not write without a dry run.

## Install

You need Python 3.10 or newer. The commands are the same on Windows, macOS and Linux unless marked.

### 1. Install the package

With [pipx](https://pipx.pypa.io), which keeps it in its own environment:

```bash
pipx install git+https://github.com/Kio-pon/innoslate-mcp
```

Or with [uv](https://docs.astral.sh/uv/):

```bash
uv tool install git+https://github.com/Kio-pon/innoslate-mcp
```

Or with plain pip in a virtual environment:

```bash
python -m venv .venv
# Windows:      .venv\Scripts\activate
# macOS/Linux:  source .venv/bin/activate
pip install git+https://github.com/Kio-pon/innoslate-mcp
```

### 2. Run setup once

```bash
innoslate-mcp setup
```

This downloads Chromium for Playwright (about 150 MB, once). It then asks whether to save your Innoslate login. Say no if you sign in with Google or Microsoft, because you will do that in the browser window. If you say yes, the password is typed hidden and stored in `~/.innoslate-mcp/.env`, readable only by you.

Check the install:

```bash
innoslate-mcp doctor
```

### 3. Add it to your AI client

If your client does not inherit your shell's PATH, it needs the full path of the `innoslate-mcp` command. Find it with `which innoslate-mcp` (macOS/Linux) or `where innoslate-mcp` (Windows).

Claude Code:

```bash
claude mcp add innoslate -- innoslate-mcp
```

Cursor uses `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project). In Antigravity, open the MCP servers settings and edit the raw config (`mcp_config.json`). In Claude Desktop, go to Settings, Developer, Edit Config (`claude_desktop_config.json`). All three take the same block:

```json
{
  "mcpServers": {
    "innoslate": {
      "command": "innoslate-mcp"
    }
  }
}
```

On Windows a pipx install usually puts the command at `C:\Users\<you>\.local\bin\innoslate-mcp.exe`. In JSON, write the backslashes twice: `"C:\\Users\\<you>\\.local\\bin\\innoslate-mcp.exe"`.

Restart the client after changing its config.

## First run

Open your project in Innoslate and copy the address bar. It looks like `https://cloud.innoslate.com/<org>/p/<projectId>/dashboard`. Then tell the assistant something like:

> Use the innoslate tools. My project is https://cloud.innoslate.com/myorg/p/1234/dashboard. The guides are in ~/Downloads/SEPM guides and my documents are in ~/Documents/D2. Log in, survey the project, read the guides and my documents, then tell me what goes where before writing anything.

Clients that support MCP prompts also have a `setup_innoslate_project` prompt that asks for the same three things.

The assistant then:

1. calls `innoslate_login`, and a browser window opens. Log in there.
2. calls `innoslate_initialize` with your guides folder, then reads `PROJECT_MAP.md` and `NOMENCLATURE.md`.
3. reads your documents and proposes a plan: which document, which numbers, which trace links.
4. runs `innoslate_apply` as a dry run and shows you the summary and warnings.
5. writes it after your yes, and reports the read-back check.

Keep the browser window open while you work. The Innoslate login is a session cookie, so closing the window logs you out and the assistant will ask you to log in again.

## Tools

| Tool | What it does |
|---|---|
| `innoslate_get_started` | The workflow the assistant follows, and the login state |
| `innoslate_login` | Opens the browser on your project and waits for the login |
| `innoslate_status` | Browser running, project, login still valid |
| `innoslate_initialize` | Surveys the project and guides, writes the map and nomenclature |
| `innoslate_read_workspace` | Reads the map, nomenclature, guide text or the write log |
| `innoslate_schema` | Classes, relations with inverses, labels, properties |
| `innoslate_find` | Search by text, class, label, number, number prefix or document |
| `innoslate_get` | One entity in full; a number returns every entity that uses it |
| `innoslate_document_tree` | Everything in a document, in order, with trace links |
| `innoslate_comments` | Review comments and the entity each is on |
| `list_local_files`, `read_local_file` | Your documents as text, in pages |
| `innoslate_lint_requirements` | Wording check for requirements, local and instant |
| `innoslate_apply` | Create or update entities and relations from a plan |
| `innoslate_update` | Change one entity by id |
| `innoslate_attach_file` | Upload a file into an entity's File property |
| `innoslate_quality_check` | Innoslate's Quality Check on a requirements document |
| `innoslate_report` | Download a document report (DOCX, XLSX) |

### The plan format

```json
{
  "entities": [
    {"key": "sr", "class": "Artifact", "number": "SR.1", "name": "Stakeholder Requirements",
     "labels": ["Requirements Document"], "description": "Derived from UN.1."},
    {"key": "r1", "class": "Requirement", "number": "SR.1.1", "name": "Alert list",
     "description": "The system shall list every open alert.",
     "labels": ["Functional Requirement"], "attributes": {"Rationale": "UN.1.2"},
     "document": "sr",
     "relations": {"traced from": [{"number": "UN.1.2", "document": "UN.1"}]}}
  ]
}
```

Class, label, relation and property names are looked up in your project's schema, and a typo comes back with the closest valid name. A reference is a plan `key`, an entity id, or a number together with the document it lives in. Innoslate lets numbers repeat, and a copied reference project often reuses `UN.1` and `SR.1`, so a bare number that more than one entity uses is refused with the list of matches. Existing items are matched by number inside their document only, and they change only with `"update_existing": true`. Every relation is written on both sides in the same save, which Innoslate requires. `examples/` has a longer plan.

## Where things are stored

Everything lives in `~/.innoslate-mcp/` (set `INNOSLATE_MCP_HOME` to move it):

```
.env                   your saved login, if you chose to save one
browser-profile/       the Chromium profile the server uses
<org>-<projectId>/     PROJECT_MAP.md, NOMENCLATURE.md, snapshot.json,
                       guides/*.txt, reports/, audit.log (one line per write)
```

None of it leaves your machine except the calls to your own Innoslate server.

## Settings

Set these in the environment or in `~/.innoslate-mcp/.env`:

| Variable | Default | Meaning |
|---|---|---|
| `INNOSLATE_USERNAME`, `INNOSLATE_PASSWORD` | unset | Typed into the login form for you |
| `INNOSLATE_CDP_URL` | unset | Attach to a Chromium you started with `--remote-debugging-port`, e.g. `http://localhost:9222`, instead of launching one |
| `INNOSLATE_HEADLESS` | `0` | `1` hides the browser. Only useful with saved credentials |
| `INNOSLATE_PROFILE_DIR` | `~/.innoslate-mcp/browser-profile` | Chromium profile folder |
| `INNOSLATE_MAX_UPLOAD_MB` | `25` | Largest file `innoslate_attach_file` sends |
| `INNOSLATE_LOG_LEVEL` | `WARNING` | Server log level, written to stderr |

## Limits

- The API routes and the report and Quality Check clicks were worked out on cloud.innoslate.com in October 2026. A self-hosted Innoslate on another version may differ. If Innoslate renames a menu entry, `innoslate_report` lists the reports it can see so you can pass the right name.
- Reports that ask for options in their dialog (a relation, a column set) are created with Innoslate's defaults.
- Diagrams are read as decomposition trees. The server does not draw diagram layouts. Create the diagram in the UI and let the assistant fill its entities and links.
- Scanned PDFs have no text layer. `read_local_file` says so, and you need an OCR'd copy.

## Troubleshooting

- `innoslate_login` times out: finish logging in in the window, then ask the assistant to call it again. With saved credentials, "typed but did not work" means the password is wrong or the site asked for more (2FA, SSO).
- "The login has expired": the browser window was closed or the session timed out. Call `innoslate_login` again.
- Chromium missing: run `innoslate-mcp setup`, or `python -m playwright install chromium` in the same environment.
- Linux without a desktop: save credentials and set `INNOSLATE_HEADLESS=1`.
- A write refused with "one-way relationship": open an issue with the plan. The server always sends both sides, so this is a bug.

## Guided page (demo)

A local web page for writing Stakeholder Requirements without an AI client. You type user needs and requirements into a form, and the page numbers them, links each requirement to its need and points out wording to fix. It shows a preview before it saves anything into your Innoslate project. You can also download the list as a Word file.

```bash
innoslate-demo --practice   # built-in practice copy, nothing reaches Innoslate (needs the full repository)
innoslate-demo              # your real project: a browser window opens and you log in there
```

The page opens at `http://127.0.0.1:8790/` and only your own computer can reach it. You log in on Innoslate's own page. Use a blank test project the first time.

## Browser extension (demo)

A "Project overview" button in Innoslate's top bar opens a page over the project you are in. It uses the login you already have, so there is no Python, no second login and no server. It covers a whole student project, from the first user need to validation:

- The first time, a welcome page says what is where and asks you to pick your Jira project. It shows once in each browser. Help can show it again.
- Pages open one by one. A page of the path is closed as long as nothing comes before it, and says what opens it: stakeholder requirements open with the first user need, a check opens with the first requirement. A page with an item in it is always open, so nothing that exists is hidden, and a file can be uploaded to a closed page too. "Show all pages" opens everything in this browser. An instructor always sees every page. The rules are in `extension/overview/flow.js`.
- Home shows how far the project is at each stage, then what to do next: at most three steps, in the order of the lectures, from the same findings as Missing links. Each stage page says what is missing on it, from the same list. Below that is the next gate, with how much of it is ready.
- What to hand in lists the course deliverables gate by gate and what is still missing from each.
- Check the project has three tabs. What to fix finds mistakes: empty items, unclear wording, failed tests, and numbers or names that clash, with a free number or a better name for each. A finding can be left as it is. A Must fix asks why, and the top of the page keeps saying how many were left, with the reasons and a button that brings each one back. This is kept in the browser, so nobody else sees it, except in the downloaded copy. Missing links shows, for each kind of item, what nobody has linked yet and by which gate it is due, with a button that closes the gap. Documents has one line for each document of the course: is it there, does it pass Innoslate's own quality check, and has somebody said that it is right. There is no place to save that last answer yet, so it always says "Not checked yet".
- Settings holds what one project does differently from the standard: other prefixes, other names for labels, form lines that are not asked, the gate or the severity of a check, checks that are off, and checks of its own. An instructor changes them and students can read them. They are the text of one document in the Innoslate project, "Silsila settings", so they hold for everyone in it. A check of its own looks at each item, or counts: fewer or more than a number, in the project or in one document. It can be due at a gate. The settings can be saved as a file and loaded: each line of the file is shown with what it finds now, and can be edited or left out before it goes into the draft. The file starts with a guide that lists the words each field can have, so an AI can write a check into it. The extension sends nothing to an AI, and loading skips the guide. They can also be written to other projects after a look at what would change there. Renaming a label needs an owner of the project, because Innoslate asks for the right to change the schema. A new prefix is for new items: the ones that are there keep their number.
- New items get the numbers, labels and links of version 1.1 of the course's artifacts and relationships standard, such as `ACT.1.n` for a scenario, `SUBSYS.1.n` for a subsystem requirement, and a group of the test plan for a test. A project that began with other numbers goes on with those, and older links are still read. A number is given once, also after its item is deleted.
- One page for each stage: user needs, stakeholder requirements, system requirements, functions, parts, subsystem requirements, verification plan, tests and validation, plus evidence and scenarios. Each item stands beside the ones it comes from, with a line between them. Write new ones there, one at a time or by pasting a list.
- Every kind has a Word and an Excel template. Fill one in and upload it: the page shows what it read and what each row links to, and adds nothing until you confirm. A list you downloaded can be edited and uploaded again: rows that did not change are left out, new ones are added, and for a changed one it asks whether to change the item or add a new one. An upload never deletes.
- One source can fill several documents. Upload a recording or transcript, write down the sentences that matter, and put the user needs from them in one document or in more. You pick the document, or the group of the test plan, and the number and the link follow from it. Until you pick, a check goes with the checks of its level and a subsystem requirement with the subsystem requirements.
- A new Innoslate project has no document type for notes. The first notes document you save adds the "Notes Document" label to the project, so nobody has to make it in the Schema Editor. The save window says so before you save, and an account that may not change the schema is told who can. That account can still save everything that does not need the label. The notes, and the links to them, stay in the draft until the label is there.
- Comments can have a person and a date. The words stay in Innoslate, and the person and the date are on a Jira ticket that is made with the comment. The Comments page shows what is open and what is late. The date is also a line in the comment, `To do by 4 January 2027`, for whoever has no Jira. That line is a copy: with Jira connected you see Jira's date, and when the two differ a button updates the comment. Without Jira a comment can still have a date.
- The Review page is where an instructor, a coach or an assistant manager starts. It starts with one line that counts what needs them, each part a link to its list. Below that are the comments that came back, the team's Jira tickets for questions and risks (late, without an owner, without a date, different from Jira, changed since the last look), who has what, and what changed in each document. Documents without changes since the last look are folded away. One press comments on the item of a ticket, for its owner and with a date. Students can open every other page an instructor can.
- The Jira page opens on the tickets of whoever is signed in, late ones first. Home shows the first three, one line each.
- A copy of the extension without Jira has a switch in the bar at the top. It opens the dashboard for a student or for an instructor.
- Lists, tables, diagrams, single documents and hand-in items download as Word, PDF, Excel or CSV, with where each item comes from and where it goes. The PDF and Word copies explain themselves to a reader who has never used Innoslate. For a gate, the parts you tick go in one file.
- How it links has three tabs. Story shows every need as one line and marks where it stops. The traceability matrix links two stages when you click a cell. In numbers counts what is covered.
- Weight and cost, a tab of Parts, has one table for the weight and the cost of every part. It adds them up for each assembly and the whole product and compares them with the limits in the technical measures. A part without a value makes the total say "at least". A weight is saved in Innoslate as a Characteristic of the part, a cost as a Cost. How many of a part there are is saved on its link to the assembly, so one part can be there 2 times in one and 4 times in another. The own cost of an assembly is only added to its parts when you tick that.
- Diagrams shows the pictures Innoslate keeps and draws a diagram from the links where there is none.
- Trade studies (Pugh matrix and weighted scores, and studies written in Innoslate), risks and open questions.
- Files to upload, a project report, and a list of every item of any class.

Changes stay on your computer until you press "Preview and save". After a save, every item is read back from Innoslate and compared with what you wrote.

The search at the top finds items and pages. It opens with Ctrl+K.

A project that holds the work of several teams can be shown one part at a time. Pick the part at the top of the list of pages.

Some things are left to Innoslate: deleting items, making baselines, ReqIF reports and charts. The page "Innoslate screens" says where each one is and opens it, with a thin bar on top that brings you back. "Simulate" on an action diagram opens Innoslate's own simulators the same way, after a look at the steps that have no duration yet.

```bash
python extension/build.py   # writes extension/dist
```

In Chrome, Edge or Brave open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `extension/dist`. After an update, press the reload arrow on the extension there, then reload any Innoslate tab that was already open. Use a blank test project the first time.

On a Mac the steps for Chrome, Edge and Brave are the same. Unzip the folder and keep it somewhere it can stay, because the browser reads it from there each time it starts. Safari is not supported.

### Firefox

```bash
python extension/build.py --firefox   # writes build/innoslate-overview-firefox
```

Open `about:debugging#/runtime/this-firefox`, choose "Load Temporary Add-on" and pick `manifest.json` in that folder. Firefox forgets it when it closes. To stay installed, Mozilla has to sign it: make an account at [addons.mozilla.org](https://addons.mozilla.org/developers/), choose "On your own", and upload the folder as a zip. Firefox 140 or newer is needed.

Jira is off in the Firefox version until it has its own Atlassian app, because Atlassian takes one callback URL per app. Repeat the three Jira steps below with these differences:

- The callback URL is `https://7a3a0ceabf374d07d73eed740b246704e17473ad.extensions.allizom.org/jira`.
- The client ID goes into `jira-connect/wrangler.firefox.toml` and `extension/jira.config.firefox.json`.
- Both `wrangler` commands end with `-c wrangler.firefox.toml`.

`tests/firefox_check.py` runs the extension in a real Firefox, and GitHub does so on every push.

The code is in `extension/overview/`: `chain.js` has the stages and links of the standard as the pages use them (the numbers, labels, forms, links and checks themselves are in `extension/standard.json`), `settings.js` reads and writes what a project has differently, `shapes.js` has the shapes of a check that is one row (no link, an empty field, a word, more than one link) and of one that counts, `flow.js` decides which pages are open, `graph.js` works out what is covered, `draft.js` holds unsaved changes, `kit.js` has the shared form and save window, `naming.js` has the rules for numbers and names, `office.js` reads and writes files, and `pages/` has one file for each page. Of those, `homes.js` is no page: it decides which document or test group a new item goes in, for the form, the paste window and the upload. The icons are from Lucide. The libraries and fonts in `extension/vendor/` come with their licences.

## Jira

The extension can make a Jira ticket for an open question, a risk or a comment and link the two both ways. The ticket's address goes on the first line of the item in Innoslate, or on the last line of the comment, and the address in Innoslate goes on the ticket. The Jira page lists every ticket, the late ones first, and the items that have none yet. Each student connects their own Jira account once, on the "Jira" page. Without the set-up below, that page says Jira is not set up and everything else works as before.

One person sets it up, once:

1. In the [Atlassian developer console](https://developer.atlassian.com/console/myapps/) choose Create, then OAuth 2.0 integration. The resource-level grant type is enough: a student then allows only the Jira site they pick.
   - Permissions: add the Jira API, then under Configure add `read:jira-work`, `write:jira-work` and `read:jira-user`. The extension also asks for `offline_access`, which is not in that list.
   - Authorization: next to OAuth 2.0 (3LO) choose Configure and set the callback URL to `https://fhcihnaedklnciajedmokaajogbmamjn.chromiumapp.org/jira`.
   - Distribution: turn on sharing, or only you can connect. Atlassian warns people that it has not reviewed the app.
   - Settings: the client ID and the secret are here.
2. Atlassian wants the app's secret for every sign-in, and a secret cannot be kept in an extension. `jira-connect/` is a small Cloudflare Worker that holds it. It stores and logs nothing, and refuses requests from other web pages and extensions. Put the client ID in `JIRA_CLIENT_ID` in `jira-connect/wrangler.toml`. In that folder run `npx wrangler deploy`, then `npx wrangler secret put JIRA_CLIENT_SECRET`, which asks for the secret. Never write the secret in a file.
3. Put the client ID in `clientId` and the Worker's address (`https://innoslate-jira-connect.<your subdomain>.workers.dev`) in `server`, both in `extension/jira.config.json`. Run `python extension/build.py` and reload the extension.

The `key` in `extension/manifest.json` gives every copy of the extension the same ID, which the callback address and the Worker depend on. Drafts are kept per ID, so save any open draft before updating from a copy without the key.

Jira can make a ticket and its answer can still get lost. The extension then looks for the ticket before it makes another, and asks the student when it cannot be sure. Two people who make a ticket for the same item in the same second can still end up with two. The page then says which one to close.

## Student or instructor

The dashboard opens after signing in with Jira. Which view it is, is decided in one place, `decide()` in `extension/overview/pages/review.js`:

| Address of the Jira account | Role in the open Innoslate project | View |
| :--- | :--- | :--- |
| Any at `habib.edu.pk` or `sse.habib.edu.pk` | Any | Review |
| Two letters and five digits at `st.habib.edu.pk` | Reviewer | Review |
| The same | Owner, and somebody else there is a Collaborator | Review |
| The same | Anything else, or Innoslate does not say | Student |
| Any other, or hidden | Any | Student, with a line that says why |

A student's view therefore follows the project that is open: the same person can coach one team and be a student in another. The role is looked up by its name, read each time the dashboard opens, and not saved. The address stays in the background part of the extension and is never saved. The browser keeps the word "student", "instructor", "other" or "hidden" until they sign out. The days on which a reviewer looked at something carry a random mark of the sign-in they were made in. The mark says nothing about the person. Those days go when somebody signs out, or signs in after a sign-in that ended while the dashboard was closed. When somebody else signs in while it is open, what the first one had typed goes too. It is only a view: what somebody can change is decided by their Innoslate and Jira accounts. A build without a Jira client ID has a switch instead.

`view-signin/` is a small server for signing in with a code by email. Nothing uses it any more.

## Development

```bash
git clone https://github.com/Kio-pon/innoslate-mcp
cd innoslate-mcp
pip install -e ".[test]"
python -m playwright install chromium
pytest
```

The tests never touch a real Innoslate project. `tests/fake_innoslate.py` is a local stand-in that copies the behaviour the server depends on: the session-cookie login, 401 without it, search paging, the one-way relation rejection, uploads, and the Reports and Quality Check UI. `tests/fake_jira.py` does the same for Jira. The suite drives real headless Chromium against them and runs the whole workflow through an MCP client over stdio. Start the fake by hand with `python tests/fake_innoslate.py 8765`.

The two small servers have tests of their own: `node tests/test_jira_worker.mjs` and `node tests/test_view_signin.mjs`. `tests/test_jira_audit.py` and `tests/test_older_audit.py` are run as scripts. They walk through the pages and leave pictures in `build/audit-pictures`, or in the folder named by `AUDIT_PICTURES`.

## License

MIT
