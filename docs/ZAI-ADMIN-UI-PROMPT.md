# Prompt for z.ai — reimagine the GumaPrint admin console

> Paste everything below this line into z.ai, with the repo attached or checked out.

---

You are taking over the **user interface and experience of the GumaPrint admin console**. The backend is
real, tested and in daily use. The console on top of it is functional but plain: nine hand-written HTML
pages that grew one feature at a time. Your job is to make it a place the founder *enjoys* opening every
day, one that shows him how much his business now runs by itself and makes every action feel quick and sure.

**You have full creative freedom.** The layout, navigation, visual language, typography, colour, motion,
information hierarchy, how pages are split or merged, dashboards, empty states, mobile behaviour, whether
it stays plain HTML or moves to a framework: all yours. Nothing about the current look is sacred. Below is
what the system **does**, so you can design around the real work instead of the current screens.

## Who uses it

**Sam Gamo, founder of GumaPrint** (formerly Direct2Consumer Printing Services, Manila). He has 12 years
of making custom printed packaging: cake boxes, clamshells, cosmetic boxes, pastry boxes. He owns **no
presses**. Every job is routed to a vetted network of press operators, finishing operators (lamination,
stamping, emboss, diecut, gluing) and paper suppliers. His edge is knowledge: costing, gang-up layouts
(fitting box blanks onto 43×31-inch parent sheets), and supplier relationships.

He's rebuilding the business as **GumaPrint**, with AI doing everything except the parts only he can do.
He works on a Windows PC and mostly lives on his phone (Messenger and Telegram). He's not a developer; he
runs commands when told to. He thinks in pesos (₱), pieces, large sheets, runnings and suppliers. Customers
and suppliers speak **Taglish** (Tagalog-English); he reads it natively.

What he wants from the console: see what the AI did, step in only where needed, and trust the numbers.

## How it runs today

- `cd "D:\All Apps\GumaPrint\packages\outs-calculator"` then `npm run admin` → **http://localhost:4311** (local only).
- Server: `packages/outs-calculator/src/server.ts`, a zero-dependency Node `http` server. It serves the
  pages in `apps/admin/` and a JSON API. Env comes from `.env.local` at the repo root (`DATABASE_URL`
  for Neon Postgres, `TELEGRAM_BOT_TOKEN`).
- Storage: **Neon Postgres** when `DATABASE_URL` is set and reachable, otherwise a local JSON rate file
  (`data/rates.json`). The console must keep working, and say so clearly, when Neon is unreachable.
- A **Cloudflare Worker** (`apps/frontdesk-worker`, at `frontdesk.guma.one`) is the always-on half. It
  answers the Facebook Page's Messenger, receives Telegram messages from suppliers, pages the founder on
  Telegram (bot **@gumaprintbot**), and runs hourly follow-ups. The console reads and writes the same Neon
  tables the Worker uses.
- Current pages in `apps/admin/`: `index.html` (launcher), `live.html`, `frontdesk.html`, `quote.html`,
  `rate-book.html`, `mockup.html`, `price-checks.html`, `orders.html`.

## What the backend does — feature by feature

### 1. The AI Front Desk (Messenger → quotation)
Customers message the Facebook Page. The Worker replies in seconds, in Taglish. It collects the spec
(box type, L×W×H in inches, quantity, material, window, finishing, whether they have a design, needed-by
date) and asks follow-ups for what's missing. Then it runs the **pricing engine** and writes a **draft
quotation**. Nothing priced goes to a customer without the founder:
- **hold**: the job needs his **gang-up** (manual by his decision). The Worker pages him on Telegram with
  a short summary and the held quotation.
- **review**: the engine is unsure (stale rates, unusual size, outside the historical price band).
- **human**: the customer asked for a person.

Each draft carries an **engine briefing**: spec, layout, paper, every cost line with its basis,
warnings, the historical price band, and window/design/timing notes.
- API: `GET /api/live/inbox` (threads), `GET /api/live/thread?psid=` (conversation + briefing + drafts),
  `POST /api/live/draft {id, status: approved|edited|discarded, by, text}`.
- `POST /api/frontdesk`, `DELETE /api/frontdesk`: a local simulator to chat with the Front Desk without Messenger.
- `GET/POST /api/policy`: Front Desk policy (MOQ per product class, lead time min/max days, down payment %
  (50% DP / 50% on completion), and so on).

