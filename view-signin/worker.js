// Sign-in with a Habib email address and a one-time code. It answers one question: student or instructor.
// It keeps no address. While a code is open there is one row, under a keyed hash of the address, and it goes when the code is used or an hour after it was asked for.
// What a signed-in browser holds is a signed note with a role and an end date in it, so there is no list of accounts or sign-ins here either.
// Settings: ORIGINS and MAIL_FROM (wrangler.toml), a D1 database as DB (schema.sql), and two secrets: SIGNIN_SECRET and MAIL_KEY.
const CODE_LIFE = 15 * 60e3, HOUR = 3600e3, DAY = 86400e3, WAIT = 60e3, TRIES = 5, PER_ADDRESS = 5, PER_NETWORK = 100, SESSION = 180 * DAY;
const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

/* ---------- who may sign in ---------- */
/* The whole domain is compared, so nothing that only starts or ends like one of ours gets in. */
export function roleOf(address) {
  const m = /^([a-z0-9](?:[a-z0-9._'+-]{0,62}[a-z0-9])?)@([a-z0-9.-]{1,253})$/.exec(address);
  if (!m) return null;
  if (m[2] === 'st.habib.edu.pk') return /^[a-z]{2}\d{5}$/.test(m[1]) ? 'student' : null;
  return m[2] === 'habib.edu.pk' || m[2] === 'sse.habib.edu.pk' ? 'instructor' : null;
}

/* ---------- signing ---------- */
const bytes = s => new TextEncoder().encode(s), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sign(env, use, text) { const key = await crypto.subtle.importKey('raw', bytes(env.SIGNIN_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64(await crypto.subtle.sign('HMAC', key, bytes(`${use}\n${text}`))); }
function same(a, b) { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; }   // takes as long for a near miss as for a far one
async function session(env, role, now) { const note = b64(bytes(JSON.stringify({ role, from: now, until: now + SESSION }))); return `${note}.${await sign(env, 'session', note)}`; }
async function open(env, held, now) {
  const [note, mark, more] = typeof held === 'string' && held.length < 1000 ? held.split('.') : [];
  if (!note || !mark || more !== undefined || !same(mark, await sign(env, 'session', note))) return null;
  const s = JSON.parse(atob(note.replace(/-/g, '+').replace(/_/g, '/')));
  return s.until > now && ['student', 'instructor'].includes(s.role) ? s : null;
}
/* Six digits, each code as likely as any other. */
function newCode() { const n = new Uint32Array(1); do crypto.getRandomValues(n); while (n[0] >= 4294000000); return String(n[0] % 1000000).padStart(6, '0'); }

/* ---------- the mail ---------- */
const mail = code => ({ subject: 'Your code for Innoslate overview',
  text: `Your code is ${code}\n\nType it in the Innoslate overview dashboard. It works once, for 15 minutes.\n\nIf you did not ask for it, ignore this message. Nobody can sign in without the code.`,
  html: `<div style="font:16px/1.5 sans-serif;max-width:460px;margin:auto;padding:24px"><p>Your code for Innoslate overview:</p><p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p><p>Type it in the dashboard. It works once, for 15 minutes.</p><p style="color:#666">If you did not ask for it, ignore this message. Nobody can sign in without the code.</p></div>` });
async function send(env, to, code) {
  try { return (await fetch(env.MAIL_URL ?? 'https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.MAIL_KEY}` }, body: JSON.stringify({ from: env.MAIL_FROM, to: [to], ...mail(code) }), signal: AbortSignal.timeout(15000) })).ok; } catch { return false; }
}

/* One more of something that is counted per hour. False when there have been enough. In one step, so that many requests at once cannot slip past. */
async function count(env, what, most, now) {
  const r = await env.DB.prepare('INSERT INTO counts (what, n, until) VALUES (?1, 1, ?2) ON CONFLICT (what) DO UPDATE SET n = CASE WHEN until <= ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until <= ?3 THEN ?2 ELSE until END RETURNING n').bind(what, now + HOUR, now).first();
  return r.n <= most;
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url), now = env.NOW?.() ?? Date.now();
    if (request.method !== 'POST' || !['/code', '/verify', '/session'].includes(pathname)) return answer(404, { error: 'not_found' });
    if (!env.SIGNIN_SECRET || env.SIGNIN_SECRET.length < 32 || !env.MAIL_KEY || !env.MAIL_FROM || !env.DB) return answer(500, { error: 'not_set_up' });
    if (!(env.ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean).includes(request.headers.get('Origin'))) return answer(403, { error: 'not_allowed' });
    let body;
    try { const raw = await request.text(); if (raw.length > 2000) return answer(413, { error: 'too_big' }); body = JSON.parse(raw); } catch { return answer(400, { error: 'bad_request' }); }

    if (pathname === '/session') {   // still signed in? A note older than a day is swapped for a fresh one, so whoever keeps using it stays signed in
      const s = await open(env, body?.session, now);
      return s ? answer(200, { role: s.role, session: now - s.from > DAY ? await session(env, s.role, now) : body.session }) : answer(401, { error: 'ended' });
    }

    const address = typeof body?.email === 'string' && body.email.length < 320 ? body.email.trim().toLowerCase() : '', role = roleOf(address);
    if (!role) return answer(400, { error: 'address' });
    const who = await sign(env, 'address', address.replace(/\+[^@]*@/, '@'));   // name+anything@ is the same mailbox as name@

    if (pathname === '/code') {
      await env.DB.batch([env.DB.prepare('DELETE FROM codes WHERE until <= ?1').bind(now), env.DB.prepare('DELETE FROM counts WHERE until <= ?1').bind(now)]);
      /* The whole campus shares a few network addresses, so that limit is wide. The one that protects a person's mailbox is per address. */
      if (!await count(env, `net ${await sign(env, 'network', request.headers.get('CF-Connecting-IP') ?? '')}`, PER_NETWORK, now)) return answer(429, { error: 'busy' });
      const code = newCode(), hash = await sign(env, 'code', `${who} ${code}`);
      /* Asked again too soon, or too often: no mail goes out and the last code stays good. The answer is the same, so nobody learns from it who has been signing in. */
      const had = await env.DB.prepare('SELECT n FROM counts WHERE what = ?1 AND until > ?2').bind(`to ${who}`, now).first();
      const mine = had?.n >= PER_ADDRESS ? null : await env.DB.prepare('INSERT INTO codes (who, hash, sent, until, tries) VALUES (?1, ?2, ?3, ?4, 0) ON CONFLICT (who) DO UPDATE SET hash = ?2, sent = ?3, until = ?4, tries = 0 WHERE sent <= ?5 RETURNING who').bind(who, hash, now, now + CODE_LIFE, now - WAIT).first();
      if (mine && await count(env, `to ${who}`, PER_ADDRESS, now)) {
        if (!await send(env, address, code)) { await env.DB.prepare('DELETE FROM codes WHERE who = ?1 AND hash = ?2').bind(who, hash).run(); return answer(502, { error: 'mail' }); }
      } else if (mine) await env.DB.prepare('DELETE FROM codes WHERE who = ?1 AND hash = ?2').bind(who, hash).run();   // a code nobody was sent
      return answer(200, { ok: true, wait: WAIT / 1000 });
    }

    const typed = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
    /* The try is counted before the code is compared, and a right code is taken away in the same step that accepts it. So many guesses at once count as many, and one code signs in once. */
    const row = /^\d{6}$/.test(typed) ? await env.DB.prepare('UPDATE codes SET tries = tries + 1 WHERE who = ?1 AND until > ?2 AND tries < ?3 RETURNING hash').bind(who, now, TRIES).first() : null;
    if (!row || !same(row.hash, await sign(env, 'code', `${who} ${typed}`))) return answer(400, { error: 'code' });
    if (!await env.DB.prepare('DELETE FROM codes WHERE who = ?1 AND hash = ?2 RETURNING who').bind(who, row.hash).first()) return answer(400, { error: 'code' });
    return answer(200, { role, session: await session(env, role, now) });
  },
};
