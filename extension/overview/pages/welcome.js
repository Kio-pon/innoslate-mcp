// What somebody sees before the dashboard: signing in with Jira. And the first time: what is where, and which Jira project the team has. Once in each browser. Help shows it again.
(() => {
const { el, plainBtn } = window.OverviewUI;
const { icon, pageHead } = window.Kit;
const KEPT = 'dashboard-welcome', REMIND = 'dashboard-jira-reminder', WEEK = 7 * 86400000;
const read = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* a private window asks again */ } };
/* Whoever used the dashboard before this page existed has something kept here already. They are only asked about Jira. */
const known = (() => { try { return Object.keys(localStorage).some(k => k !== 'dashboard-role'); } catch { return false; } })();
const jira = app => window.Jira.stateOf(app).status, lacksJira = app => { const now = jira(app); return !!now?.ready && !(now.connected && now.use); };

const Welcome = {
  /* Whether the dashboard should open here. */
  due(app) { if (read(KEPT)) return false; if (known && !lacksJira(app)) { keep(KEPT, 'seen'); return false; } app.state.welcome = { step: known ? 'jira' : 'how' }; return true; },
  /* Going anywhere else ends it. */
  end(app) { if (!app.state.welcome) return; delete app.state.welcome; keep(KEPT, 'seen'); },
  /* The page in front of the dashboard. done: goes on to it. */
  gate(host, done) {
    const { View, Jira } = window, over = View.ended, say = el('p', { attrs: { role: 'status' } }), acts = el('div', { className: 'row-acts' }), go = el('button', { type: 'button', className: 'main', id: 'gate-in', textContent: 'Sign in with Jira' });
    const past = plainBtn('Open it without Jira this time', () => { View.goWithout(); done(); });
    go.onclick = async () => {
      go.disabled = true; say.className = 'quiet'; say.textContent = 'Finish signing in to Jira in the window that opened.';
      try { await Jira.ask('connect'); await View.check(); await Jira.ask('me').then(me => View.learn(me.role), () => {}); done(); }
      catch (e) { say.className = 'bad'; say.textContent = connector.saying(e, 'Something went wrong while signing in. Try again.'); acts.append(past); go.disabled = false; go.focus(); }
    };
    acts.replaceChildren(go);
    host.replaceChildren(el('h1', { textContent: over ? 'Sign in with Jira again' : 'Sign in with Jira to open your project', tabIndex: -1 }),
      el('p', { textContent: over ? `Your sign-in ended on ${window.Kit.day(over)}. Atlassian does this after 90 days without use, when your password changes, or when access was removed. Nothing is lost.` : 'Your project is in Innoslate, and who does what by when is in Jira. This dashboard shows both.' }),
      el('p', { textContent: 'Use the Jira account with your Habib address. The address decides whether the student or the instructor dashboard opens.' }), acts, say,
      el('p', { className: 'small quiet', textContent: 'You sign in on Atlassian\'s own page, so this extension never sees your password. You stay signed in on this computer.' }));
    host.querySelector('h1').focus();
  },
  /* One line on Home for whoever works without Jira. "Not now" is good for a week. */
  reminder(app) {
    if (!lacksJira(app) || Date.now() < Number(read(REMIND))) return null;
    const now = jira(app);
    return el('div', { className: 'panel jira-trouble', id: 'jira-reminder' }, el('p', { textContent: now.connected ? 'Pick your team\'s Jira project. Until then you cannot see who fixes a comment, or by when.' : 'You are not signed in to Jira. Until then you cannot see who fixes a comment, or by when.' }),
      el('div', { className: 'row-acts' }, el('button', { type: 'button', textContent: now.connected ? 'Pick a Jira project' : 'Sign in with Jira', onclick: () => app.go('jira') }), plainBtn('Not now', () => { later(); app.refresh(); app.announce('This comes back in a week.'); })));
  },
};
const later = () => keep(REMIND, String(Date.now() + WEEK));
const leave = app => { Welcome.end(app); app.go(window.View.home()); };
const next = (app, step) => { if (step === 'jira' && !lacksJira(app)) return leave(app); app.state.welcome.step = step; app.go('welcome'); };

const facts = app => [
  ['needs', 'The list on the left is your project', Object.values(app.has).some(Boolean) ? 'Everything your team has made is already there. Grey steps open as you go.' : 'Two steps are open now. The grey ones open as you go.'],
  window.View.get() === 'instructor' ? ['overview', 'Review shows what needs you', 'Comments that came back, what is late, and what changed since you last looked.'] : ['overview', 'Home tells you what to do next', 'Come back to it whenever you are not sure.'],
  ['save', 'Nothing is saved until you say so', 'Your changes wait on this computer until you press "Preview and save". After that your team sees them in Innoslate.'],
];
function how(app) {
  const pick = (role, words, main) => el('button', { type: 'button', className: main ? 'main' : '', textContent: words, onclick: () => { window.View.set(role); next(app, 'jira'); } }), start = () => el('button', { type: 'button', className: 'main', id: 'welcome-start', textContent: jira(app)?.use ? 'Start' : 'Next: pick your Jira project', onclick: () => next(app, 'jira') });
  return [pageHead('Welcome to your project dashboard', 'It takes your project from what people need to proof that it works, one step at a time. Everything is kept in Innoslate.'),
    el('section', { className: 'panel' }, el('ul', { className: 'welcome-facts' }, ...facts(app).map(([pic, name, words]) => el('li', {}, icon(pic), el('div', {}, el('h2', { textContent: name }), el('p', { textContent: words })))))),
    window.View.byJira ? el('div', {}, start()) : el('section', { className: 'panel', attrs: { 'aria-labelledby': 'wl-h' } }, el('h2', { id: 'wl-h', textContent: 'How will you use it?' }),
      el('p', { className: 'quiet', textContent: 'Students start with what to do next. Instructors start with what changed. You can switch at the top left.' }),
      el('div', { className: 'welcome-acts' }, pick('student', 'I am a student', true), pick('instructor', 'I am an instructor')))];
}
function withJira(app) {
  window.Kit.on('jira');
  const head = jira(app).connected ? pageHead('Pick your team\'s Jira project', 'New tickets go there, and the names and dates on comments come from there.') : pageHead('Sign in with Jira', 'Jira keeps who does what, and by when.'), box = el('div', {});
  if (!lacksJira(app)) return [head, el('section', { className: 'panel' }, el('h2', { textContent: 'Jira is connected' }), el('p', { textContent: `Tickets go to ${jira(app).use.project.name}.` }), el('div', {}, el('button', { type: 'button', className: 'main', id: 'welcome-done', textContent: 'Start', onclick: () => leave(app) })))];
  window.Views.jira(box, app, { part: true });
  return [head, box, el('div', {}, plainBtn('Not now', () => { later(); leave(app); }), el('span', { className: 'small quiet', textContent: ' You can do this any time on the Jira page.' }))];
}
window.Welcome = Welcome;
window.Views = Object.assign(window.Views ?? {}, { welcome(host, app) { const st = app.state.welcome ??= { step: 'how' }; host.append(...(st.step === 'jira' && jira(app)?.ready ? withJira : how)(app)); } });
})();
