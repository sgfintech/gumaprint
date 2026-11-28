// GumaPrint admin server - zero dependencies, offline, local only.
//   npm run admin      ->  http://localhost:4311
//
// Serves the admin pages and a small JSON API so the browser console
// reads and writes data/rates.json directly (no download/re-upload), and
// so the quote wizard runs the real engine.

import { ENV_FILES } from './env.js';   // must come first: loads ../../.env.local
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { loadStore, saveStore, seedStore, setRate, removeRate, toRateBook, reviewDue, type RateStoreFile, type Cadence } from './rateStore.js';
import { hasNeon, loadStoreDb, setRateDb, removeRateDb, reviewDueDb, ensureSchema } from './neonStore.js';
import { quoteJob, type QuoteRequest } from './quote.js';
import { findSimilar, anomalyCheck } from './library.js';
import { loadLibrary } from './libraryFs.js';
import { handleMessage, newSession, policyGaps, type FrontDeskSession } from './frontDesk/index.js';
import { loadPolicy, patchPolicy } from './frontDesk/policyStore.js';
import { foldModelFromSpec, foldModelFromDieline } from './mockup/foldModel.js';
import { analyzeDxf, analyzePdf } from './dieline/analyze.js';
import { frontDeskStore } from './frontDeskStore.js';
import { approveDraft } from './frontDesk/approve.js';
import { sendText } from './meta/send.js';
import { priceCheckStore } from './priceCheck/store.js';
let BOT_NAME: string | null = null;
import { composeAsk, type PriceUnit } from './priceCheck/parse.js';
import { purchaseStore } from './purchase/store.js';
import { composeOrder, poNumber, type PoLine, type PayTerms } from './purchase/po.js';
import { sendTelegram } from './telegram/notify.js';

const PORT = Number(process.env.PORT ?? 4311);
const STORE = process.env.GUMAPRINT_RATES ?? 'data/rates.json';
const WEB = resolve(process.cwd(), '../../apps/admin');

// Neon if DATABASE_URL is set AND reachable; otherwise the local JSON
// file. A network hiccup must never take the admin console down - it
// degrades to the file store and says so loudly.
let NEON = hasNeon();
let neonError = '';
if (NEON) {
  try { await ensureSchema(); }
  catch (e) {
    NEON = false;
    neonError = e instanceof Error ? (e.message || String(e)) : String(e);
  }
}
if (!NEON && !existsSync(STORE)) { saveStore(STORE, seedStore()); console.log(`Seeded ${STORE}`); }

// One storage interface, two backends.
const store$ = {
  async load(): Promise<RateStoreFile> { return NEON ? loadStoreDb() : loadStore(STORE); },
  async due() { return NEON ? reviewDueDb() : reviewDue(loadStore(STORE)); },
  async set(key: string, value: number, by: string, why?: string, cadence?: Cadence) {
    if (NEON) return setRateDb(key, value, by, why, cadence);
    saveStore(STORE, setRate(loadStore(STORE), key, value, by, why, cadence));
  },
  async remove(key: string, by: string) {
    if (NEON) return removeRateDb(key, by);
    saveStore(STORE, removeRate(loadStore(STORE), key, by));
  },
};

// Front Desk threads live in memory for the simulator; the Meta adapter
// will swap this for a table keyed by the real Messenger thread id.
const threads = new Map<string, FrontDeskSession>();

