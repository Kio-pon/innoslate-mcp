// Jira, in the background of the extension. The sign-in and its tokens stay here: no page ever sees them.
// A page can ask only for the operations in JOBS. There is no way to send Jira anything else through this file.
// JIRA = { clientId, server, auth, api } is put in front of this file by build.py, from jira.config.json.
(() => {
const SCOPES = 'read:jira-work write:jira-work read:jira-user offline_access';
const TOKENS = 'jira-tokens', ENDED = 'jira-ended', PERSON = 'jira-person', USE = 'jira-use:', TRY = 'jira-try:', WAIT = 25000;
const box = chrome.storage.local;
box.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });   // the script inside Innoslate's own page cannot read it

/* An error written for the student. gone: the sign-in is over, so the page offers to connect again. unsure: Jira may have done it, although no answer came. */
const told = (message, more) => Object.assign(new Error(message), { told: true }, more);
const AGAIN = () => told('Your Jira sign-in has ended. Sign in again on the Jira page.', { gone: true });
const ready = () => !!(JIRA.clientId && JIRA.server);
const load = async key => (await box.get(key))[key] ?? null;

/* write: it changes something in Jira, so an answer that never comes leaves it open whether the change was made. */
async function ask(url, { method = 'GET', body, headers, write } = {}) {
  let r;
  try { r = await fetch(url, { method, headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }), ...headers }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(WAIT) }); }
  catch { throw told(write ? 'Jira did not answer, so this may or may not have gone through.' : 'Jira did not answer. Check your internet connection, then try again.', { unsure: !!write }); }
  let data = null;
  try { data = JSON.parse(await r.text()); } catch { /* an empty answer, or not JSON */ }
  return { status: r.status, data, wait: Number(r.headers.get('Retry-After')) || 0 };
}

/* ---------- signing in ---------- */
async function keep(answer, old = {}) {
  if (!answer?.access_token) throw told('Jira did not finish the sign-in. Try again.');
  const refresh = answer.refresh_token ?? old.refresh;
  if (!refresh) throw told('Jira gave a sign-in that ends after an hour, so it was not kept. Try again. If this comes back, tell whoever set up Jira for this extension.');
  const t = { ...old, access: answer.access_token, refresh, until: Date.now() + (Number(answer.expires_in) || 3600) * 1000 };
  await box.set({ [TOKENS]: t }); await box.remove(ENDED);
  return t;
}
async function connect() {
  if (!ready()) throw told('Jira is not set up in this copy of the extension yet.');
  const redirect = chrome.identity.getRedirectURL('jira'), state = crypto.randomUUID();
  const url = `${JIRA.auth}/authorize?${new URLSearchParams({ audience: 'api.atlassian.com', client_id: JIRA.clientId, scope: SCOPES, redirect_uri: redirect, state, response_type: 'code', prompt: 'consent' })}`;
  let back;
  try { back = await chrome.identity.launchWebAuthFlow({ url, interactive: true }); }
  catch (e) { throw told(/could not be loaded/i.test(e?.message) ? 'The Jira sign-in page could not be opened. Check your internet connection, then try again.' : 'The Jira sign-in window was closed before it finished.'); }
  const q = new URL(back).searchParams;
  if (q.get('state') !== state) throw told('That sign-in did not come from this window. Try again.');
  if (q.get('error') || !q.get('code')) throw told(q.get('error') === 'access_denied' ? 'Jira was not connected because access was not allowed.' : 'Jira did not finish the sign-in. Try again.');
  const r = await ask(`${JIRA.server}/token`, { method: 'POST', body: { code: q.get('code'), redirect_uri: redirect } });
  if (r.status !== 200) throw told('Jira did not finish the sign-in. Try again.');
  await keep(r.data);
  return status();
}
/* How long a sign-in lasts, from Atlassian's documentation (read 30 December 2026): each renewal gives a new refresh token that is good for 90 days without use. A changed password ends it, and so does taking the access away.
   A refresh token works once. For 10 minutes after that Atlassian still takes it, so that an answer that got lost can be asked for again. Later it counts as stolen and everything is ended.
   So a renewal without an answer is tried again straight away, and only Atlassian's own "refused" ends the sign-in: a school's network page or a server that is down can answer 401 or 403 as well. */
