# AI Front Desk — answering Messenger at chat speed (PP-001)

_Added 2026-08-28. Try it now: `npm run admin`, then
**http://localhost:4311/frontdesk.html** — type as if you were a client._

PP-001 is the lead faucet: inquiries came in through the D2C Facebook page,
Messenger is synchronous, the shop was not, and **hundreds of potential
clients died in the inbox**. Ad money paid for each lead twice — once to
Meta, once in lost revenue.

The Front Desk answers instantly. What it is allowed to say without you is
the whole design.

## The three send tiers

| tier | what it carries | who sends it |
|---|---|---|
| **auto** | acknowledgement, intake questions, MOQ/lead time **you have set**, sample handling | goes out instantly, no approval |
| **review** | the indicative band from your 121-job history | held, unless you switch on auto-send for bands |
| **hold** | a firm engine quote | **always** waits for your tap |

The important part: **the instant reply is never held behind a price.**
When a message would carry a number, the number is split off into a
second message. The client always gets an answer in seconds; only the
peso figure waits for you.

Most of PP-001 is solved by the `auto` tier alone. The lead stops dying in
silence, the spec gets collected in one message instead of twenty, and by
the time you open the thread the job is already specified.

## It never invents your business

Anything you have not told it, it does not guess. Ask it the MOQ before
you have set one and it says *"let me confirm the minimum order and come
right back"* — then flags the thread for you. Same for lead time and
attended hours. A wrong MOQ quoted at chat speed is worse than the silence
we are fixing.

Set them in the **Shop policy** panel on the Front Desk page: MOQ per
product class, lead-time band, down payment %, quote validity, hours. The
panel lists what is still blank as **needs you**.

## What it reads

Rule-based, not a language model — it runs in milliseconds, offline, free,
on every inbound, and every rule is pinned by a test against your real
inbox openers. A wrong number here becomes a wrong price, and the price
path must never depend on something that cannot be tested.

It handles Taglish and English, and replies in whichever the client used:

```
"Hi hm packaging?"                          -> price intent, product only
"magkano po ang cake box 10x10x5, 1000pcs?" -> product + LxWxH + qty, all of it
"L=4, W=4.2, H:5 inches"                    -> labelled dims, unit stated
"box 12 x 8 x 20 cm, 500 pieces"            -> cm honoured
"need 2M pcs boxes 4x4x5"                   -> 2,000,000
"MOQ details and quotation for this design" -> price lane + MOQ ack + artwork noted
```

Dimensions are consumed before quantity is hunted, so `10x10x5, 1000pcs`
reads 1,000 — not 10. When no unit is given it assumes **inches** (your
suppliers' vocabulary) and says so on the draft.

Slots fill across turns. "pa quote ng cake box" → "10 x 10 x 5 inches" →
"1000 pcs" produces a quote on the third message, and nothing already
given is ever erased by a later message.

## Your briefing

Every held draft comes with the numbers behind it: blank size, bed,
beds per 43×31 and the cut pattern, sheets to buy, every cost line with
its basis, stale rates, and the anomaly band. Plus two warnings when they
apply:

- `layout was estimated, not ganged by you` — the auto layout is a
  bounding-box estimate, not your Illustrator gang-up
- `you have priced THIS EXACT SIZE before and the engine disagrees`

That second one is new and it earns its place — see below.

## The anomaly guard got teeth

The old guard compared a quote against every job matching a keyword. For
"cake box" that band is ₱1–₱75, which approves everything.

It now looks for the **same size at the quantity asked**: exact tier if you
priced one, otherwise interpolated between the tiers that bracket it. On
the 10×10×5 pastry box at 5,000 pcs the wide band said *in-band*; the tight
band says **ABOVE-BAND — you charged ₱30, the engine says ₱43.20**.

That is the difference between a guard and a decoration.

## Connecting the real Messenger

The brain is done and testable without Meta. The transport is the part
that needs you, and it is paperwork, not code — worth starting in parallel:

1. **Meta Business Suite** → confirm you still admin the D2C page (or the
   new GumaPrint page, if you rebrand it there).
2. **developers.facebook.com** → create an app, type **Business**.
3. Add the **Messenger** product → link the page → generate a **Page
   Access Token**.
4. App Review: request `pages_messaging` and `pages_manage_metadata`.
   This is the slow step — business verification can take days.
5. A public HTTPS URL for the webhook. The admin server is local-only by
   design, so this needs either a tunnel (ngrok/cloudflared) while
   testing, or a small hosted endpoint that forwards to the engine.
6. Webhook subscribe to `messages` and `messaging_postbacks`; set a
   verify token; Meta signs each call with `X-Hub-Signature-256`.

Bring back the **App ID**, **App Secret**, **Page ID**, **Page Access
Token** and **verify token** and the adapter is a short piece of work:
verify the signature, map `sender.id` to a thread, call `handleMessage`,
send the `auto` reply through the Send API, queue `review`/`hold` for you.

**Note Meta's 24-hour rule:** outside the 24 hours since a client's last
message you may only send under an approved message tag. That is another
reason the instant `auto` reply matters — it keeps the window open.

## Not yet done

- The approval queue is per-session in memory. It moves to Neon with the
  Messenger adapter, so drafts survive a restart.
- Every reply above is deterministic. A language model belongs on top of
  these slots — tone, odd phrasing, reading an attached artwork — and
  never underneath the price.
- Auto call-center (WhatsApp / Viber / Telegram to operators and paper
  suppliers) is the next pain point after this one.
