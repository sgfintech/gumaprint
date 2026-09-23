# HANDOFF — GumaPrint — 2026-09-23 — Messenger connectivity

_Continues `HANDOFF-2026-08-27-GUMAPRINT.md` (rev 7). Read that first for
the engine, the pillars and the pain-point ledger. This one covers a
single session: reviewing the whole app, then wiring the AI Front Desk to
the real Facebook page._

## 1. Where things stand in one paragraph

The Front Desk is **deployed and configured** at `https://frontdesk.guma.one`,
answering for **Direct2Consumer Printing Services**. All four secrets are
set, the health endpoint reports `ready: true`, and Meta's webhook
handshake has passed. **No inbound message has been tested yet** — that is
the very next thing to do. Nothing from this session is committed.

## 2. What was built

**A full review first** — `BUSINESS-CYCLE-REVIEW.md`. The finding that
should drive the next phase: the engine is excellent and it stops at
"here's your price". Of fourteen stages from inquiry to reorder, four are
built, two partial, eight missing — and the missing eight are all the
stages where money changes hands. The Front Desk literally cannot hear a
client say yes; §2 has the transcript.

**The brain is now runtime-agnostic.** `library.ts` and `quote.ts` no
longer read from disk; the filesystem loaders moved to `libraryFs.ts` and
the callers pass what they used to fall back on. `rateShape.ts` carries
the pure rate conversion out of `rateStore.ts`. The Messenger path is 18
modules with **zero Node built-ins** and one package
(`@neondatabase/serverless`), which is what lets it bundle for a Worker.
Side benefit: the tests no longer depend on a gitignored `data/rates.json`.

**Front Desk state lives in Neon** — `db/frontdesk.sql`,
`src/frontDeskStore.ts`. Tables `fd_thread`, `fd_message`, `fd_draft`,
`shop_policy`. `npm run db:push` creates them alongside the rate book.
`fd_message.mid` has a unique index because Meta retries webhooks and
without it the client gets answered twice. `fd_thread.job_id` is declared
and null so the lead → job link (PP-003) needs no migration.

**The Meta adapter** — `src/meta/webhook.ts` (handshake, HMAC signature,
payload parsing) and `src/meta/send.ts` (Send API, 2000-char splitting,
24-hour window). Both pure, both tested without Meta.

**The Worker** — `apps/frontdesk-worker/`. Answers 200 in under 500ms and
defers the thinking to `waitUntil`, because Meta retries after 5 seconds
and a quote takes longer than that. Rejects unsigned, forged and tampered
bodies. Ignores events from any page other than the configured one.

**145 tests green** (134 engine + 11 Worker), `tsc` clean.

## 3. The Meta setup, as it actually ended up

| thing | value |
|---|---|
| Page | Direct2Consumer Printing Services |
| Page ID | `110922527073646` |
| Page username | `d2cprintonline` (was `jdbenzatamaraw`) |
| App | GumaPrint, `1087587517530866` |
| Business portfolio | Rekta Marketplace, `785676095198615` |
| System user | GumaPrint Front Desk, `61594610043877` |
| Page permission granted | **Messages and calls only** |
| Worker | `gumaprint-frontdesk` at `frontdesk.guma.one` |
| Webhook | Page object; `messages`, `messaging_postbacks` |

**The token is a business system user page token.** It never expires, it
belongs to the business rather than to the founder's personal login, and
its only power on that page is sending and receiving messages. This is
better than what was originally planned — a token derived from a personal
account would have been weaker on all three counts.

Secrets live in Cloudflare (`wrangler secret put`), never in the repo:
`META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_TOKEN`, `DATABASE_URL`.

## 4. THE NEXT THING TO DO

Start `npx wrangler tail` in `apps/frontdesk-worker`, then message the
page from a Facebook account with a role on the app (Standard Access
covers this; App Review is not needed to test).

- **Partial spec** — *"hi po, magkano ang cake box?"* → expect an instant
  intake reply asking for size and quantity.
- **Complete spec** — *"cake box 10x10x5, 1000pcs"* → **expect silence.**

That second case is a **known defect, not a mystery**. When every slot is
filled the whole reply is a quotation, which is `hold` tier, so the Worker
queues it and sends nothing. `FRONT-DESK.md` says the instant reply must
never be held behind a price — the `addendum` mechanism in `reply.ts`
exists for exactly this split but is not used on that path. It matters
because the complete opener is the commonest one in the real inbox, and
silence there is PP-001 reintroduced. **Fix in the reply composer, not the
Worker.**

## 5. Open items

1. **The order record** (`BUSINESS-CYCLE-REVIEW.md` §6.1). Acceptance
   intent + `client`/`job`/`job_event` tables. Do this before Advanced
   Access lets real customers in.
2. **The `hold`-only silence** above.
3. **Approval queue UI** — drafts land in `fd_draft`; the console still
   reads the old in-memory queue.
4. **Page metadata** — the page is still categorised **Travel service**
   with a travel bio, left over from the JD Benz Adventures rename. Fix
   before submitting App Review; a reviewer opens the page to check it
   matches what the app claims.
5. **App Review** for `pages_messaging` + `pages_manage_metadata`
   (Advanced Access). Slow, human-reviewed — start early.
6. `GRAPH_VERSION` is `v23.0`; Meta's webhook fields default to `v26.0`.
   One line in `wrangler.jsonc` plus a redeploy.
7. Thread language is stored (`fd_thread.last_language`) but the brain
   still decides per message — the flip from English to Taglish mid-thread
   is only half fixed.

## 6. Traps this session hit, so the next one does not

- **Five Meta apps on one account.** Every dashboard defaults to whichever
  app was last opened, and every screen looks identical. An App Secret
  from ChatSGG paired with GumaPrint's App ID gives `Error validating
  client secret`, which names neither. **Always confirm the App ID on the
  same page you copy the secret from:** `developers.facebook.com/apps/<id>/settings/basic/`
- **The Graph API Explorer cannot reach a business-owned page.** Correct
  app, correct scopes, `/me/accounts` returns an empty list and no error.
  Business-owned assets need a **system user**, not personal consent. If
  `/me/accounts` is empty once, stop and check the portfolio — do not
  keep re-granting permissions.
- **`wrangler secret put` uploads an empty string and reports "Success".**
  `$page.access_token` on a null `$page` is empty; it happened three
  times. Guard the upload: `if ($page) { ... } else { "STOP" }`.
- **Business Settings URLs without `?business_id=` silently switch
  portfolio.** The header changes and you read the wrong portfolio's
  assets. Always pin the id.
- **`npm install` run from the device bridge writes POSIX shims into a
  Windows folder** — no `.cmd` files, so `npx wrangler` reports "not
  recognized". Install from the founder's own PowerShell.
- **PowerShell 5.1**: no `&&`, and `else` on its own line does not parse
  interactively. Keep `if/else` on one line.
- **`wrangler dev` does not run from the sandbox** — it fetches
  Cloudflare's `Request.cf` through a proxy that refuses it and workerd
  dies. Same egress boundary as Neon. Run it on the founder's machine.

## 7. Uncommitted

Everything from this session. Working tree was clean at `b72e9a5` before
it started.

```
git status
git add -A
git commit -m "feat(frontdesk): answer Messenger at the edge - Worker, Neon state, Meta adapter"
```

The repo still has **no GitHub remote**. Thirty-odd commits, one disk.
Given the library was rebuilt once already after being lost, this is
worth fixing.