const RETRY = [1500, 4000];
async function refreshed(refresh_token) {
  for (let n = 0; ; n++) {
    let r = null, fault = null;
    try { r = await ask(`${JIRA.server}/refresh`, { method: 'POST', body: { refresh_token } }); } catch (e) { fault = e; }
    if (r && r.status < 500) return r;
    if (n === RETRY.length || !navigator.onLine) { if (fault) throw fault; return r; }
    await pause(RETRY[n]);
  }
}
/* Two requests at once must share one renewal. spent: the access token that no longer works. */
let renewing = null;
const renew = spent => renewing ??= (async () => {
  const t = await load(TOKENS);
  if (!t?.refresh) throw AGAIN();
  if (t.access !== spent) return t;   // another request renewed it already
  const r = await refreshed(t.refresh);
  const now = await load(TOKENS);
  if (now?.refresh !== t.refresh) { if (now) return now; throw AGAIN(); }   // disconnected, or connected anew, while this was on its way
  if (r.status === 200) return keep(r.data, t);
  if (r.data?.error === 'refused') { await box.remove(TOKENS); await box.set({ [ENDED]: { at: Date.now() } }); throw AGAIN(); }
  throw told('The Jira sign-in could not be renewed just now. Try again in a minute.');
})().finally(() => { renewing = null; });
async function token() {
  const t = await load(TOKENS);
  if (!t) throw AGAIN();
  return t.until - Date.now() > 60000 ? t : renew(t.access);
}

/* Jira counts the requests of everybody who uses this extension together, and says how long to wait. Until then nothing is asked, because each try would make the wait longer. */
const PATIENCE = 10;   // seconds somebody waits without being told why
let quiet = 0;
const busy = () => { const s = Math.max(1, Math.ceil((quiet - Date.now()) / 1000)); return told(`Jira is busy and asks everybody to slow down. Try again in ${s < 60 ? `${s} second${s === 1 ? '' : 's'}` : `${Math.ceil(s / 60)} minute${s > 60 ? 's' : ''}`}.`); };
/* What Jira says went wrong, in its own words when it gives any. */
function wrong(status, data, write) {
  const words = [...(data?.errorMessages ?? []), ...Object.values(data?.errors ?? {})].filter(w => typeof w === 'string').join(' ').slice(0, 300);
  if (status === 403) return told(words || 'Your Jira account is not allowed to do that.');
  if (status === 404) return told(words || 'Jira could not find that, or your account cannot see it.', { missing: true });
  if (status === 429) return busy();
  if (write && status >= 500) return told(`Jira returned error ${status}, so this may or may not have gone through.`, { unsure: true });
  return told(words ? `Jira said: ${words}` : `Jira returned error ${status}. Try again.`);
}
async function call(path, options = {}) {
  if (quiet > Date.now()) throw busy();
  const send = async t => ask(JIRA.api + path, { ...options, headers: { Authorization: `Bearer ${t.access}` } });
  let t = await token(), r = await send(t);
  if (r.status === 401) {
    t = await renew(t.access); r = await send(t);
    if (r.status === 401) throw told('Jira did not accept your sign-in for this site. Sign in again, and allow the site your team uses.', { gone: true });   // the sign-in itself was renewed a moment ago, so it is kept
  }
  /* A read can be asked again after a short wait. A write is never sent twice from here. */
  if (!options.write && (r.status === 429 || r.status === 503 && r.wait) && (r.wait || 2) <= PATIENCE) { await pause((r.wait || 2) * 1000); r = await send(await token()); }
  if (r.status === 429) quiet = Date.now() + (r.wait || 60) * 1000;
  if (r.status < 200 || r.status > 299) throw wrong(r.status, r.data, options.write);
  return r.data;
}
const id = v => { if (!/^[\w-]+$/.test(String(v))) throw told('That Jira project could not be read.'); return String(v); };
const jira = (cloud, path, options) => call(`/ex/jira/${id(cloud)}/rest/api/3/${path}`, options);
const get = (cloud, path, q) => jira(cloud, `${path}?${new URLSearchParams(q)}`);

/* Student or instructor, from a Habib address. 'other' is any other address, 'hidden' an account that does not show its address. */
function roleOf(address) {
  const [name, at] = String(address ?? '').trim().toLowerCase().split('@');
  if (!at) return 'hidden';
  if (at === 'st.habib.edu.pk') return /^[a-z]{2}\d{5}$/.test(name) ? 'student' : 'other';
  return ['habib.edu.pk', 'sse.habib.edu.pk'].includes(at) ? 'instructor' : 'other';
}

