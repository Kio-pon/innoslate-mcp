// Direct tests for jira-connect/worker.js (Section 5.4 of the test plan).
// Points ATLASSIAN_AUTH at a local stand-in HTTP server and asserts no secret leaks.
import assert from 'node:assert/strict';
import http from 'node:http';
import worker from '../jira-connect/worker.js';

const SECRET = 'super-fake-secret-do-not-leak-999';
const CLIENT = 'fake-client-id-123';
const REDIRECT = 'https://fhcihnaedklnciajedmokaajogbmamjn.chromiumapp.org/jira';

let nextAtlassian = { status: 200, body: { access_token: 'at-1', refresh_token: 'rt-1', expires_in: 3600, scope: 'read:jira-work' } };
let seenAtlassian = [];

const srv = http.createServer((req, res) => {
  let raw = '';
  req.on('data', c => raw += c);
  req.on('end', () => {
    seenAtlassian.push({ method: req.method, url: req.url, body: raw ? JSON.parse(raw) : null });
    if (nextAtlassian.drop) { req.socket.destroy(); return; }
    if (nextAtlassian.raw !== undefined) {
      res.writeHead(nextAtlassian.status, { 'Content-Type': 'text/plain' });
      res.end(nextAtlassian.raw);
      return;
    }
    res.writeHead(nextAtlassian.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(nextAtlassian.body));
  });
});

await new Promise(r => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const AUTH = `http://127.0.0.1:${port}`;
const env = { JIRA_CLIENT_ID: CLIENT, JIRA_CLIENT_SECRET: SECRET, ALLOWED_REDIRECTS: REDIRECT, ATLASSIAN_AUTH: AUTH };

const logs = [];
const origLog = console.log, origErr = console.error, origWarn = console.warn;
console.log = (...a) => logs.push(a.join(' '));
console.error = (...a) => logs.push(a.join(' '));
console.warn = (...a) => logs.push(a.join(' '));

async function call(method, path, body, customEnv = env, rawBody = undefined) {
  const init = { method };
  if (rawBody !== undefined) init.body = rawBody;
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers = { 'Content-Type': 'application/json' }; }
  const res = await worker.fetch(new Request(`https://worker.example${path}`, init), customEnv);
  const text = await res.text();
  assert.ok(!text.includes(SECRET), `SECRET leaked in response for ${method} ${path}: ${text}`);
  return { status: res.status, headers: Object.fromEntries(res.headers.entries()), text, json: JSON.parse(text) };
}

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, err: String(e.stack || e) }); }
}