### 2. The pricing engine ("outs calculator")
Spec → box **blank** (flat die-cut shape) → how many **outs** fit on a running sheet → how many **large
sheets (43×31)** to buy → every process cost → **price per piece**. Built from the founder's own rules and
calibrated on his real jobs (clamshell 4,000 pcs: engine ₱66,007 vs his ₱64,836; 1,000 pcs: ₱23,252 vs ₱23,246).
Rules include:
- Box styles: tuck-end "style A" carton, **clamshell** (one blank, hinge on the long side, front lock, no
  glue), lid-and-base for cake boxes (coming).
- Process order: print → laminate → stamp/emboss → diecut → glue.
- Spoilage **allowance**: 100 large sheets up to 10,000 pcs, with a warning above that.
- Lamination is priced per square inch of the running sheet × every sheet bought. Press and diecut are
  tiered per 1,000 runnings (first 1k, then each succeeding 1k), counting only the sheets needed.
- **Minimum ₱850** per finishing process (diecut, lamination, stamping, emboss).
- Markup about ×1.5, rounded to ₱0.05. A historical **price band** from 121 past jobs flags anomalies.
- API: `POST /api/quote` (full costed quote), `GET /api/materials` (papers with price and stale flag).

### 3. The Rate Book (the cost truth)
Every number the engine uses: paper prices per large sheet (Foldcoate 18/20 sand, Carrier 18/20…), CTP
plates, press tiers per colour, diecut tiers and blades, lamination per sq in, stamping/emboss dies and
per-piece rates, gluing, delivery (Lalamove), minimums, allowance, margin and rounding. Each rate has a
**freshness** cadence (paper weekly, processes monthly, policy manual), a last-confirmed date, and a full
**audit trail** (who, when, why). The founder wants to recalibrate everything bi-weekly or monthly, and
wants separate lists for **paper materials** (types, thickness, prices) and **process tools**.
- API: `GET /api/rates`, `POST /api/rates` (set one rate, audited: key, value, by, why; "still the same"
  re-stamps the date), `DELETE /api/rates`, `POST /api/rates/replace` (JSON-file mode).

### 4. 3D mockup and dieline
Folds a box dieline in 3D, as a client view and as a die proof. It can also read an uploaded die file
(DXF/PDF) and fold that.
- API: `GET /api/mockup?…`, `POST /api/mockup/from-die`.

### 5. Supplier desk — price intelligence over Telegram
Suppliers are asked their current prices **by the bot, in Taglish**. Their replies become **proposed**
prices. **Only the founder's Approve writes to the Rate Book.** This is a hard rule.
- **Suppliers**: name, kind (paper, press, laminator, diecutter, blade, courier, other), contact person,
  mobile (SMS), Messenger, Viber, usual payment terms (advance GCash/bank, COD, credit terms, other), the
  rate-book items they can price, Telegram link status.
- **Invite links**: each supplier gets a private link, `t.me/gumaprintbot?start=<token>`. The console
  writes a ready Taglish invite (with the Telegram install link) and sends it via Messenger / Viber (copies
  the text and opens the chat) or SMS (pre-filled). When the contact presses START they're linked, and
  both sides get a confirmation. *New link* replaces the token when the contact person changes.
- **People who messaged the bot**: strangers not yet linked, which the founder can link by hand.
- **Ask**: pick a supplier and items (paper can be asked per piece or per ream; ream = 500 sheets) → the
  bot sends the question. **Ask all suppliers** runs the whole bi-weekly/monthly round in one tap.
