// The sign-in server on its own: who gets in, and every way a code must not work. No mail is sent.
import assert from 'node:assert/strict';
import test from 'node:test';
import worker, { roleOf } from '../view-signin/worker.js';
import { setUp } from './view_server.mjs';

const ORIGIN = 'chrome-extension://fhcihnaedklnciajedmokaajogbmamjn';
function world(more) {
  const s = setUp(more);
  s.ask = async (path, body, headers = {}) => { const r = await worker.fetch(new Request(`https://x${path}`, { method: 'POST', headers: { Origin: ORIGIN, 'CF-Connecting-IP': '10.0.0.1', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }), s.env); return { status: r.status, ...(await r.json()) }; };
  s.code = () => /\d{6}/.exec(s.mails.at(-1).text)[0];
  s.wrong = () => String((Number(s.code()) + 1) % 1e6).padStart(6, '0');
  return s;
}
const STUDENT = 'ab12345@st.habib.edu.pk', AM = 'testteacher.x@habib.edu.pk';

test('who is a student, who is an instructor, and who is refused', () => {
  for (const a of [STUDENT, 'zz00000@st.habib.edu.pk']) assert.equal(roleOf(a), 'student', a);
  for (const a of [AM, 'x@sse.habib.edu.pk', 'first.last@habib.edu.pk', 'ab12345@habib.edu.pk']) assert.equal(roleOf(a), 'instructor', a);
  for (const a of ['', 'x', '@habib.edu.pk', 'x@habib.edu.pk.example.com', 'x@nothabib.edu.pk', 'x@evil-habib.edu.pk', 'x@st.habib.edu.pk', 'a12345@st.habib.edu.pk', 'abc12345@st.habib.edu.pk', 'ab1234@st.habib.edu.pk', 'ab123456@st.habib.edu.pk',
    'ab12345@x.st.habib.edu.pk', 'x@alumni.habib.edu.pk', 'x@habib.edu.pk@example.com', 'x@example.com@habib.edu.pk', 'x@habib.edu.pk.', 'x@.habib.edu.pk', 'x@habib.edu.pk\n', 'x\n@habib.edu.pk', 'x y@habib.edu.pk', '<x@habib.edu.pk>', 'x@habib。edu。pk', 'х@habib.edu.pk', 'x,y@habib.edu.pk', 'ab12345@gmail.com']) assert.equal(roleOf(a), null, JSON.stringify(a));
});
test('an address with capitals and spaces around it is the same address', async () => {
  const s = world(); assert.equal((await s.ask('/code', { email: '  AB12345@ST.Habib.edu.pk ' })).status, 200);
  assert.deepEqual(s.mails[0].to, [STUDENT]); assert.equal((await s.ask('/verify', { email: STUDENT, code: s.code() })).role, 'student');
});
test('the server decides the role, whatever the browser says', async () => {
  const s = world(); await s.ask('/code', { email: STUDENT, role: 'instructor' });
  assert.equal((await s.ask('/verify', { email: STUDENT, code: s.code(), role: 'instructor' })).role, 'student');
  await s.ask('/code', { email: AM }); assert.equal((await s.ask('/verify', { email: STUDENT, code: s.code() })).error, 'code');   // a code belongs to one address
  assert.equal((await s.ask('/verify', { email: AM, code: s.code() })).role, 'instructor');
});
test('a code works once, also when it is sent twice at the same moment', async () => {
  const s = world(); await s.ask('/code', { email: AM }); const code = s.code();
  const both = await Promise.all([1, 2, 3].map(() => s.ask('/verify', { email: AM, code })));
  assert.deepEqual(both.map(r => r.status).sort(), [200, 400, 400]);
});
test('a code ends after 15 minutes', async () => {
  const s = world(); await s.ask('/code', { email: AM }); s.state.skip = 15 * 60e3 + 1000;
  assert.equal((await s.ask('/verify', { email: AM, code: s.code() })).error, 'code');
});
test('five wrong tries end a code, also when they come at once', async () => {
  const s = world(); await s.ask('/code', { email: AM });
  await Promise.all(Array.from({ length: 8 }, () => s.ask('/verify', { email: AM, code: s.wrong() })));
  assert.equal((await s.ask('/verify', { email: AM, code: s.code() })).error, 'code');
});
test('a new code ends the one before', async () => {
  const s = world(); await s.ask('/code', { email: AM }); const first = s.code(); s.state.skip = 61e3; await s.ask('/code', { email: AM });
  if (first !== s.code()) assert.equal((await s.ask('/verify', { email: AM, code: first })).error, 'code');
  assert.equal((await s.ask('/verify', { email: AM, code: s.code() })).status, 200);
});
test('a mailbox gets one mail a minute and five an hour, and the answer never says so', async () => {
  const s = world(), first = await s.ask('/code', { email: AM });
  assert.deepEqual(await s.ask('/code', { email: AM }), first); assert.equal(s.mails.length, 1);
  assert.equal((await s.ask('/verify', { email: AM, code: s.code() })).status, 200);   // asking too soon does not spoil the code that was sent
  for (let i = 1; i < 9; i++) { s.state.skip = i * 61e3; assert.deepEqual(await s.ask('/code', { email: i % 2 ? AM : 'testteacher.x+more@habib.edu.pk' }), first); }
  assert.equal(s.mails.length, 5); assert.equal((await s.ask('/verify', { email: AM, code: s.code() })).status, 200);   // nor does asking too often
  s.state.skip = 2 * 3600e3; await s.ask('/code', { email: AM }); assert.equal(s.mails.length, 6);
});
test('one network cannot ask without end, and a whole class can', async () => {
  const s = world(), some = n => `ab${String(10000 + n)}@st.habib.edu.pk`;
  for (let i = 0; i < 100; i++) assert.equal((await s.ask('/code', { email: some(i) })).status, 200);
  assert.equal((await s.ask('/code', { email: some(200) })).error, 'busy'); assert.equal((await s.ask('/code', { email: some(201) }, { 'CF-Connecting-IP': '10.0.0.2' })).status, 200);
});
test('no address and no code is written down', async () => {
  const s = world(); await s.ask('/code', { email: AM }); const all = JSON.stringify([s.db.prepare('SELECT * FROM codes').all(), s.db.prepare('SELECT * FROM counts').all()]);
  for (const x of ['testteacher', 'habib', s.code(), '10.0.0.1']) assert.ok(!all.includes(x), x);
  const r = await s.ask('/verify', { email: AM, code: s.code() }); assert.equal(s.db.prepare('SELECT count(*) AS n FROM codes').get().n, 0);
  assert.ok(!atob(r.session.split('.')[0]).includes('testteacher'));
  s.state.skip = 3601e3; await s.ask('/code', { email: STUDENT }); assert.equal(s.db.prepare('SELECT count(*) AS n FROM counts').get().n, 2);   // the old counters are gone
});
test('a sign-in lasts, is renewed by use, and cannot be made up', async () => {
  const s = world(); await s.ask('/code', { email: STUDENT }); const { session } = await s.ask('/verify', { email: STUDENT, code: s.code() });
  assert.deepEqual(await s.ask('/session', { session }), { status: 200, role: 'student', session });
  s.state.skip = 170 * 86400e3; const later = await s.ask('/session', { session }); assert.equal(later.role, 'student'); assert.notEqual(later.session, session);
  s.state.skip = 300 * 86400e3; assert.equal((await s.ask('/session', { session: later.session })).role, 'student'); assert.equal((await s.ask('/session', { session })).error, 'ended');
  s.state.skip = 0; const [note, mark] = session.split('.'), forged = btoa(atob(note).replace('student', 'instructor')).replace(/=+$/, '');
  for (const bad of [`${forged}.${mark}`, note, `${note}.`, `${note}.${mark}.x`, '', null, {}, 'a.b', `${session}x`]) assert.equal((await s.ask('/session', { session: bad })).status, 401, String(bad));
  s.env.SIGNIN_SECRET = 'n'.repeat(40); assert.equal((await s.ask('/session', { session })).status, 401);   // a new secret signs everybody out
});
test('what is not ours is turned away', async () => {
  const s = world(); for (const Origin of ['https://evil.example', 'null', '']) assert.equal((await s.ask('/code', { email: AM }, { Origin })).error, 'not_allowed');
  for (const bad of ['', '[]', 'null', '{', JSON.stringify({ email: { a: 1 } }), JSON.stringify({ email: ['x@habib.edu.pk'] })]) assert.equal((await s.ask('/code', bad)).status, 400, bad);
  for (const code of [undefined, 123456, '12345', '1234567', 'abcdef', '１２３４５６']) assert.equal((await s.ask('/verify', { email: AM, code })).error, 'code');
  assert.equal((await s.ask('/code', 'x'.repeat(3000))).status, 413); assert.equal(s.mails.length, 0);
  assert.equal((await world({ SIGNIN_SECRET: 'short' }).ask('/code', { email: AM })).error, 'not_set_up');
});
test('when the mail service is down the person is told, and may ask again at once', async () => {
  const s = world(); s.state.mailDown = true; assert.equal((await s.ask('/code', { email: AM })).error, 'mail');
  s.state.mailDown = false; assert.equal((await s.ask('/code', { email: AM })).status, 200); assert.equal(s.mails.length, 1);
});
