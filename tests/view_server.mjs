// Runs view-signin/worker.js on this computer, with SQLite in the place of Cloudflare's D1 and a list in the place of the mail service. No mail leaves.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import worker from '../view-signin/worker.js';

export function setUp(more = {}) {
  const db = new DatabaseSync(':memory:'), mails = [], state = { skip: 0, mailDown: false };
  db.exec(readFileSync(new URL('../view-signin/schema.sql', import.meta.url), 'utf8'));
  const prepare = sql => { let args = []; const names = () => Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a])), run = how => { const s = db.prepare(sql); return args.length ? s[how](names()) : s[how](); };
    return { bind(...a) { args = a; return this; }, first: async () => run('get') ?? null, run: async () => run('run') }; };
  const env = { SIGNIN_SECRET: 's'.repeat(40), MAIL_KEY: 'mail-key', MAIL_FROM: 'Test <noreply@example.test>', MAIL_URL: 'http://mail.test/', ORIGINS: 'chrome-extension://fhcihnaedklnciajedmokaajogbmamjn', NOW: () => Date.now() + state.skip,
    DB: { prepare, batch: async list => { for (const s of list) await s.run(); } }, ...more };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { if (String(url) !== env.MAIL_URL) return real(url, init); if (state.mailDown) return new Response('', { status: 500 }); mails.push({ ...JSON.parse(init.body), key: init.headers.Authorization }); return new Response('{}', { status: 200 }); };
  return { env, db, mails, state };
}

if (process.argv[1]?.endsWith('view_server.mjs')) {   // for the browser tests: the worker over http, and /test/* to look behind it
  const s = setUp();
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (req.url === '/test/mails') return res.end(JSON.stringify(s.mails));
    if (req.url === '/test/set') { Object.assign(s.state, JSON.parse(raw)); return res.end('{}'); }
    if (req.url === '/test/rows') return res.end(JSON.stringify([s.db.prepare('SELECT * FROM codes').all(), s.db.prepare('SELECT * FROM counts').all()]));
    const r = await worker.fetch(new Request(`http://x${req.url}`, { method: req.method, headers: req.headers, body: req.method === 'POST' ? raw : undefined }), s.env);
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
  });
  server.listen(0, '127.0.0.1', () => console.log(server.address().port));
}