/* Whether somebody else signed in than the last time. What is kept is a mark made from the ID and a random number of this browser, so it leads nobody back to the person. */
async function another(account) {
  const was = await load(PERSON), salt = was?.salt ?? crypto.randomUUID();
  const mark = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + account)))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (was?.mark !== mark) await box.set({ [PERSON]: { salt, mark } });
  return !!was && was.mark !== mark;
}

/* ---------- what a page can ask for ---------- */
const sites = async () => (await call('/oauth/token/accessible-resources') ?? []).filter(s => s.scopes?.some(x => /jira-work/.test(x))).map(s => ({ id: s.id, name: s.name, url: s.url }));
async function status({ home } = {}) {
  const has = await box.get([TOKENS, ENDED, USE + home]);
  return { ready: ready(), connected: !!has[TOKENS], ended: has[TOKENS] ? null : has[ENDED]?.at ?? null, use: home ? has[USE + home] ?? null : null, redirect: chrome.identity.getRedirectURL('jira') };
}
/* A document in the format Jira keeps text in. */
const adf = (text, url) => ({ type: 'doc', version: 1, content: [
  ...String(text ?? '').split(/\n+/).filter(l => l.trim()).map(l => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })),
  { type: 'paragraph', content: [{ type: 'text', text: 'In Innoslate: ' }, { type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }] },
] });
const cut = s => s.slice(0, 255).replace(/[\ud800-\udbff]$/, '');   // as long as a title may be, and never half of an emoji
const called = item => item.comment ? 'this comment' : item.number;
const oneLine = s => String(s ?? '').replace(/\s+/g, ' ').trim();
/* The numbers a ticket carries come first: "ISS.4, MP.ISS.5 Size the event memory". */
const NUMBERS = /^([A-Z]+(?:\.[A-Z]+)*(?:\.\d+)+(?:,\s*[A-Z]+(?:\.[A-Z]+)*(?:\.\d+)+)*)\s+(.*)$/s;
const carries = (summary, number) => !!NUMBERS.exec(summary)?.[1].split(/,\s*/).includes(number) || summary.startsWith(number) && !/^\.?\d/.test(summary.slice(number.length));
function carry(summary, number) {
  const m = NUMBERS.exec(summary), have = m ? m[1].split(/,\s*/) : [];
  if (carries(summary, number)) return summary;
  return cut(`${[...have, number].join(', ')} ${m ? m[2] : summary}`);
}
/* The web link on the ticket. The same item gives the same link, so doing it twice leaves one. */
const pointBack = (cloud, key, item) => jira(cloud, `issue/${id(key)}/remotelink`, { method: 'POST', write: true, body: { globalId: item.url, application: { name: 'Innoslate' }, object: { url: item.url, title: cut(oneLine(item.comment ? item.name : `${item.number} ${item.name}`)) } } });
async function linked(use, key, item) {
  const url = `${use.site.url}/browse/${key}`; let warning = '';
  await box.set({ [TRY + item.url]: { key, url, cloud: use.site.id } });
  try { await pointBack(use.site.id, key, item); } catch (e) { warning = `${key} is there, but the link back to Innoslate could not be added to it. ${e.told ? e.message : ''}`.trim(); }
  return { key, url, warning };
}
async function inUse(home) { const use = await load(USE + home); if (!use) throw told('Pick a Jira project first, on the Jira page.'); return use; }

/* ---------- one ticket for one item ----------
   Jira can make a ticket and its answer can still get lost, and Jira has no way to say "only if it is not there yet". So a note is kept under the item's address:
   { at, use } while it is open whether a ticket was made, then { key, url, cloud } once it is known. done: when the address was written to Innoslate. */
const SOON = 600000, LOOKS = [2000, 5000];
const pause = ms => new Promise(done => setTimeout(done, ms));
/* Tickets that may be this item's already. mine: made from this very item, because its address is in the text. since: when the lost try was.
   Jira's search can be minutes behind, so the tickets it does not know yet are read by their keys, which only count up. */
