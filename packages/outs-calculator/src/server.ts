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