await check('GET /token -> 404', async () => {
  const r = await call('GET', '/token');
  assert.equal(r.status, 404);
});
await check('OPTIONS /token -> 404', async () => {
  const r = await call('OPTIONS', '/token');
  assert.equal(r.status, 404);
});
await check('POST /other -> 404', async () => {
  const r = await call('POST', '/other', {});
  assert.equal(r.status, 404);
});
await check('POST /token missing env secret -> 500 not_set_up', async () => {
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: REDIRECT }, { JIRA_CLIENT_ID: CLIENT, ALLOWED_REDIRECTS: REDIRECT });
  assert.equal(r.status, 500);
  assert.equal(r.json.error, 'not_set_up');
});
await check('POST /token missing env clientId -> 500 not_set_up', async () => {
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: REDIRECT }, { JIRA_CLIENT_SECRET: SECRET, ALLOWED_REDIRECTS: REDIRECT });
  assert.equal(r.status, 500);
  assert.equal(r.json.error, 'not_set_up');
});
await check('POST /token wrong redirect_uri -> 400', async () => {
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: 'https://evil.example/cb' });
  assert.equal(r.status, 400);
  assert.equal(seenAtlassian.length, 0);
});
await check('POST /token empty code -> 400', async () => {
  const r = await call('POST', '/token', { code: '', redirect_uri: REDIRECT });
  assert.equal(r.status, 400);
});
await check('POST /token non-string code -> 400', async () => {
  const r = await call('POST', '/token', { code: 12345, redirect_uri: REDIRECT });
  assert.equal(r.status, 400);
});
await check('POST /token huge body (>20000) -> 413', async () => {
  const r = await call('POST', '/token', undefined, env, JSON.stringify({ code: 'a'.repeat(21000), redirect_uri: REDIRECT }));
  assert.equal(r.status, 413);
});
await check('POST /token broken JSON -> 400', async () => {
  const r = await call('POST', '/token', undefined, env, '{not json');
  assert.equal(r.status, 400);
});
await check('POST /token null JSON -> 400', async () => {
  const r = await call('POST', '/token', undefined, env, 'null');
  assert.equal(r.status, 400);
});
await check('POST /token valid -> 200 with no-store & nosniff & forwards secret only to Atlassian', async () => {
  nextAtlassian = { status: 200, body: { access_token: 'at-1', refresh_token: 'rt-1', expires_in: 3600, scope: 'read:jira-work', extra: 'dropped' } };
  seenAtlassian = [];
  const r = await call('POST', '/token', { code: 'good-code', redirect_uri: REDIRECT });
  assert.equal(r.status, 200);
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual(r.json, { access_token: 'at-1', refresh_token: 'rt-1', expires_in: 3600, scope: 'read:jira-work' });
  assert.equal(seenAtlassian.length, 1);
  assert.equal(seenAtlassian[0].url, '/oauth/token');
  assert.equal(seenAtlassian[0].body.client_secret, SECRET);
  assert.equal(seenAtlassian[0].body.grant_type, 'authorization_code');
});
await check('POST /refresh valid -> 200', async () => {
  nextAtlassian = { status: 200, body: { access_token: 'at-2', refresh_token: 'rt-2', expires_in: 3600 } };
  seenAtlassian = [];
  const r = await call('POST', '/refresh', { refresh_token: 'rt-1' });
  assert.equal(r.status, 200);
  assert.equal(seenAtlassian[0].body.grant_type, 'refresh_token');
  assert.equal(seenAtlassian[0].body.client_secret, SECRET);
});
await check('POST /refresh missing refresh_token -> 400', async () => {
  const r = await call('POST', '/refresh', {});
  assert.equal(r.status, 400);
});
await check('POST /refresh invalid_grant -> 400 refused', async () => {
  nextAtlassian = { status: 400, body: { error: 'invalid_grant', error_description: SECRET } };
  const r = await call('POST', '/refresh', { refresh_token: 'old' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'refused' });
});
await check('POST /refresh Atlassian 401 (bad client secret) -> 502 keeps student signed in', async () => {
  nextAtlassian = { status: 401, body: { error: 'unauthorized_client' } };
  const r = await call('POST', '/refresh', { refresh_token: 'rt-1' });
  assert.equal(r.status, 502);
  assert.equal(r.json.error, 'atlassian_error');
});
await check('POST /refresh Atlassian 403 -> 403 refused', async () => {
  nextAtlassian = { status: 403, body: { error: 'access_denied' } };
  const r = await call('POST', '/refresh', { refresh_token: 'rt-1' });
  assert.equal(r.status, 403);
  assert.equal(r.json.error, 'refused');
});
await check('POST /token Atlassian 403 -> 502 atlassian_error', async () => {
  nextAtlassian = { status: 403, body: { error: 'access_denied' } };
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: REDIRECT });
  assert.equal(r.status, 502);
});
await check('POST /token Atlassian unreachable -> 502', async () => {
  nextAtlassian = { drop: true };
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: REDIRECT });
  assert.equal(r.status, 502);
  assert.equal(r.json.error, 'atlassian_unreachable');
});
await check('POST /token Atlassian returns non-JSON -> 502', async () => {
  nextAtlassian = { status: 502, raw: '<html>Bad Gateway</html>' };
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: REDIRECT });
  assert.equal(r.status, 502);
  assert.equal(r.json.error, 'atlassian_unreachable');
});
await check('No CORS headers issue / check ALLOWED_REDIRECTS empty', async () => {
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: REDIRECT }, { JIRA_CLIENT_ID: CLIENT, JIRA_CLIENT_SECRET: SECRET, ALLOWED_REDIRECTS: '', ATLASSIAN_AUTH: AUTH });
  assert.equal(r.status, 400);
});
/* A request as a browser sends it, with the page or extension it comes from. */
async function from(origin, path = '/refresh', body = { refresh_token: 'rt-1' }, headers = {}) {
  nextAtlassian = { status: 200, body: { access_token: 'at-9', refresh_token: 'rt-9', expires_in: 3600 } };
  seenAtlassian = [];
  const res = await worker.fetch(new Request(`https://worker.example${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...(origin && { Origin: origin }), ...headers } }), env);
  return { status: res.status, headers: Object.fromEntries(res.headers.entries()), json: await res.json(), asked: seenAtlassian.length };
}
await check('Our own extension is served', async () => {
  const r = await from('chrome-extension://fhcihnaedklnciajedmokaajogbmamjn');
  assert.equal(r.status, 200); assert.equal(r.asked, 1);
});
await check('Any other page or extension -> 403, and Atlassian is not asked', async () => {
  for (const o of ['https://evil.example', 'https://fhcihnaedklnciajedmokaajogbmamjn.chromiumapp.org', 'https://fhcihnaedklnciajedmokaajogbmamjn', 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'chrome-extension://fhcihnaedklnciajedmokaajogbmam', 'chrome-extension://', 'null']) {
    const r = await from(o);
    assert.equal(r.status, 403, o); assert.equal(r.asked, 0, o);
  }
});
await check('The server for Firefox: any extension there, never a page or a Chrome extension', async () => {
  const fox = { ...env, ALLOWED_REDIRECTS: 'https://7a3a0ceabf374d07d73eed740b246704e17473ad.extensions.allizom.org/jira' };
  const say = async (o, e) => (await worker.fetch(new Request('https://worker.example/refresh', { method: 'POST', body: '{"refresh_token":"rt-1"}', headers: { Origin: o } }), e)).status;
  nextAtlassian = { status: 200, body: { access_token: 'at-9', refresh_token: 'rt-9', expires_in: 3600 } };
  assert.equal(await say('moz-extension://0b1c2d3e-1111-4222-8333-444455556666', fox), 200);
  for (const o of ['https://evil.example', 'https://moz-extension', 'null', 'chrome-extension://fhcihnaedklnciajedmokaajogbmamjn']) assert.equal(await say(o, fox), 403, o);
  assert.equal(await say('moz-extension://0b1c2d3e-1111-4222-8333-444455556666', env), 403);
});
await check('No CORS header is ever sent, so a web page cannot read an answer', async () => {
  for (const o of ['https://evil.example', 'chrome-extension://fhcihnaedklnciajedmokaajogbmamjn', '']) {
    const r = await from(o);
    assert.deepEqual(Object.keys(r.headers).filter(h => h.startsWith('access-control')), []);
  }
});
await check('A body that says it is too big is refused before it is read', async () => {
  let read = false;
  const request = { url: 'https://worker.example/token', method: 'POST', headers: new Headers({ 'Content-Length': '50000000' }), text: async () => { read = true; return '{}'; } };
  const r = await worker.fetch(request, env);
  assert.equal(r.status, 413); assert.equal(read, false);
});
await check('Other methods and odd bodies -> an error, and Atlassian is not asked', async () => {
  seenAtlassian = [];
  for (const m of ['PUT', 'DELETE', 'PATCH', 'GET', 'HEAD']) {
    const res = await worker.fetch(new Request('https://worker.example/token', { method: m }), env);
    assert.equal(res.status, 404, m);
  }
  for (const raw of ['', '[]', '"text"', '7', 'true', '{"refresh_token":{"a":1}}', '{"refresh_token":["x"]}', JSON.stringify({ refresh_token: 'x'.repeat(16001) })]) assert.equal((await call('POST', '/refresh', undefined, env, raw)).status, 400, raw.slice(0, 40));
  for (const redirect_uri of [undefined, '', [REDIRECT], REDIRECT + '/', REDIRECT + '?x=1', REDIRECT.replace('https', 'http'), REDIRECT.toUpperCase()]) assert.equal((await call('POST', '/token', { code: 'abc', redirect_uri })).status, 400, String(redirect_uri));
  assert.equal(seenAtlassian.length, 0);
});
await check('Only the four expected values come back, whatever Atlassian adds', async () => {
  nextAtlassian = { status: 200, body: { access_token: 'a', refresh_token: 'r', expires_in: 1, scope: 's', client_secret: SECRET, id_token: 'z' } };
  const r = await call('POST', '/refresh', { refresh_token: 'rt-1' });
  assert.deepEqual(Object.keys(r.json).sort(), ['access_token', 'expires_in', 'refresh_token', 'scope']);
});
await check('Nothing at all is logged', async () => { assert.deepEqual(logs, []); });
await check('No secrets logged to console', async () => {
  assert.equal(logs.filter(l => l.includes(SECRET)).length, 0);
});
await check('Worker URL with trailing slash on ATLASSIAN_AUTH (edge check)', async () => {
  nextAtlassian = { status: 200, body: { access_token: 'at-3', refresh_token: 'rt-3', expires_in: 3600 } };
  seenAtlassian = [];
  const r = await call('POST', '/token', { code: 'abc', redirect_uri: REDIRECT }, { ...env, ATLASSIAN_AUTH: AUTH + '/' });
  assert.equal(seenAtlassian[0].url, '//oauth/token', 'double slash if ATLASSIAN_AUTH has trailing slash');
  assert.equal(r.status, 200);
});

console.log = origLog; console.error = origErr; console.warn = origWarn;
srv.close();

let failed = 0;
for (const res of results) {
  console.log(`${res.ok ? 'PASS' : 'FAIL'}: ${res.name}${res.ok ? '' : '\n  ' + res.err}`);
  if (!res.ok) failed++;
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