async function look(use, item, since) {   // a comment's ticket is only ever found by the comment's own address: other tickets may carry the number of the item it is about
  const place = `project = "${id(use.project.key)}"`, words = `summary ~ "\\"${(item.number || 'Comment on').replace(/["\\]/g, ' ')}\\""`, fields = ['summary', 'status', 'description'];
  const search = (jql, maxResults) => get(use.site.id, 'search/jql', { jql, maxResults, fields });
  const [known, last] = await Promise.all([search(`${place} AND (${words}${since ? ` OR created >= "-${Math.ceil((Date.now() - since) / 60000) + 2}m"` : ''}) ORDER BY created DESC`, 100), search(`${place} ORDER BY key DESC`, 1)]);
  const top = Number(/\d+$/.exec(last?.issues?.[0]?.key ?? '')) || 0, keys = Array.from({ length: 50 }, (_, i) => top - 9 + i).filter(n => n > 0).map(n => `${use.project.key}-${n}`);
  const fresh = await jira(use.site.id, 'issue/bulkfetch', { method: 'POST', body: { issueIdsOrKeys: keys, fields } }), href = JSON.stringify({ href: item.url }).slice(1, -1);
  return [...new Map([...known?.issues ?? [], ...fresh?.issues ?? []].map(t => [t.key, t])).values()]
    .map(t => ({ key: t.key, url: `${use.site.url}/browse/${t.key}`, mine: JSON.stringify(t.fields.description ?? '').includes(href), shut: t.fields.status?.statusCategory?.key === 'done', named: !item.comment && carries(oneLine(t.fields.summary), item.number) }))
    .filter(t => t.shut ? t.mine && since : t.mine || t.named).sort((a, b) => b.mine - a.mine || Number(/\d+$/.exec(a.key)) - Number(/\d+$/.exec(b.key)));
}
/* again: the student looked in Jira and says that there is none. */
async function make({ home, item, owner, due, room, again }) {
  const use = await inUse(home), place = TRY + item.url; let was = await load(place);
  if (was?.key) {   // made a moment ago in another window, or before the page was closed
    const there = !(was.done < Date.now() - SOON) && await jira(was.cloud, `issue/${id(was.key)}?fields=summary`).catch(e => { if (e.missing) return null; throw e; });
    if (there) return { key: was.key, url: was.url, warning: '' };
    was = null;
  }
  if (!again) {
    const where = was?.use ?? use; let list = [];
    try { list = await look(where, item, was?.at); } catch (e) { if (was || e.gone) throw Object.assign(e, { unsure: !!was && !e.gone }); }   // the first try goes on without it
    if (list[0]?.mine) return linked(where, list[0].key, item);
    if (list.length) throw told(`${list[0].key} in Jira already starts with ${item.number}.`, { found: { key: list[0].key, url: list[0].url } });
    if (was) throw told(`Jira did not answer the last time, and no ticket for ${called(item)} was found in ${where.project.name}.`, { unsure: true });
  }
  const fields = { project: { key: use.project.key }, issuetype: { id: use.type.id }, summary: item.comment ? cut(oneLine(item.name)) : carry(oneLine(item.name) || 'Untitled', item.number) };
  if (room?.text) fields.description = adf(item.text, item.url);
  if (owner && room?.owner) fields.assignee = { id: owner };
  if (due && room?.due) fields.duedate = due;
  await box.set({ [place]: { at: was?.at ?? Date.now(), use } });
  let made;
  try {
    made = await jira(use.site.id, 'issue', { method: 'POST', write: true, body: { fields } });
    if (!made?.key) throw told('Jira sent an answer this page cannot read, so the ticket may or may not have been made.', { unsure: true });
  } catch (e) {
    if (!e.unsure) { await (was ? box.set({ [place]: was }) : box.remove(place)); throw e; }   // Jira said no, so nothing was made
    for (const wait of LOOKS) if (!made?.key) { await pause(wait); made = (await look(use, item, was?.at ?? Date.now()).catch(() => [])).find(t => t.mine); }
    if (!made?.key) throw told(`${e.message} No ticket for ${called(item)} was found in ${use.project.name} so far.`, { unsure: true });
  }
  return linked(use, made.key, item);
}
const making = new Map();   // two windows that make the ticket of one item at the same moment share one ticket