- **Replies**: the bot reads free-form answers, including several prices in one message ("FC18 25, FC20
  28", "1. 25 2. 28", or bare numbers in order). Each proposal has a confidence %, a note explaining it,
  the supplier's raw words, and the old vs new rate. The founder can Approve, Approve a typed value, or Reject.
- **Prices by supplier**: the latest price per item per supplier next to the Rate Book, cheapest highlighted.
- **Follow-ups** (Worker, hourly 8am–8pm Manila): one polite nudge after 24h of silence; after 48h more
  the question expires and the founder is paged.
- API: `GET /api/price/state` → `{suppliers, checks, unlinked, board, rateKeys, telegram}`;
  `POST /api/price/supplier` (add, or update with `id`); `POST /api/price/invite {supplierId, reset?}` →
  `{link, install, message}`; `POST /api/price/ask {supplierId, items:[{key,label,unit}]}`;
  `POST /api/price/ask-all` → `{sent[], skipped[]}`; `POST /api/price/decide {id, status, by, value?}`.
- Check statuses: `pending → proposed | replied → approved | rejected | expired`.

### 6. Material orders (purchasing) over Telegram
The founder buys materials himself: **paper/board, corrugated/carton, PVC window film for cake boxes,
and "Other"** (a deliberate placeholder for whatever comes next). Paper is usually delivered **straight to
the press operator** running the job.
- Build an order: supplier, lines (category, item, size, qty, unit, unit price prefilled from that
  supplier's last price or the Rate Book), deliver-to (remembered history), needed-by date, payment terms,
  job/client reference, note → **preview** the Taglish order → **send** on Telegram as `PO #0003`.
- The bot reads supplier answers: "ok po, bukas 2pm" → **confirmed** with an ETA; "wala pong stock" →
  **declined**; "delivered na po" → flagged for the founder to verify. The founder's phone gets each one.
- Founder actions: mark confirmed, **Paid** (with a payment ref, which also tells the supplier to
  release), **Received/Delivered**, Cancel (tells the supplier), Reopen, re-order from another supplier,
  message the supplier about the order. Every order has a **timeline** of events.
- Unconfirmed orders get one nudge after 4 hours, and the founder is paged.
- API: `GET /api/po/state` → `{suppliers, orders, events, board, paper, deliverTo[], labels[], telegram}`;
  `POST /api/po/preview`; `POST /api/po/send`; `POST /api/po/action {id, action: confirmed|paid|delivered|cancelled|reopen, ref?, notify?}`;
  `POST /api/po/message {id, text}`.
- Order statuses: `sent → confirmed → paid → delivered → closed` (advance), or `confirmed → delivered →
  paid → closed` (COD/terms); also `declined`, `cancelled`.

### 7. The Telegram pager (founder's phone)
The founder's own chat with the bot gets: `GANG-UP NEEDED`, `REVIEW`, `HUMAN`, `PRICE REPLY`, `ORDER
REPLY`, `SUPPLIER LINKED`, `NO REPLY`, `ORDER NOT CONFIRMED`. The console is where he acts on them, so
think about how a page on his phone leads him to the right place in the console.

### 8. Knowledge the system keeps
- **Box Library**: 77 past jobs filed by family → style → size → quantity, with evidence (quoted
  price, date, client). It feeds the price band and "similar jobs".
- Calibration ledgers and plans live in `docs/`. Useful reading: `HANDOFF-2026-09-27.md`,
  `docs/PRICE-INTELLIGENCE-PLAN-2026-09-26.md`, `docs/GANGUP-ENGINE-PLAN-2026-09-25.md`,
  `docs/PACKAGING-STUDIO-PLAN-2026-09-26.md`, `docs/OPERATOR-NETWORK.md`, `docs/ADMIN-CONSOLE.md`.

### Coming next (design so these have somewhere to go)
Two-way approvals from Telegram; a production-order workflow (customer accepts → 50% down payment
proof → artwork/proof approval → dispatch to operators → stage tracking → balance → delivery → one-tap
reorder); materials and process-tools registries with price history; operator profiles with capacity and
back-ups; voice calls to suppliers (GumaDial); a Packaging Studio (dielines + 3D mockups for clients).
Customers pay by GCash, Maya, bank transfer, cash/COD and e-wallets/neobanks such as GoTyme.

## What must stay true (the only non-negotiables)

1. **Every existing API route and payload keeps working.** If you want a different shape, change
   `src/server.ts` too, and keep the test suites green (`npm test` in `packages/outs-calculator` and in
   `apps/frontdesk-worker`).
2. **Human-in-the-loop rules stay:** supplier prices never reach the Rate Book without the founder's
   approval; priced drafts never reach a customer without it; gang-up stays his.
3. **No secrets in the browser.** Tokens stay in `.env.local` and the server; never print them.
4. The bot's **Taglish message texts** are written server-side on purpose. Show and preview them, but
   don't rewrite them without flagging it.
5. It must still start with `npm run admin` on Windows, from a fresh `npm install`, with no extra steps,
   and degrade gracefully when Neon or the bot token is missing.

## What we'd love back

- Your redesigned console, implemented, with a short note on the idea behind it.
- A list of backend gaps you ran into (data you wished an endpoint returned, actions that should exist).
  The founder wants to go back and forth, polishing the backend as the UI reveals what's missing.
- Anything that would make the founder feel, when he opens it: *"it's working for me."*
