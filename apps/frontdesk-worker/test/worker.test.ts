// The Worker's HTTP contract with Meta, exercised for real - the handler
// is called, not mocked. No Cloudflare, no Meta, no Neon: every test here
// stops before the database is touched, which is exactly the part Meta
// judges us on (does it answer the handshake, does it reject a forgery,
// does it return 200 fast enough to avoid a retry).

import { describe, it, expect, vi } from 'vitest';
import worker, { type Env } from '../src/index.js';

const ENV: Env = {
  DATABASE_URL: 'postgres://unused-in-these-tests',
  META_APP_SECRET: 'app_secret',
  META_VERIFY_TOKEN: 'verify_me',
  META_PAGE_TOKEN: 'page_token',
  META_PAGE_ID: '110922527073646',
  GRAPH_VERSION: 'v23.0',
};

/** Captures what the Worker deferred, so a test can assert it deferred
 *  rather than blocked - and never awaits it, so nothing hits Neon. */
function ctx() {
  const deferred: Promise<unknown>[] = [];
  return {
    c: { waitUntil: (p: Promise<unknown>) => { deferred.push(p.catch(() => {})); }, passThroughOnException: () => {} } as ExecutionContext,
    deferred,
  };
}

async function sign(body: string, secret = ENV.META_APP_SECRET) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return 'sha256=' + Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const post = async (body: string, sig: string | null, env = ENV) => {
  const { c, deferred } = ctx();
  const res = await worker.fetch(
    new Request('https://frontdesk.guma.one/webhook', {
      method: 'POST',
      headers: sig ? { 'x-hub-signature-256': sig } : {},
      body,
    }), env, c);
  return { res, deferred };
};

const msg = (pageId = ENV.META_PAGE_ID) => JSON.stringify({
  object: 'page',
  entry: [{ id: pageId, time: 1, messaging: [{
    sender: { id: 'PSID_TEST' }, recipient: { id: pageId }, timestamp: 1,
    message: { mid: 'm_test_1', text: 'magkano po ang cake box 10x10x5, 1000pcs?' },
  }] }],
});

describe('health', () => {
  it('reports readiness by NAME, never leaking a secret value', async () => {
    const { c } = ctx();
    const res = await worker.fetch(new Request('https://frontdesk.guma.one/'), ENV, c);
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ready).toBe(true);
    expect(body.page).toBe('110922527073646');
    const asText = JSON.stringify(body);
    for (const secret of ['app_secret', 'verify_me', 'page_token', 'postgres://unused-in-these-tests']) {
      expect(asText).not.toContain(secret);
    }
    // The pager is optional and reported as a boolean only.
    expect(body.telegram).toBe(false);
  });

  it('says the pager is wired without echoing the bot token or chat id', async () => {
    const { c } = ctx();
    const env = { ...ENV, TELEGRAM_BOT_TOKEN: '123456:bot_secret_token', TELEGRAM_CHAT_ID: '987654321' };
    const res = await worker.fetch(new Request('https://frontdesk.guma.one/'), env, c);
    const body = await res.json() as Record<string, unknown>;
    expect(body.telegram).toBe(true);
    const asText = JSON.stringify(body);
    expect(asText).not.toContain('bot_secret_token');
    expect(asText).not.toContain('987654321');
  });

  it('names what is missing so a half-configured deploy is obvious', async () => {
    const { c } = ctx();
    const res = await worker.fetch(new Request('https://frontdesk.guma.one/'),
      { ...ENV, META_PAGE_TOKEN: '' }, c);
    const body = await res.json() as { ready: boolean; secretsMissing: string[] };
    expect(body.ready).toBe(false);
    expect(body.secretsMissing).toContain('META_PAGE_TOKEN');
  });
});

describe('the handshake Meta performs when you save the callback URL', () => {
  const hs = async (token: string) => {
    const { c } = ctx();
    return worker.fetch(new Request(
      `https://frontdesk.guma.one/webhook?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=CHAL123`,
    ), ENV, c);
  };

  it('echoes the challenge as PLAIN TEXT - Meta compares the body exactly', async () => {
    const res = await hs('verify_me');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('CHAL123');
  });

  it('refuses a wrong token with 403', async () => {
    expect((await hs('wrong')).status).toBe(403);
  });
});

describe('inbound messages', () => {
  it('rejects an unsigned request - anyone can find the URL', async () => {
    const { res, deferred } = await post(msg(), null);
    expect(res.status).toBe(401);
    expect(deferred).toHaveLength(0);       // nothing was even scheduled
  });

  it('rejects a forged signature', async () => {
    const body = msg();
    const { res } = await post(body, await sign(body, 'not_the_secret'));
    expect(res.status).toBe(401);
  });

  it('rejects a body altered after signing', async () => {
    const original = msg();
    const sig = await sign(original);
    const { res } = await post(original.replace('1000pcs', '9000pcs'), sig);
    expect(res.status).toBe(401);
  });

  it('answers 200 IMMEDIATELY and does the thinking in waitUntil', async () => {
    const body = msg();
    const started = Date.now();
    const { res, deferred } = await post(body, await sign(body));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('EVENT_RECEIVED');
    // Meta allows five seconds before it retries. The response must not
    // wait on a quote, a database round trip or the Send API.
    expect(Date.now() - started).toBeLessThan(500);
    expect(deferred).toHaveLength(1);
  });

  it('IGNORES a different page rather than answering strangers', async () => {
    const body = msg('999999999999999');
    const { res, deferred } = await post(body, await sign(body));
    expect(res.status).toBe(200);          // still 200: never make Meta retry
    expect(deferred[0]).toBeDefined();
    // The event was filtered out, so the deferred work has nothing to do
    // and never reaches the database.
    await expect(deferred[0]).resolves.toBeUndefined();
  });

  it('survives a malformed body without making Meta retry', async () => {
    const body = 'not json at all';
    const { res } = await post(body, await sign(body));
    expect(res.status).toBe(200);
  });

  it('404s anything that is not the webhook', async () => {
    const { c } = ctx();
    const res = await worker.fetch(new Request('https://frontdesk.guma.one/admin'), ENV, c);
    expect(res.status).toBe(404);
  });

  it('serves the privacy policy Meta requires before publishing', async () => {
    const { c } = ctx();
    const res = await worker.fetch(new Request('https://frontdesk.guma.one/privacy'), ENV, c);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('Privacy Policy');
    // Handoff 2026-10-02: the processors line named Cloudflare and Neon but
    // not Telegram, which is where held drafts and their excerpts go.
    expect(html).toMatch(/Telegram/);
  });

  it('/telegram is off until the webhook secret exists, then rejects a wrong header before reading the body', async () => {
    const { c } = ctx();
    const off = await worker.fetch(new Request('https://frontdesk.guma.one/telegram', { method: 'POST', body: '{}' }), ENV, c);
    expect(off.status).toBe(404);
    const env = { ...ENV, TELEGRAM_WEBHOOK_SECRET: 'whsec', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' };
    const bad = await worker.fetch(new Request('https://frontdesk.guma.one/telegram', { method: 'POST', body: '{}', headers: { 'x-telegram-bot-api-secret-token': 'nope' } }), env, c);
    expect(bad.status).toBe(403);
    const ok = await worker.fetch(new Request('https://frontdesk.guma.one/telegram', { method: 'POST', body: 'not json', headers: { 'x-telegram-bot-api-secret-token': 'whsec' } }), env, c);
    expect(ok.status).toBe(200); // Telegram must always get 200 or it retries forever
  });
});