/* What one kind of ticket has room for, and what Jira wants on it that this extension cannot fill in. */
const fieldId = f => f.fieldId ?? f.key, FILLED = ['summary', 'project', 'issuetype', 'reporter', 'description', 'assignee', 'duedate'];
const must = f => f.required && !f.hasDefaultValue;
const fieldsOf = async (cloud, project, type) => { const r = await get(cloud, `issue/createmeta/${id(project)}/issuetypes/${id(type)}`, { maxResults: 200 }); return r.fields ?? r.values ?? []; };
const needs = fields => fields.filter(f => must(f) && !FILLED.includes(fieldId(f))).map(f => f.name);

/* The sprint field has another id on every Jira site, so it is found by its type. Without it the tickets are still read. */
const sprintFields = new Map();
async function sprintsOn(cloud) {
  if (!sprintFields.has(cloud)) {
    await token();   // a sign-in that cannot be renewed is told, not passed over
    const all = await jira(cloud, 'field').catch(e => { if (e.gone) throw e; return null; });
    if (!all) return [];
    sprintFields.set(cloud, all.filter(f => f.schema?.custom === 'com.pyxis.greenhopper.jira:gh-sprint').map(f => f.id));
  }
  return sprintFields.get(cloud);
}
/* The sprint that is running, otherwise the latest. One that is still to come may have no dates yet. */
function sprintOf(list) {
  const when = s => Date.parse(s.startDate) || (s.state === 'future' ? Infinity : 0), last = some => some.sort((a, b) => when(a) - when(b) || a.id - b.id).at(-1);
  return (last(list.filter(s => s.state === 'active')) ?? last(list))?.name ?? '';
}

