# Connecting the Front Desk to Messenger — run book

_Started 2026-09-23. Decisions: the **existing D2C page** (6K followers,
12 years of inquiry history — real leads from day one), and a
**Cloudflare Worker** as the endpoint rather than a tunnel to the PC,
because "we answer in seconds, 24/7" is not a promise a laptop can keep._

## Where this stands

| piece | state |
|---|---|
| Front Desk brain | done (19 tests) — unchanged by this work |
| Brain runs without a filesystem | **done** — 18 modules, no `node:fs`, one package |
| Threads survive a restart / a stateless edge | **done** — `db/frontdesk.sql`, `src/frontDeskStore.ts` |
| Webhook contract (handshake, signature, payload) | **done** — `src/meta/webhook.ts`, 15 tests |
| Send API call | **done** — `src/meta/send.ts`, 10 tests |
| The Worker itself | **done** — `apps/frontdesk-worker`, 11 tests, bundles at 78 KiB gzipped |
| Deployed + secrets set | founder — see "Deploying" below |
| Meta app, tokens, App Review | **founder — in progress** |

**The page is confirmed:** Direct2Consumer Printing Services,
6K followers, Page ID `110922527073646`. The username slug still reads
`jdbenzatamaraw` from a rename, and the page **category is still "Travel
service"** with a travel bio. Fix both before submitting App Review — a
reviewer opens the page to check it matches what the app claims to do.

## Why the brain had to move off the disk first

A Cloudflare Worker has no filesystem and keeps nothing between requests.
Two messages from the same client can land on two different machines on
two continents. The Front Desk was reading `library.json`, `rates.json`
and `policy.json` off disk and holding threads in a JavaScript `Map` —
none of which survives that.

The seams were already there: `compose()` has always accepted `policy`,
`rates` and `library` as options; the disk reads were only fallbacks. So
the change was to delete the fallbacks and let the host supply them —
`libraryFs.ts` for Node, Neon for the edge. `quoteJob()` likewise no
longer reaches for `data/rates.json`; callers pass the book in.

A side benefit worth naming: the tests no longer depend on a gitignored
file. `quoteJob()` used to fall back to whatever `data/rates.json`
happened to hold, so a rate edited in the console could silently change
what the suite proved.

## The tables

`npm run db:push` now creates the rate book **and** the Front Desk:

- `fd_thread` — one row per conversation, keyed by Meta's PSID. The slots
  are the intake, as jsonb so the parser can grow without a migration.
  `last_language` lives here, not per message, which fixes the thread that
  flipped from English to Taglish mid-conversation.
  A nullable `job_id` is declared now so the lead → job link (PP-003)
  needs no migration later.
- `fd_message` — every message both ways, forever. This is the record
  PP-003 says the business has never had.
  `mid` carries a **unique index**: Meta retries any webhook it believes
  failed, and without that the client gets answered twice.
- `fd_draft` — the approval queue, off the heap at last. `auto` replies
  never enter this table.
- `shop_policy` — MOQ, lead time, hours. In the database because the
  Worker cannot read the founder's disk.

## What the webhook guarantees

`src/meta/webhook.ts` is pure functions, so the whole contract with Meta
is tested without Meta:

- **Handshake** — echo `hub.challenge` only when `hub.verify_token`
  matches; refuse when our own token is unset, so an unconfigured
  deployment is closed rather than open.
- **Signature** — HMAC-SHA256 over the **raw** body via Web Crypto (not
  `node:crypto`, so the same code runs at the edge and in the tests),
  compared in constant time. A plain `===` leaks how many leading bytes
  matched, which is exactly the oracle a forger wants. The body must be
  the raw bytes: re-serialising a parsed object will not reproduce Meta's
  spacing and every signature would fail.
- **Echo suppression** — our own outbound messages come back as
  `is_echo`. Left in, the Front Desk answers itself in a loop.
- **Bare attachments are kept** — "here's my design, how much?" often
  arrives as an image with no caption. That is an inquiry.

## Founder checklist (Meta side)

1. Confirm **admin** (not editor) on the D2C page; note the **Page ID**.
2. developers.facebook.com → Create App → type **Business**.
3. Settings → Basic → link the Business Account; start **Business
   Verification** now — it is the slowest step.
4. Add Product → **Messenger** → Access Tokens → add the D2C page →
   generate the **Page Access Token**.
5. Invent a **verify token** — any random string; it is ours, not Meta's.
6. App Review → request **`pages_messaging`** and
   **`pages_manage_metadata`**.

**Standard Access needs no review.** Anyone with a role on the app — the
founder — can message the page and get answered the moment the Worker is
up. Advanced Access is only for the public, so the whole loop can be
proven while the review runs.

Secrets go in with `wrangler secret put`, which prompts in his own
terminal. They are never pasted into a chat, a file or the repo.

## Deploying

`wrangler dev` does not run from the mounted sandbox shell — it fetches
Cloudflare's `Request.cf` object through a proxy that refuses it, and
workerd dies. Same egress boundary as Neon. Run these in **your own**
PowerShell:

```
cd "D:\All Apps\GumaPrint\apps\frontdesk-worker"
npm install
npx wrangler deploy
```

Then the four secrets, one at a time. Each prompts for the value — it is
typed into the terminal, never written to a file or into a chat:

```
npx wrangler secret put META_APP_SECRET
npx wrangler secret put META_VERIFY_TOKEN
npx wrangler secret put META_PAGE_TOKEN
npx wrangler secret put DATABASE_URL
```

`DATABASE_URL` is the same Neon string already in `.env.local`.

Check it came up — this reports readiness by secret NAME and never
echoes a value:

```
curl https://gumaprint-frontdesk.<your-subdomain>.workers.dev/
```

`{"ready": true}` means all four are set. Then add the custom domain by
uncommenting the `routes` line in `wrangler.jsonc` and deploying again,
and give Meta `https://frontdesk.guma.one/webhook` as the callback with
the verify token you generated.

Meta calls that URL the moment you save it and expects the challenge
echoed back, so **the Worker must be deployed before the webhook screen
will accept anything.**

## What the Worker guarantees

- **200 within 500ms**, with the thinking deferred to `waitUntil`. Meta
  allows five seconds before it retries; computing a quote — blank, nest,
  route, cost lines — can take longer than that. Backwards, this means
  Meta retries and the client gets answered twice.
- **Unsigned, forged and tampered bodies are all rejected 401**, each
  pinned by its own test. The URL is public; the signature is the door.
- **Events from any other page are ignored and logged.** If the wrong page
  is ever connected we find out from the logs, not from a stranger being
  quoted for boxes.
- **A malformed body still returns 200** — never make Meta retry something
  that will fail identically next time.
- The health endpoint reports missing secrets **by name**, never by value.

## Next

1. **Before Advanced Access is granted: the order record.**
   `BUSINESS-CYCLE-REVIEW.md` §2 shows the Front Desk cannot yet hear a
   client say yes — it re-sends the quotation instead. Going public before
   then means a system that can take an inquiry and not a sale.
2. The approval queue needs a surface. Drafts now land in `fd_draft`, but
   the console still reads the old in-memory queue.
3. Thread language is stored (`fd_thread.last_language`) but the brain
   still decides per message — defect D4 is half fixed.
