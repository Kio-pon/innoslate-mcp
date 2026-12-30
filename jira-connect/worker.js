// The one step of the Jira sign-in that needs the app's secret, which cannot be kept inside a browser extension.
// It swaps a sign-in code, or a refresh token, for tokens and hands them straight back. It keeps nothing and logs nothing.
// Settings: JIRA_CLIENT_ID and ALLOWED_REDIRECTS (wrangler.toml), JIRA_CLIENT_SECRET (wrangler secret put).
const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const word = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method !== 'POST' || !['/token', '/refresh'].includes(pathname)) return answer(404, { error: 'not_found' });
    if (!env.JIRA_CLIENT_ID || !env.JIRA_CLIENT_SECRET) return answer(500, { error: 'not_set_up' });

    const allowed = (env.ALLOWED_REDIRECTS ?? '').split(',').map(s => s.trim()).filter(Boolean);
    // A browser says which page or extension a request comes from. Only ours has any business here: its ID is the first part of the address the sign-in comes back to.
    const from = request.headers.get('Origin');
    // Firefox makes up a new address for the extension in every browser, so the server for Firefox can only see that it is an extension.
    const ours = a => a.includes('.extensions.allizom.org/') ? /^moz-extension:\/\/[\w-]+$/.test(from) : from === a.replace(/^https:\/\/([a-p]{32})\.chromiumapp\.org\/.*$/, 'chrome-extension://$1');
    if (from && !allowed.some(ours)) return answer(403, { error: 'not_allowed' });

    let body;
    if (Number(request.headers.get('Content-Length')) > 20000) return answer(413, { error: 'too_big' });   // refused before it is read
    try { const raw = await request.text(); if (raw.length > 20000) return answer(413, { error: 'too_big' }); body = JSON.parse(raw); } catch { return answer(400, { error: 'bad_request' }); }

    let grant;
    if (pathname === '/token') {
      if (!word(body?.code, 8000) || !allowed.includes(body.redirect_uri)) return answer(400, { error: 'bad_request' });
      grant = { grant_type: 'authorization_code', code: body.code, redirect_uri: body.redirect_uri };
    } else {
      if (!word(body?.refresh_token, 16000)) return answer(400, { error: 'bad_request' });
      grant = { grant_type: 'refresh_token', refresh_token: body.refresh_token };
    }

    let r, data;
    try {
      r = await fetch(`${env.ATLASSIAN_AUTH ?? 'https://auth.atlassian.com'}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...grant, client_id: env.JIRA_CLIENT_ID, client_secret: env.JIRA_CLIENT_SECRET }), signal: AbortSignal.timeout(15000) });
      data = await r.json();
    } catch { return answer(502, { error: 'atlassian_unreachable' }); }
    // A wrong secret is our fault, not the student's: a 502 keeps their sign-in, where a 401 would throw it away.
    if (!r.ok) return data?.error === 'invalid_grant' || r.status === 400 ? answer(400, { error: 'refused' }) : r.status === 403 && pathname === '/refresh' ? answer(403, { error: 'refused' }) : answer(502, { error: 'atlassian_error' });
    const { access_token, refresh_token, expires_in, scope } = data;
    return answer(200, { access_token, refresh_token, expires_in, scope });
  },
};