const MIME: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const json = (res: import('node:http').ServerResponse, code: number, body: unknown) => {
  const s = JSON.stringify(body);
  res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s) });
  res.end(s);
};
const readBody = (req: import('node:http').IncomingMessage) =>
  new Promise<string>((ok, err) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => ok(b)); req.on('error', err); });

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const path = url.pathname;
  try {
    // ---------- API ----------
    if (path === '/api/rates' && req.method === 'GET') {
      const store = await store$.load();
      return json(res, 200, { store, due: await store$.due(), backend: NEON ? 'neon' : 'file', neonError });
    }
    if (path === '/api/rates' && req.method === 'POST') {
      // { key, value, by, why, cadence } - one edit, audited
      const { key, value, by, why, cadence } = JSON.parse(await readBody(req));
      await store$.set(key, Number(value), by || 'admin', why, cadence);
      return json(res, 200, { ok: true, store: await store$.load(), due: await store$.due(), backend: NEON ? 'neon' : 'file' });
    }
    if (path === '/api/rates' && req.method === 'DELETE') {
      const { key, by } = JSON.parse(await readBody(req));
      await store$.remove(key, by || 'admin');
      return json(res, 200, { ok: true, store: await store$.load(), due: await store$.due(), backend: NEON ? 'neon' : 'file' });
    }
    if (path === '/api/rates/replace' && req.method === 'POST') {
      // whole-file save (used by the offline file workflow)
      const store = JSON.parse(await readBody(req)) as RateStoreFile;
      saveStore(STORE, store);
      return json(res, 200, { ok: true });
    }
    if (path === '/api/quote' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req)) as QuoteRequest & { like?: string };
      const rates = toRateBook(await store$.load());
      const q = quoteJob({ ...body, rates });
      let band = null;
      try {
        const lib = loadLibrary();
        const sizeStr = `${body.spec.L}x${body.spec.W}x${body.spec.H}`;
        band = anomalyCheck(lib, body.like || 'box', body.quantity, q.quotePerPc, sizeStr);
        const sims = findSimilar(lib, body.like || 'box', body.quantity, 5)
          .map((j) => ({ product: j.product, size: j.size_as_written, qty: j.qty, price: j.price_per_pc ?? j.price }));
        return json(res, 200, { quote: q, band, comparables: sims });
      } catch { return json(res, 200, { quote: q, band, comparables: [] }); }
    }
    // ---------- Front Desk (PP-001) ----------
    if (path === '/api/frontdesk' && req.method === 'POST') {
      const { threadId, clientName, text } = JSON.parse(await readBody(req));
      const id = String(threadId || 'sim');
      if (!threads.has(id)) threads.set(id, newSession(id, clientName));
      const session = threads.get(id)!;
      const rates = toRateBook(await store$.load());
      const policy = loadPolicy();
      // The brain no longer reaches for disk itself, so the Node host
      // hands it the library. Optional: no library, no history band.
      let library; try { library = loadLibrary(); } catch { /* optional */ }
      const out = handleMessage(session, String(text ?? ''), { rates, policy, library });
      return json(res, 200, {
        reply: out.reply,
        parsed: out.parsed,
        slots: session.slots,
        turns: session.turns,
        policyGaps: policyGaps(policy),
      });
    }
    if (path === '/api/frontdesk' && req.method === 'DELETE') {
      const { threadId } = JSON.parse(await readBody(req));
      threads.delete(String(threadId || 'sim'));
      return json(res, 200, { ok: true });
    }
    if (path === '/api/policy' && req.method === 'GET') {
      const policy = loadPolicy();
      return json(res, 200, { policy, gaps: policyGaps(policy) });
    }
    if (path === '/api/policy' && req.method === 'POST') {
      const patch = JSON.parse(await readBody(req));
      const policy = patchPolicy(patch);
      return json(res, 200, { ok: true, policy, gaps: policyGaps(policy) });
    }

    // ---------- Mockup (pillar 3) ----------
    if (path === '/api/mockup' && req.method === 'GET') {
      const L = Number(url.searchParams.get('L') ?? 3.5);
      const W = Number(url.searchParams.get('W') ?? 2.36);
      const H = Number(url.searchParams.get('H') ?? 4.14);
      const unit = (url.searchParams.get('unit') ?? 'in') as 'in' | 'cm';
      return json(res, 200, foldModelFromSpec({ L, W, H, unit }));
    }
    if (path === '/api/mockup/from-die' && req.method === 'POST') {
      // { file: "<path to a .dxf or .pdf on this machine>" }
      const { file } = JSON.parse(await readBody(req));
      const f = String(file);
      const a = f.toLowerCase().endsWith('.dxf')
        ? analyzeDxf(readFileSync(f, 'utf8'), f)
        : analyzePdf(readFileSync(f), f);
      return json(res, 200, { analysis: a, model: foldModelFromDieline(a) });
    }

    // ---- Live: what the Messenger Front Desk is doing right now (Neon) ----
    // The founder watches this while a Telegram test runs: the thread, the
    // briefing the brain wrote, the engine's cost lines, and the draft he
    // approves or discards. Read-through to the same tables the Worker writes.
    if (path.startsWith('/api/live')) {
      if (!NEON) return json(res, 503, { error: 'Live needs DATABASE_URL (Neon). The Worker writes there; the file store has no conversations.' });
      const live = frontDeskStore(process.env.DATABASE_URL as string);
      if (path === '/api/live/inbox' && req.method === 'GET') {
        return json(res, 200, { threads: await live.inbox(50), drafts: await live.recentDrafts(50) });
      }
      if (path === '/api/live/thread' && req.method === 'GET') {
        const psid = url.searchParams.get('psid') ?? '';
        return json(res, 200, { psid, messages: await live.messages(psid) });
      }
      if (path === '/api/live/draft' && req.method === 'POST') {
        const { id, status, by, text } = JSON.parse(await readBody(req)) as { id: number; status: 'approved' | 'discarded' | 'edited'; by?: string; text?: string };
        const who = by || 'founder';
        if (!['approved', 'edited', 'discarded'].includes(status)) {
          return json(res, 400, { error: `unknown decision "${status}"` });
        }
        // Edit: keep the draft pending so the edit is still one tap from being
        // sent. (It used to be filed as 'edited', which removed the Approve
        // button and made the edit impossible to send.)
        if (status === 'edited') {
          if (!String(text ?? '').trim()) return json(res, 400, { error: 'the edited text is empty' });
          const draft = await live.editDraft(Number(id), String(text));
          if (!draft) return json(res, 409, { error: 'this draft is no longer pending - it was already decided, sent, or superseded' });
          return json(res, 200, { ok: true, draft });
        }
        // Approve: this is where the held reply actually reaches the client.
        // The Page token lives in the Worker as a Cloudflare secret; the
        // console needs its own copy in .env.local to send from here.
        if (status === 'approved') {
          const token = process.env.META_PAGE_TOKEN;
          if (!token) {
            return json(res, 409, {
              error: 'sending to Messenger needs META_PAGE_TOKEN in .env.local (the same Page token the Worker holds as a Cloudflare secret). Add it, restart the console (npm run admin), then approve again.',
            });
          }
          const out = await approveDraft({
            id: Number(id), by: who, text: text ?? null, store: live,
            send: (psid, body) => sendText(psid, body, {
              pageAccessToken: token,
              graphVersion: process.env.GRAPH_VERSION || 'v23.0',
            }),
          });
          if (!out.ok) return json(res, out.status === 'failed' ? 502 : 409, { error: out.error, result: out });
          return json(res, 200, { ok: true, result: out });
        }
        // Discard: pending only, so a stale tab cannot undo a sent reply.
        await live.decideDraft(Number(id), 'discarded', who);
        return json(res, 200, { ok: true });
      }
      res.writeHead(404); return res.end('not found');
    }

    // ---- Price checks: ask suppliers on Telegram, approve their replies ----
    // The bot's @name for invite links, asked once from Telegram.
    async function botUsername(token: string | undefined): Promise<string> {
      if (BOT_NAME) return BOT_NAME;
      if (token) {
        try {
          const r = (await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json()) as { ok: boolean; result?: { username?: string } };
          if (r.ok && r.result?.username) return (BOT_NAME = r.result.username);
        } catch { /* offline: fall back */ }
      }
      return process.env.TELEGRAM_BOT_USERNAME || 'gumaprintbot';
    }
    // ---- Price checks: ask suppliers on Telegram, approve their replies ----
    if (path.startsWith('/api/price')) {
      if (!NEON) return json(res, 503, { error: 'Price checks need DATABASE_URL (Neon).' });
      const pc = priceCheckStore(process.env.DATABASE_URL as string);
      await pc.ensureSchema();
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (path === '/api/price/state' && req.method === 'GET') {
        const store = await store$.load();
        const rateKeys = Object.entries(store.rates).map(([key, r]) => ({ key, value: r.value, unit: r.unit ?? null, confirmedAt: r.confirmedAt, stale: r.stale }));
        return json(res, 200, { suppliers: await pc.suppliers(), checks: await pc.checks(100), unlinked: await pc.unlinked(), board: await pc.priceBoard(), rateKeys, telegram: !!token });
      }
      if (path === '/api/price/supplier' && req.method === 'POST') {
        const body = JSON.parse(await readBody(req));
        if (body.id) {
          await pc.updateSupplier(Number(body.id), body);
          if (body.telegramChatId) await pc.forgetUnlinked(String(body.telegramChatId));
          return json(res, 200, { ok: true });
        }
        const id = await pc.addSupplier({ name: String(body.name), kind: String(body.kind || 'other'), telegramChatId: body.telegramChatId || null, telegramUsername: body.telegramUsername || null, phone: body.phone || null, messenger: body.messenger || null, viber: body.viber || body.phone || null, payTerms: body.payTerms || null, contactPerson: body.contactPerson || null, items: body.items || [], notes: body.notes || null });
        if (body.telegramChatId) await pc.forgetUnlinked(String(body.telegramChatId));
        return json(res, 200, { ok: true, id });
      }
      if (path === '/api/price/invite' && req.method === 'POST') {
        // The message the founder pastes into Messenger / SMS / Viber: install
        // Telegram first, then tap the supplier's own link and press START.
        const { supplierId, reset } = JSON.parse(await readBody(req)) as { supplierId: number; reset?: boolean };
        const sup = (await pc.suppliers()).find((s) => s.id === Number(supplierId));
        if (!sup) return json(res, 404, { error: 'no such supplier' });
        const invite = await pc.invite(sup.id, !!reset);
        const bot = await botUsername(token);
        const link = `https://t.me/${bot}?start=${invite}`;
        const install = 'https://telegram.org/dl';
        const message = [
          `Hi po${sup.contactPerson ? ' ' + sup.contactPerson : ''}! Si Sam po ito ng GumaPrint.`,
          'Para mas mabilis po ang pagtanong namin ng presyo, sa Telegram na po kami magme-message.',
          '',
          `1. Kung wala pa po kayong Telegram, i-download po dito: ${install}`,
          `2. Pagka-install, i-tap po ito at pindutin ang START: ${link}`,
          '',
          'Sasagot po agad ang GumaPrint assistant para kumpirmahin. Salamat po!',
        ].join('\n');
        return json(res, 200, { ok: true, link, install, message, reset: !!reset });
      }
      if (path === '/api/price/ask-all' && req.method === 'POST') {
        // The bi-weekly / monthly round: every linked supplier, every item on
        // their list, except what they have not answered yet.
        if (!token) return json(res, 400, { error: 'TELEGRAM_BOT_TOKEN is not in .env.local - the console cannot send.' });
        const store = await store$.load();
        const open = new Set((await pc.checks(500)).filter((c) => c.status === 'pending').map((c) => `${c.supplierId}|${c.itemKey}`));
        const sent: string[] = []; const skipped: string[] = [];
        for (const sup of (await pc.suppliers()).filter((s) => s.active)) {
          const items = sup.items.filter((i) => !open.has(`${sup.id}|${i.key}`));
          if (!sup.telegramChatId || !items.length) { skipped.push(`${sup.name} (${!sup.telegramChatId ? 'not linked' : 'nothing new to ask'})`); continue; }
          const text = composeAsk(sup.contactPerson || sup.name, items);
          const r = await sendTelegram(text, { botToken: token, chatId: sup.telegramChatId });
          if (!r.ok) { skipped.push(`${sup.name} (Telegram: ${r.error})`); continue; }
          await pc.createChecks(sup.id, items.map((i) => ({ ...i, currentValue: store.rates[i.key]?.value ?? null })), text);
          sent.push(`${sup.name}: ${items.length} item${items.length > 1 ? 's' : ''}`);
        }
        return json(res, 200, { ok: true, sent, skipped });
      }
      if (path === '/api/price/ask' && req.method === 'POST') {
        if (!token) return json(res, 400, { error: 'TELEGRAM_BOT_TOKEN is not in .env.local - the console cannot send.' });
        const { supplierId, items } = JSON.parse(await readBody(req)) as { supplierId: number; items: { key: string; label: string; unit: PriceUnit }[] };
        const sup = (await pc.suppliers()).find((s) => s.id === Number(supplierId));
        if (!sup) return json(res, 404, { error: 'no such supplier' });
        if (!sup.telegramChatId) return json(res, 400, { error: `${sup.name} has no Telegram chat linked yet - they must message the bot first, then link them below.` });
        const store = await store$.load();
        const text = composeAsk(sup.contactPerson || sup.name, items);
        const r = await sendTelegram(text, { botToken: token, chatId: sup.telegramChatId });
        if (!r.ok) return json(res, 502, { error: `Telegram refused: ${r.error}` });
        const ids = await pc.createChecks(sup.id, items.map((i) => ({ ...i, currentValue: store.rates[i.key]?.value ?? null })), text);
        return json(res, 200, { ok: true, ids, text });
      }
      if (path === '/api/price/decide' && req.method === 'POST') {
        const { id, status, by, value } = JSON.parse(await readBody(req)) as { id: number; status: 'approved' | 'rejected'; by?: string; value?: number };
        const c = await pc.decide(Number(id), status, by || 'founder', value);
        if (c && status === 'approved' && c.proposedValue != null) {
          // The only path from a supplier's words into the rate book: the
          // founder's tap, audited like every other edit.
          await store$.set(c.itemKey, c.proposedValue, by || 'founder', `supplier reply #${c.id} (${c.supplierName}): "${c.replyText}"`);
        }
        return json(res, 200, { ok: true, check: c });
      }
      res.writeHead(404); return res.end('not found');
    }

    // ---- Purchase orders: paper, board, corrugated, PVC... ordered on Telegram ----
    if (path.startsWith('/api/po')) {
      if (!NEON) return json(res, 503, { error: 'Purchase orders need DATABASE_URL (Neon).' });
      const pc = priceCheckStore(process.env.DATABASE_URL as string);
      const po = purchaseStore(process.env.DATABASE_URL as string);
      await pc.ensureSchema(); await po.ensureSchema();
      const token = process.env.TELEGRAM_BOT_TOKEN;
      type Draft = { supplierId: number; lines: PoLine[]; deliverTo: string; neededBy: string | null; payTerms: PayTerms; jobRef: string | null; notes: string | null };
      const clean = (b: Draft): Draft => ({
        supplierId: Number(b.supplierId),
        lines: (b.lines || []).filter((l) => l.label && Number(l.qty) > 0).map((l) => ({ category: l.category || 'other', label: String(l.label).trim(), size: l.size ? String(l.size).trim() : null, qty: Number(l.qty), unit: String(l.unit || 'pcs'), unitPrice: l.unitPrice === null || l.unitPrice === undefined || (l.unitPrice as unknown) === '' ? null : Number(l.unitPrice), note: l.note ? String(l.note) : null })),
        deliverTo: String(b.deliverTo || '').trim(), neededBy: b.neededBy || null, payTerms: (b.payTerms || 'advance') as PayTerms,
        jobRef: b.jobRef ? String(b.jobRef) : null, notes: b.notes ? String(b.notes) : null,
      });
      if (path === '/api/po/state' && req.method === 'GET') {
        const orders = await po.list(100);
        const store = await store$.load();
        const paper = Object.entries(store.rates).filter(([k]) => k.startsWith('paper:')).map(([k, r]) => ({ key: k, label: k.slice(6), value: r.value }));
        return json(res, 200, {
          suppliers: await pc.suppliers(), orders, events: await po.events(orders.map((o) => o.id)),
          board: await pc.priceBoard(), paper, telegram: !!token,
          deliverTo: [...new Set(orders.map((o) => o.deliverTo).filter(Boolean))].slice(0, 20),
          labels: [...new Set(orders.flatMap((o) => o.lines.map((l) => l.label)))].slice(0, 50),
        });
      }
      if (path === '/api/po/preview' && req.method === 'POST') {
        const d = clean(JSON.parse(await readBody(req)));
        const sup = (await pc.suppliers()).find((s) => s.id === d.supplierId);
        if (!sup) return json(res, 404, { error: 'pick a supplier' });
        return json(res, 200, { text: composeOrder({ id: 0, contact: sup.contactPerson, ...d }).replace('PO #0000', 'PO #(number on send)') });
      }
      if (path === '/api/po/send' && req.method === 'POST') {
        if (!token) return json(res, 400, { error: 'TELEGRAM_BOT_TOKEN is not in .env.local - the console cannot send.' });
        const d = clean(JSON.parse(await readBody(req)));
        const sup = (await pc.suppliers()).find((s) => s.id === d.supplierId);
        if (!sup) return json(res, 404, { error: 'pick a supplier' });
        if (!sup.telegramChatId) return json(res, 400, { error: `${sup.name} is not on Telegram yet - send them their invite link first (Price checks → Suppliers).` });
        if (!d.lines.length) return json(res, 400, { error: 'add at least one item with a quantity' });
        if (!d.deliverTo) return json(res, 400, { error: 'where should it be delivered?' });
        const id = await po.create(d);
        const text = composeOrder({ id, contact: sup.contactPerson, ...d });
        const r = await sendTelegram(text, { botToken: token, chatId: sup.telegramChatId });
        if (!r.ok) { await po.setStatus(id, 'cancelled', 'console', `Telegram refused: ${r.error}`); return json(res, 502, { error: `Telegram refused: ${r.error}` }); }
        await po.markSent(id, text);
        return json(res, 200, { ok: true, id, text });
      }
      if (path === '/api/po/action' && req.method === 'POST') {
        const { id, action, ref, notify } = JSON.parse(await readBody(req)) as { id: number; action: 'confirmed' | 'paid' | 'delivered' | 'cancelled' | 'reopen'; ref?: string; notify?: boolean };
        const o = await po.setStatus(Number(id), action, 'founder', ref || null);
        // Tell the supplier when it matters to them: paid (so they release) or cancelled.
        if (o && notify && token && (action === 'paid' || action === 'cancelled')) {
          const sup = (await pc.suppliers()).find((s) => s.id === o.supplierId);
          if (sup?.telegramChatId) {
            const t = action === 'paid'
              ? `Good day po! Bayad na po ang ${poNumber(o.id)}${ref ? ` (ref ${ref})` : ''}. Pakideliver na lang po sa ${o.deliverTo}. Salamat po!`
              : `Good day po! Pasensya na po — cancelled na po ang ${poNumber(o.id)}. Salamat po sa pag-asikaso.`;
            const r = await sendTelegram(t, { botToken: token, chatId: sup.telegramChatId });
            if (r.ok) await po.event(o.id, 'bot', 'message', t);
          }
        }
        return json(res, 200, { ok: true, order: o });
      }
      if (path === '/api/po/message' && req.method === 'POST') {
        if (!token) return json(res, 400, { error: 'TELEGRAM_BOT_TOKEN is not in .env.local - the console cannot send.' });
        const { id, text } = JSON.parse(await readBody(req)) as { id: number; text: string };
        const o = await po.get(Number(id));
        const sup = o && (await pc.suppliers()).find((s) => s.id === o.supplierId);
        if (!o || !sup?.telegramChatId) return json(res, 404, { error: 'order or supplier chat not found' });
        const r = await sendTelegram(String(text), { botToken: token, chatId: sup.telegramChatId });
        if (!r.ok) return json(res, 502, { error: `Telegram refused: ${r.error}` });
        await po.event(o.id, 'founder', 'message', String(text));
        return json(res, 200, { ok: true });
      }
      res.writeHead(404); return res.end('not found');
    }

    if (path === '/api/materials' && req.method === 'GET') {
      const book = toRateBook(await store$.load());
      return json(res, 200, Object.entries(book.paperPerLarge).map(([name, r]) => ({ name, price: r.value, stale: r.stale })));
    }

    // ---------- static ----------
    const file = path === '/' ? 'index.html' : path.slice(1);
    const full = join(WEB, file);
    if (!full.startsWith(WEB) || !existsSync(full)) { res.writeHead(404); return res.end('not found'); }
    const buf = readFileSync(full);
    res.writeHead(200, { 'content-type': MIME[extname(full)] ?? 'application/octet-stream' });
    return res.end(buf);
  } catch (e) {
    return json(res, 500, { error: e instanceof Error ? e.message : String(e) });
  }
});

server.listen(PORT, () => {
  console.log(`\n  GumaPrint admin  ->  http://localhost:${PORT}`);
  console.log(`  rate book store  ->  ${NEON ? 'NEON postgres (DATABASE_URL)' : resolve(STORE)}`);
  if (neonError) {
    console.log('\n  ! DATABASE_URL is set but Neon could not be reached:');
    console.log(`  !   ${neonError.split('\n')[0]}`);
    console.log('  ! Running on the local file store instead. Rates edited now');
    console.log('  ! live in data/rates.json; run  npm run db:push  once the');
    console.log('  ! network is back to move them into Neon.\n');
  }
  console.log(`  pages            ->  ${WEB}`);
  if (ENV_FILES.length) console.log(`  env loaded from  ->  ${ENV_FILES.join(', ')}`);
  console.log('  (Ctrl+C to stop)\n');
});
