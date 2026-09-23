# The full business cycle — what GumaPrint can and cannot do yet

_Written 2026-09-23, at the founder's request: review the whole app against
the complete business cycle, against the ambition to out-run every other
print provider on turnaround — quoting, mockups, production, delivery, all
of it, with AI capability in full display._

This is a review, so it is written to be useful rather than flattering.
The short version is at the top and the evidence is under it.

---

## 1. The headline

**The engine is excellent and it stops at "here's your price."**

Everything built so far serves the half of the business that happens
*before* a client says yes. That half is genuinely strong — the dieline
reader, the nester, the mockup, the rate book with its audit trail, the
anomaly guard. Several of those are better than what a local competitor
could buy.

The half that happens *after* a client says yes does not exist in code at
all. Not partially. There is no order, no job record, no payment state,
no production status, no delivery, no reorder. The only two tables that
exist in the database are `rate_book` and `rate_audit`.

PP-003 — *"no system of record: job knowledge scatters and dies"* — is
marked **P0** in the ledger, was raised by the founder mid-interview as a
live wound, and has a complete feature spec written for it. None of it is
built. The spine of the whole product is the one thing missing.

## 2. The evidence: one conversation, five messages

Run against the real Front Desk, 2026-09-23. Client messages on the left
of each block; what the system actually sends back underneath.

```
CLIENT  hi po, magkano ang cake box 10x10x5?
SHOP    [asks for quantity — good, correct, instant]

CLIENT  5000 pcs
SHOP    "...₱53.00 per piece / ₱265,000 total ... Would you like to proceed?"

CLIENT  ok sige po, tara. saan ako magbabayad?        ← YES. AND: where do I pay?
SHOP    "Narito po ang quotation: ... ₱53.00 kada piraso ...
         Gusto niyo po bang ituloy?"                   ← re-sends the same quote

CLIENT  nabayaran ko na po, kelan matatapos?           ← I already paid. When is it done?
SHOP    "Depende po sa dami... Ilan po ang kailangan ninyo?"   ← asks for the quantity
                                                          it already has

CLIENT  nasaan na po yung order ko?                    ← where is my order?
SHOP    "Narito po ang quotation: ... Gusto niyo po bang ituloy?"  ← re-sends it again
```

The Front Desk asks **"Would you like to proceed?"** and has no handler
for the answer. `reply.ts:250` composes the question; nothing in
`frontDesk/` parses an acceptance. The most valuable message a client
will ever send falls through to the default branch, which re-quotes.

That is the review in one screen. Everything below is detail.

## 3. Stage by stage

| # | Stage | State | Where it lives |
|---|---|---|---|
| 1 | Lead arrives (Messenger) | **partial** — brain done, transport not connected; threads are an in-memory `Map` | `server.ts:57` |
| 2 | Intake / spec extraction | **built**, and good — Taglish, slots fill across turns, 19 tests | `frontDesk/parse.ts` |
| 3 | Style gallery / style pick | **missing** — spec'd in QUOTE-FLOW-SPEC stages 1–2; `library.json` has `styles: 0` | — |
| 4 | Dieline | **built** for reading DXF/PDF; generation is Style A only | `dieline/`, `styleA.ts` |
| 5 | Nesting / route choice | **built** for one SKU per sheet; mixed-SKU and non-rectangular not done | `nest/` |
| 6 | 3D mockup | **built** geometry, two skins; no artwork on panels, no tray/crash-lock | `mockup/foldModel.ts` |
| 7 | Quote | **built**; **UNVERIFIED at volume** (+44% at 5,000 pcs, ENGINE-VALIDATION-PLAN case 2) | `quote.ts` |
| 8 | **Client accepts → order exists** | **missing** | — |
| 9 | Artwork upload, proof, approval | **missing** | — |
| 10 | Operator dispatch & production tracking | **missing** — OPERATOR-NETWORK.md is a design doc with zero code behind it | — |
| 11 | QC / delivery | **missing** — delivery is a ₱1,000 flat cost line, not a tracked event | — |
| 12 | Payment (50% DP / 50% on completion) | **missing** — the policy is a number in `policy.ts`, nothing records whether it was paid | — |
| 13 | Job record / reorder in one click | **missing** — PP-003 | — |
| 14 | Follow-up on silent threads | **missing** — specified as PP-001 AI upgrade #5 | — |

Four built, two partial, eight missing. The missing eight are, without
exception, the stages where money changes hands.

## 4. On the turnaround claim, honestly

The ambition is to beat every other provider on turnaround. It is worth
separating what that means to a client from what has been built.

A client's turnaround is **inquiry → boxes in hand**. On the founder's own
lead-time narration that is roughly 10–20 days: prepress and CTP, offset
1–3 days, lamination, stamping, diecut, gluing 2–3 days, QA, delivery.

Quoting used to take 45 minutes to 2 days of that span. It now takes
about two minutes. That is a real win and it is the right first win — but
measured against the full cycle it compresses **well under 1%** of the
elapsed time. The other 99% is still coordinated by hand, over Messenger
and phone calls, exactly as it was in 2014, and — critically — is
*invisible*: no one, founder included, can currently answer "where is job
X" from the system.

So the honest position today:

- **"We answer in seconds, at 2am, in Taglish"** — true, and defensible
  the moment Messenger is connected. This is the real weapon.
