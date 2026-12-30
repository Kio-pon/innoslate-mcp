# Sign-in with a Habib email

Decides which view the dashboard opens in: student (`ab12345@st.habib.edu.pk`) or instructor (any address at `habib.edu.pk` or `sse.habib.edu.pk`). The server is online since 30 December 2026, but it sends nothing until it has a mail key (step 5). The normal build of the extension does not contain it.

**What it protects:** nothing but the choice of view. The dashboard's code runs on the person's own computer, so somebody determined can still open the instructor page. What anybody can change is decided by their Innoslate and Jira accounts.

**What it keeps:** a row under a keyed hash of the address while a code is open (15 minutes), and counters for an hour. No address, no list of accounts, no list of sign-ins. The mail service (Resend) does see the address and keeps its own log of sent mail.

## To switch it on
From this folder, with `wrangler` signed in. **Steps 1 to 4 are done.**

1. `wrangler d1 create innoslate-view-signin`, then put the ID it prints into `wrangler.toml`.
2. `wrangler d1 execute innoslate-view-signin --remote --file schema.sql`
3. `wrangler deploy`, and note the address it prints.
4. `openssl rand -hex 32 | wrangler secret put SIGNIN_SECRET`
5. In Resend, make a new key that may only send from zoosh.tech. Then `wrangler secret put MAIL_KEY` and paste it.
6. In `extension/jira.config.json` add `"signin": "<the address from step 3>"` and build the extension.
7. Publish the changed privacy page first. It has to say that an email address is used to sign in.
8. Sign in once with your own student address, and ask one instructor to try theirs.

To sign everybody out at once, set a new `SIGNIN_SECRET`.
