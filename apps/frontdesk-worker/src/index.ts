// The AI Front Desk, at the edge.
//
// Meta calls this Worker when someone messages the Direct2Consumer page.
// It answers in milliseconds, holds every price for the founder, and
// writes the whole conversation to Neon - which is the record PP-003 says
// the business has never had.
//
// The shape of this file is dictated by two of Meta's rules:
//
//   * A webhook must return 200 within FIVE SECONDS or Meta retries it.
//     Computing a quote - blank, nest, route, cost lines - can take longer
//     than that. So the response goes out immediately and the thinking
//     happens in ctx.waitUntil(). Getting this backwards means Meta retries,
//     the client is answered twice, and the log looks haunted.
//
//   * Meta retries anything it believes failed. Every inbound message id
//     is checked against fd_message before we act on it.

import { handleMessage, newSession, DEFAULT_POLICY } from '../../../packages/outs-calculator/src/frontDesk/index.js';
import type { FrontDeskReply } from '../../../packages/outs-calculator/src/frontDesk/index.js';
import { frontDeskStore } from '../../../packages/outs-calculator/src/frontDeskStore.js';
import { DEFAULT_RATE_BOOK } from '../../../packages/outs-calculator/src/rateBook.js';
import type { Library } from '../../../packages/outs-calculator/src/library.js';
import { verifySubscription, verifySignature, parseWebhook, type MetaEvent } from '../../../packages/outs-calculator/src/meta/webhook.js';
import { sendText, sendTyping, OUTSIDE_WINDOW } from '../../../packages/outs-calculator/src/meta/send.js';
import libraryJson from '../../../docs/library.json';

const LIBRARY = libraryJson as unknown as Library;

export interface Env {
  DATABASE_URL: string;
  META_APP_SECRET: string;
  META_VERIFY_TOKEN: string;
  META_PAGE_TOKEN: string;
  META_PAGE_ID: string;
  GRAPH_VERSION: string;
}

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain' } });

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);

    // --- health, for a human checking the thing is alive -----------------
    if (url.pathname === '/' && req.method === 'GET') {
      const missing = (['DATABASE_URL', 'META_APP_SECRET', 'META_VERIFY_TOKEN', 'META_PAGE_TOKEN'] as const)
        .filter((k) => !env[k]);
      return Response.json({
        service: 'gumaprint-frontdesk',
        page: env.META_PAGE_ID ?? null,
        graph: env.GRAPH_VERSION ?? null,
        // Names only. Never the values.
        secretsMissing: missing,
        ready: missing.length === 0,
      });
    }

    // --- Meta's subscription handshake -----------------------------------
    if (url.pathname === '/webhook' && req.method === 'GET') {
      const challenge = verifySubscription(url.searchParams, env.META_VERIFY_TOKEN);
      return challenge ? text(challenge) : text('forbidden', 403);
    }

    // --- inbound messages -------------------------------------------------
    if (url.pathname === '/webhook' && req.method === 'POST') {
      // The RAW body, read once. Re-serialising a parsed object will not
      // reproduce Meta's bytes and every signature would fail.
      const raw = await req.text();
      const ok = await verifySignature(raw, req.headers.get('x-hub-signature-256'), env.META_APP_SECRET);
      if (!ok) return text('bad signature', 401);

      let body: unknown;
      try { body = JSON.parse(raw); } catch { return text('EVENT_RECEIVED'); }

      const events = parseWebhook(body).filter((e) => {
        // The guardrail. If a page other than the configured one is ever
        // wired up, we find out from the logs rather than from a stranger
        // being quoted for boxes.
        if (env.META_PAGE_ID && e.pageId !== env.META_PAGE_ID) {
          console.warn(`ignored event from page ${e.pageId}; this worker serves ${env.META_PAGE_ID}`);
          return false;
        }
        return true;
      });

      // 200 NOW. The work happens after the response is on the wire.
      ctx.waitUntil(processAll(events, env));
      return text('EVENT_RECEIVED');
    }

    return text('not found', 404);
  },
} satisfies ExportedHandler<Env>;

async function processAll(events: MetaEvent[], env: Env): Promise<void> {
  if (!events.length) return;
  const store = frontDeskStore(env.DATABASE_URL);
  try { await store.ensureSchema(); } catch (e) { console.error('schema', e); return; }

  // One rate book and one policy read per delivery, not per message.
  const rates = (await store.rateBook().catch(() => null)) ?? DEFAULT_RATE_BOOK;
  const policy = (await store.loadPolicy().catch(() => null)) ?? DEFAULT_POLICY;

  for (const ev of events) {
    try { await processOne(ev, env, store, rates, policy); }
    catch (e) { console.error(`thread ${ev.psid}`, e); }
  }
}

async function processOne(
  ev: MetaEvent,
  env: Env,
  store: ReturnType<typeof frontDeskStore>,
  rates: typeof DEFAULT_RATE_BOOK,
  policy: typeof DEFAULT_POLICY,
): Promise<void> {
  if (ev.mid && (await store.alreadyHandled(ev.mid))) return;

  const existing = await store.loadThread(ev.psid);
  const session = existing?.session ?? newSession(ev.psid);

  // An image with no caption is still an inquiry - "here's my design, how
  // much?" arrives that way constantly. Give the brain something to read.
  const incoming = ev.text || (ev.attachments.length ? '[artwork attached]' : '');
  if (!incoming) return;

  await store.saveThread(env.META_PAGE_ID, session);
  await store.recordMessage(ev.psid, 'in', incoming, { mid: ev.mid, raw: ev });

  const out = handleMessage(session, incoming, { rates, policy, library: LIBRARY });
  await store.saveThread(env.META_PAGE_ID, session);

  const send: typeof sendText = sendText;
  const opts = { pageAccessToken: env.META_PAGE_TOKEN, graphVersion: env.GRAPH_VERSION };

  const deliver = async (part: { text: string; sendPolicy: FrontDeskReply['sendPolicy']; reason: string }) => {
    if (part.sendPolicy === 'auto') {
      const r = await send(ev.psid, part.text, opts);
      if (r.ok) {
        await store.recordMessage(ev.psid, 'out', part.text, { sendPolicy: 'auto', mid: r.mids[0] });
      } else if (OUTSIDE_WINDOW(r)) {
        // Not an error to retry. The conversation went cold; it needs a
        // human and an approved tag, so it goes to the queue.
        await store.queueDraft(ev.psid, 'review', part.text, '24-hour window closed - needs a tag', null);
      } else {
        console.error('send failed', r.error);
        await store.queueDraft(ev.psid, 'review', part.text, `send failed: ${r.error?.message}`, null);
      }
      return;
    }
    // Anything carrying a number waits for his tap.
    await store.queueDraft(ev.psid, part.sendPolicy, part.text, part.reason, out.reply.quote ?? null);
  };

  // The three dots, only when something is going out instantly.
  if (out.reply.sendPolicy === 'auto') {
    await sendTyping(ev.psid, opts);
  }

  await deliver({ text: out.reply.customerText, sendPolicy: out.reply.sendPolicy, reason: out.reply.reason });
  if (out.reply.addendum) {
    await deliver(out.reply.addendum);
  }
}