- **"We quote in minutes, not days"** — true for small runs, not yet
  trustworthy at volume.
- **"Fastest turnaround end to end"** — not yet supported by anything in
  the repo. Nothing in the system touches production time.

The asymmetry worth pressing is not quoting speed. It is:

1. **Never losing a lead** (PP-001 — the faucet, hundreds lost historically)
2. **Never losing a job's record** (PP-003)
3. **Margin protection** — the nester finding 3 beds per parent where a
   naive packer finds 2 is a 50% paper swing that a competitor quoting by
   feel simply eats

Those are durable. Quote speed alone is copyable.

## 5. Defects found while reading

**D1 — the CLI's anomaly guard is the decoration, not the guard.**
`cli.ts:68` calls `anomalyCheck(lib, kw, req.quantity, q.quotePerPc)` and
omits the `size` argument, so the terminal falls back to the wide keyword
band — ₱4–₱75 for "perfume box", which approves literally anything. The
server (`server.ts:99`) and the Front Desk (`reply.ts:255`) both pass the
size and get the tight band. One-argument fix; the CLI is the surface the
founder actually runs `npm run demo` on.

**D2 — no acceptance intent.** Section 2. The highest-value message in
the funnel is unhandled.

**D3 — the volume error now reaches a customer-facing draft.** The Front
Desk composed **₱53.00/pc** for a 10×10×5 pastry box at 5,000. The
founder's own historical ladder for that exact box is **₱30**. This is the
known parent-sheet/route divergence from ENGINE-VALIDATION-PLAN case 2,
but it has now travelled from a test file into a message addressed to a
client. It is held for approval, so it would be caught — but it means the
`review`/`hold` tiers can never be relaxed for volume work until route
selection lands. Worth stating plainly in FRONT-DESK.md.

**D4 — the thread loses its language.** First reply English, every reply
after it Taglish, same client, same thread. `isTaglish` is evaluated per
message rather than sticking to the thread once established.

**D5 — a restart drops every live negotiation.** Threads and the approval
queue are in-memory (`server.ts:57`). Today that is a simulator detail.
The day Messenger is connected it becomes: restart the server, lose every
half-finished sale in flight. This must land before the transport does,
not after.

## 6. What to build, in order

The order matters more than the list, so the reasoning is attached.

**1. The order and the job record (PP-003).** Acceptance intent in the
Front Desk, plus `client` / `job` / `job_event` tables next to
`rate_book`. A quote that is accepted becomes a job; every subsequent
thing — payment, artwork, dispatch, delivery, reorder — is an event on
that job. This is one schema and a parser change, and it is the difference
between a quoting tool and a business.

*Why first:* everything upstream currently feeds a bucket with no bottom.
Improving intake, or the gallery, or the mockup, increases the number of
clients who say yes to a system that cannot hear yes.

**2. Persist the Front Desk** — threads and the approval queue into Neon.
Small, and strictly required before step 3.

**3. Connect Messenger.** The Meta paperwork (app, page token, App Review
for `pages_messaging`, business verification) is slow and independent —
**start it today, in parallel with 1 and 2**, because it is calendar time,
not work. But do not go live until 1 and 2 are done. Going live first
means a system that can take an inquiry and cannot take a sale.

**4. Payment and production state.** DP received, artwork approved,
on press, finishing, ready, delivered. Six states on the job record.
This is what makes "where is my order?" answerable, and it is the first
thing that touches actual turnaround rather than quoting turnaround.

**5. The volume route.** One founder answer probably unlocks the whole
curve — see section 7.

**6. Style gallery and style DB.** QUOTE-FLOW-SPEC stages 1–2, using his
own printed boxes as the catalogue. High conversion value, but it feeds
the top of a funnel that should have a bottom first.

## 7. The single question that unlocks the most

From ENGINE-VALIDATION-PLAN case 2, still open:

> For a 10×10×5 pastry box at 5,000 pcs — **which press and which parent
> sheet did that job actually run on, and what was the paper price per
> sheet at that size?**

The engine models one parent (43×31) and one route regardless of quantity,
which is why its price barely falls with volume (₱54.90 → ₱41.75) while
his real ladder halves (₱55 → ₱28). That one answer is the difference
between an engine that is trustworthy under ~2,000 pcs and one that is
trustworthy everywhere — and volume work is where the margin is.

## 8. What I would argue against

The natural next move is more intelligence: a language model over the
Front Desk, the auto call-center, a fifth pillar. The pillars are already
ahead of the business — there is a 3D mockup engine and a guillotine
nester sitting on top of a system that cannot record a sale.

The gap is not intelligence. It is a table with orders in it.

---

## Appendix — what was verified for this review

- `npx vitest run` — **109 passed / 109**, 14 files. Green.
- `npm run demo` — golden case quotes ₱7.85/pc (₱7.05 plus the ₱3,000 new
  blade the CLI adds by default; the regression tests pin the ₱7.05 repeat
  case with `newDie: false`). Not a regression.
- Front Desk driven through the five-message script in section 2 against
  the live module.
- Database surface: `grep` for table definitions across `src/` and `db/`
  returns `rate_book` and `rate_audit` only.
- Working tree clean at `b72e9a5` apart from a line-ending change in
  `README.md`.

_This document stays in the private repo. It contains cost lines, margin
policy and client pricing history, and is not material to publish._