const JOBS = {
  status, connect, sites,
  /* Only this browser forgets the sign-in. Atlassian has no way for an app like this one to end it there, so the page says where that is done. */
  async disconnect() { await box.remove([TOKENS, ENDED]); return status(); },
  /* The dashboard was opened. A sign-in that was not used for a day is renewed, so that somebody who only looks at other pages does not lose it after 90 days. */
  async awake() { const t = await load(TOKENS); if (t && t.until < Date.now() - 86400000) await renew(t.access); },
  /* Whose sign-in this is. Asked each time the dashboard opens and never saved. The address stays in here: a page only gets what it says about the person. other: somebody else was signed in before. */
  async me({ home }) {
    const use = home ? await load(USE + home) : null, at = use?.site.id ?? (await sites())[0]?.id;
    if (!at) return { id: '', name: '', role: 'hidden', other: false };
    const m = await jira(at, 'myself');
    return { id: m.accountId, name: m.displayName, role: roleOf(m.emailAddress), other: await another(m.accountId) };
  },
  /* Jira says "not found" when there is none. */
  projects: async ({ cloud, words = '' }) => ((await get(cloud, 'project/search', { maxResults: 50, orderBy: 'name', action: 'create', ...(words && { query: words }) }).catch(e => { if (e.missing) return {}; throw e; })).values ?? []).map(p => ({ key: p.key, name: p.name })),
  /* needs: what Jira wants on this kind of ticket and only Jira can fill in. When that cannot be read, the window that makes tickets still finds out. */
  async types({ cloud, project }) {
    const r = await get(cloud, `issue/createmeta/${id(project)}/issuetypes`, { maxResults: 100 });
    return Promise.all((r.issueTypes ?? r.values ?? []).filter(t => !t.subtask).map(async t => ({ id: t.id, name: t.name, needs: needs(await fieldsOf(cloud, project, t.id).catch(e => { if (e.gone) throw e; return []; })) })));
  },
  async choose({ home, use }) { await box.set({ [USE + home]: use }); return status({ home }); },
  /* Who can own a ticket, what this kind of ticket has room for, and what is still open for these items (their addresses). */
  async form({ home, items = [] }) {
    const { site, project, type } = await inUse(home);
    const [people, fields] = await Promise.all([get(site.id, 'user/assignable/search', { project: project.key, maxResults: 1000 }).catch(e => { if (e.gone) throw e; return null; }),
      fieldsOf(site.id, project.key, type.id).catch(e => { throw e.missing ? told(`Your account cannot make a ${type.name} in ${project.name}. It was removed, or you were not let in. Ask your team, or pick another project on the Jira page.`) : e; })]);
    const has = f => fields.some(x => fieldId(x) === f), wants = f => fields.some(x => fieldId(x) === f && must(x));
    const can = (people ?? []).filter(p => p.active !== false && p.accountType !== 'app').map(p => ({ id: p.accountId, name: p.displayName })), notes = await box.get(items.map(i => TRY + i));
    return { people: can, owner: has('assignee') && can.length > 0, due: has('duedate'), text: has('description'), unread: !people && has('assignee'), must: { owner: wants('assignee'), due: wants('duedate') }, open: Object.fromEntries(items.filter(i => notes[TRY + i] && !notes[TRY + i].done).map(i => [i, { key: notes[TRY + i].key }])),
      missing: [...needs(fields), ...fields.filter(f => fieldId(f) === 'assignee' && must(f) && !can.length).map(f => f.name)] };
  },
  async create(w) {
    const at = w.item.url;
    if (!making.has(at)) making.set(at, make(w).finally(() => making.delete(at)));
    return making.get(at);
  },
  /* The address is in Innoslate now. The note stays a little longer, for a second window that is still busy with this item. */
  async written({ url }) {
    const all = await box.get(null), note = all[TRY + url];
    await box.remove(Object.keys(all).filter(k => k.startsWith(TRY) && all[k].done < Date.now() - SOON));
    if (note?.key) await box.set({ [TRY + url]: { ...note, done: Date.now() } });
  },
  /* A ticket that is already there takes on one more number. */
  async join({ home, item, key }) {
    const use = await inUse(home), now = await get(use.site.id, `issue/${id(key)}`, { fields: 'summary,status' });
    if (now.fields.status?.statusCategory?.key === 'done') throw told(`${now.key} is closed in Jira. Pick an open ticket.`);
    const summary = item.comment ? now.fields.summary : carry(oneLine(now.fields.summary), item.number);
    if (summary !== now.fields.summary) await jira(use.site.id, `issue/${now.key}`, { method: 'PUT', write: true, body: { fields: { summary } } });
    return linked(use, now.key, item);
  },
  /* Owner, date, status and sprint of the tickets the items name. A ticket Jira does not give back is missing, or hidden from this account. */
  async tickets({ home, keys }) {
    const use = await inUse(home), out = {}, sprints = await sprintsOn(use.site.id);
    for (let i = 0; i < keys.length; i += 100) {
      const some = keys.slice(i, i + 100), fields = ['summary', 'assignee', 'status', 'duedate', 'created', 'updated', 'statuscategorychangedate', ...sprints], r = await jira(use.site.id, 'issue/bulkfetch', { method: 'POST', body: { issueIdsOrKeys: some, fields } });
      const say = t => ({ key: t.key, owner: t.fields.assignee?.displayName ?? '', ownerId: t.fields.assignee?.accountId ?? '', status: t.fields.status?.name ?? '', stage: t.fields.status?.statusCategory?.key ?? '', closed: t.fields.status?.statusCategory?.key === 'done', due: t.fields.duedate ?? '', created: Date.parse(t.fields.created) || 0, updated: Date.parse(t.fields.updated) || 0, moved: Date.parse(t.fields.statuscategorychangedate) || 0, sprint: sprintOf(sprints.flatMap(f => t.fields[f] ?? []).filter(s => s?.name)) });
      for (const t of r.issues ?? []) out[t.key] = say(t);
      if ((r.issues ?? []).some(t => !some.includes(t.key))) for (const k of some.filter(k => !out[k]).slice(0, 20)) {   // a ticket that moved to another project comes back under its new key: ask which one it was
        const t = await get(use.site.id, `issue/${id(k)}`, { fields }).catch(e => { if (e.missing) return null; throw e; }); if (t) out[k] = say(t);
      }
    }
    return out;
  },
};

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message?.jira) return;
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;   // only our own pages
  const job = Object.hasOwn(JOBS, message.jira) ? JOBS[message.jira] : null;
  (job ? job(message.with ?? {}) : Promise.reject(told('This page and the extension are different versions. Reload Innoslate.'))).then(
    value => reply({ value }),
    e => { if (!e?.told) console.error(e); reply({ error: e?.told ? e.message : 'Something went wrong while talking to Jira.', gone: !!e?.gone, unsure: !!e?.unsure, found: e?.found }); });
  return true;
});
})();
