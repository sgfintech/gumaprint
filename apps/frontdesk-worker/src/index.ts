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
import { sendTelegram, formatFlag, formatHeldReply, type FlagKind } from '../../../packages/outs-calculator/src/telegram/notify.js';
import { priceCheckStore } from '../../../packages/outs-calculator/src/priceCheck/store.js';
import { handleTelegramInbound, type TelegramUpdate } from '../../../packages/outs-calculator/src/priceCheck/inbound.js';
import { composeReminder } from '../../../packages/outs-calculator/src/priceCheck/parse.js';
import { purchaseStore } from '../../../packages/outs-calculator/src/purchase/store.js';
import { composeOrderReminder, poNumber } from '../../../packages/outs-calculator/src/purchase/po.js';
import libraryJson from '../../../docs/library.json';
import { PRIVACY_HTML } from './privacy.js';

const LIBRARY = libraryJson as unknown as Library;

export interface Env {
  DATABASE_URL: string;
  META_APP_SECRET: string;
  META_VERIFY_TOKEN: string;
  META_PAGE_TOKEN: string;
  META_PAGE_ID: string;
  GRAPH_VERSION: string;
  /** The founder's pager (decision 2026-09-26: gang-up stays his; the
   *  system flags him on Telegram whenever a draft needs it). Optional -
   *  without both, drafts still queue and the log says the flag was skipped. */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  /** Telegram's webhook secret (X-Telegram-Bot-Api-Secret-Token). Set by
   *  `npm run telegram:webhook`. Without it the /telegram route is off. */
  TELEGRAM_WEBHOOK_SECRET?: string;
}

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain' } });

export default {
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(followUps(env).catch((e) => console.error('follow-ups', e)));
  },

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
        // The pager is optional; say whether it is wired, never what with.
        telegram: !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
      });
    }

    // --- privacy policy: Meta will not publish the app without one --------
    if (url.pathname === '/privacy' && req.method === 'GET') {
      return new Response(PRIVACY_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }

    // --- Telegram: supplier price replies (Price Intelligence, text path) --
    // Telegram POSTs every message the bot receives. The secret header is the
    // only proof it is Telegram; anything without it is dropped before the
    // body is read. The founder's own chat is ignored here (the pager is
    // one-way for now); suppliers' replies become PROPOSED prices in Neon.
    if (url.pathname === '/telegram' && req.method === 'POST') {
      if (!env.TELEGRAM_WEBHOOK_SECRET) return text('not configured', 404);
      if (req.headers.get('x-telegram-bot-api-secret-token') !== env.TELEGRAM_WEBHOOK_SECRET) return text('forbidden', 403);
      let update: TelegramUpdate;
      try { update = (await req.json()) as TelegramUpdate; } catch { return text('ok'); }
      ctx.waitUntil(processTelegram(update, env));
      return text('ok');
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

async function processTelegram(update: TelegramUpdate, env: Env): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN) return;
  const store = priceCheckStore(env.DATABASE_URL);
  const po = purchaseStore(env.DATABASE_URL);
  try { await store.ensureSchema(); await po.ensureSchema(); } catch (e) { console.error('price-check schema', e); return; }
  const tg = (chatId: string) => ({ botToken: env.TELEGRAM_BOT_TOKEN as string, chatId });
  let r;
  try { r = await handleTelegramInbound(update, store, env.TELEGRAM_CHAT_ID ?? null, po); }
  catch (e) { console.error('telegram inbound', e); return; }
  const senderChat = update.message ? String(update.message.chat.id) : null;
  if (r.replyText && senderChat) { const s = await sendTelegram(r.replyText, tg(senderChat)); if (!s.ok) console.error('telegram reply failed', s.error); }
  if (r.pageText && env.TELEGRAM_CHAT_ID) { const p = await sendTelegram(r.pageText, tg(env.TELEGRAM_CHAT_ID)); if (!p.ok) console.error('telegram page failed', p.error); }
  console.log('telegram inbound', r.kind, r.checkId ?? r.poId ?? '');
}

// Hourly, 8am-8pm Manila (wrangler.jsonc triggers): nudge suppliers who have
// not answered, once, and tell the founder about the ones that stay silent.
const PRICE_NUDGE_AFTER_H = 24;    // a price question unanswered for a day
const PRICE_GIVE_UP_AFTER_H = 48;  // ...and two more days after the nudge
const ORDER_NUDGE_AFTER_H = 4;     // an order not confirmed within 4 hours

async function followUps(env: Env): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.DATABASE_URL) return;
  const tg = (chatId: string) => ({ botToken: env.TELEGRAM_BOT_TOKEN as string, chatId });
  const page = async (t: string) => { if (env.TELEGRAM_CHAT_ID) await sendTelegram(t, tg(env.TELEGRAM_CHAT_ID)); };
  const pc = priceCheckStore(env.DATABASE_URL);
  const po = purchaseStore(env.DATABASE_URL);
  await pc.ensureSchema(); await po.ensureSchema();
  const suppliers = new Map((await pc.suppliers()).map((s) => [s.id, s]));

  const due = await pc.pendingOlderThan(PRICE_NUDGE_AFTER_H);
  const bySupplier = new Map<number, typeof due>();
  for (const c of due) bySupplier.set(c.supplierId, [...(bySupplier.get(c.supplierId) ?? []), c]);
  for (const [sid, checks] of bySupplier) {
    const s = suppliers.get(sid);
    if (!s?.telegramChatId) continue;
    const r = await sendTelegram(composeReminder(s.contactPerson, checks.map((c) => c.itemLabel)), tg(s.telegramChatId));
    if (r.ok) await pc.markReminded(checks.map((c) => c.id));
  }

  const expired = await pc.expireOlderThan(PRICE_GIVE_UP_AFTER_H);
  if (expired.length) {
    const lines = expired.map((c) => `${c.supplierName}: ${c.itemLabel}`);
    await page(`NO REPLY — price questions closed after a reminder\n${lines.join('\n')}\nAsk again or call them.`);
  }

  for (const o of await po.unconfirmedOlderThan(ORDER_NUDGE_AFTER_H)) {
    const s = suppliers.get(o.supplierId);
    if (!s?.telegramChatId) continue;
    const r = await sendTelegram(composeOrderReminder(s.contactPerson, o.id), tg(s.telegramChatId));
    if (r.ok) {
      await po.markReminded(o.id);
      await page(`ORDER NOT CONFIRMED — ${s.name} · ${poNumber(o.id)}\nSent ${ORDER_NUDGE_AFTER_H}+ hours ago; nudged them once. Call if it is urgent.`);
    }
  }
}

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
  const existing = await store.loadThread(ev.psid);
  const session = existing?.session ?? newSession(ev.psid);
  if (existing) {
    // A thread row means we have replied before: no second greeting, and
    // the language the thread opened in carries over.
    session.greeted = true;
    if (existing.language) session.language = existing.language;
  }

  // An image with no caption is still an inquiry - "here's my design, how
  // much?" arrives that way constantly. Give the brain something to read.
  const incoming = ev.text || (ev.attachments.length ? '[artwork attached]' : '');
  if (!incoming) return;

  await store.saveThread(env.META_PAGE_ID, session, session.language);
  // The insert IS the dedupe. Meta retries what it believes failed; the
  // unique index on fd_message.mid lets exactly one delivery of a message
  // through. Checking first (as this did) left a window where two
  // concurrent deliveries both saw "not handled" and both answered.
  const firstDelivery = await store.recordMessage(ev.psid, 'in', incoming, { mid: ev.mid, raw: ev });
  if (ev.mid && !firstDelivery) return;

  const out = handleMessage(session, incoming, { rates, policy, library: LIBRARY });
  await store.saveThread(env.META_PAGE_ID, session, session.language);

  // A revised spec makes every pending reply wrong. Expire the old ones
  // BEFORE the new price is queued, so the founder's queue only ever offers
  // a number that still applies to the job he is looking at.
  if (out.reply.sendPolicy === 'hold' || out.reply.addendum?.sendPolicy === 'hold') {
    await store.expirePendingDrafts(ev.psid);
  }

  const send: typeof sendText = sendText;
  const opts = { pageAccessToken: env.META_PAGE_TOKEN, graphVersion: env.GRAPH_VERSION };

  const deliver = async (part: { text: string; sendPolicy: FrontDeskReply['sendPolicy']; reason: string }) => {
    // An empty reply is the brain deliberately saying nothing (a human has
    // the thread). Never hand Meta an empty message.
    if (!part.text.trim()) return;
    if (part.sendPolicy === 'auto') {
      const r = await send(ev.psid, part.text, opts);
      // Whatever we do with a refusal next, it goes in the log first. A
      // silently queued draft is how the first live message vanished.
      if (!r.ok) console.error('send refused', JSON.stringify(r.error));
      if (r.ok) {
        // The founder's briefing rides with the record (PP-003): what the
        // brain wanted him to know, next to what it actually said.
        await store.recordMessage(ev.psid, 'out', part.text, { sendPolicy: 'auto', mid: r.mids[0], raw: { ownerNote: out.reply.ownerNote ?? null, reason: part.reason } });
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
    // Anything carrying a number waits for his tap - and the gang-up behind
    // that number is his, so the phone rings.
    const draftId = await store.queueDraft(ev.psid, part.sendPolicy, part.text, part.reason, out.reply.quote ?? null);
    await flag(part.sendPolicy === 'hold' ? 'gangup' : 'review', draftId, part.text, part.reason);
  };

  const flag = async (kind: FlagKind, draftId: number | null, customerText: string, reason?: string | null) => {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) { console.warn('telegram flag skipped: pager not configured'); return; }
    const input = { kind, draftId, psid: ev.psid, incoming, customerText, ownerNote: out.reply.ownerNote ?? null, reason: reason ?? null };
    const tg = { botToken: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID };
    const r = await sendTelegram(formatFlag(input), tg);
    if (!r.ok) { console.error('telegram flag failed', r.error); return; }
    // The quotation he calibrates against rides as a second message, so the
    // first stays readable at a glance.
    const held = formatHeldReply(input);
    if (held) { const h = await sendTelegram(held, tg); if (!h.ok) console.error('telegram held-reply failed', h.error); }
  };

  // "Can I talk to a person?" must reach the founder, and the approval
  // queue is the one inbox he reads today. It goes in as a TASK, not a
  // sendable draft: the handoff message was already sent on the auto path,
  // and the text of a task is his own note. Approving a task is refused -
  // otherwise clicking Approve would send his note to the client, or send
  // the same handoff twice.
  if (out.reply.needsHuman) {
    const reason = 'CLIENT ASKED FOR A HUMAN — take over this thread (bot is quiet on it for 24h)';
    const taskText = out.reply.ownerNote ?? reason;
    const draftId = await store.queueDraft(ev.psid, 'review', taskText, reason, null, 'task');
    await flag('human', draftId, out.reply.customerText, reason);
  }

  // The three dots, only when something is going out instantly.
  if (out.reply.sendPolicy === 'auto' && out.reply.customerText.trim()) {
    await sendTyping(ev.psid, opts);
  }

  await deliver({ text: out.reply.customerText, sendPolicy: out.reply.sendPolicy, reason: out.reply.reason });
  if (out.reply.addendum) {
    await deliver(out.reply.addendum);
  }
}
