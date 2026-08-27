# GumaPrint Pain-Point Ledger

Source of truth for GumaPrint requirements. Every entry is a real pain from
12 years of running D2C Printing Services (Puerto Princesa), told by the
founder, mapped to the PMOS feature that answers it and the AI upgrade that
goes beyond what software alone would do.

This ledger drives three things at once:

1. GumaPrint operating requirements (what the rebooted shop runs on)
2. PMOS build priorities (validated by a real provider — the founder)
3. The future PMOS subscription pitch to other print shops

Entry format: pain as lived → what it cost → root cause → PMOS feature →
AI upgrade → priority. Priority reflects how often and how hard it bit.

---

## PP-001 — Messenger inquiries outrun human response; leads die in the inbox

**Status:** captured 2026-08-27 · **Priority: P0 — this is the lead faucet**

### The pain as lived

Client acquisition ran through the D2C Facebook page (~6K followers). The
founder created a post, paid to boost it on a weekly basis, and potential
customers sent inquiries through Messenger — typically a bare "how much?" /
"hm packaging?". Messenger is synchronous but the shop was not: one person
with a press to run could not answer at chat speed, 9am–9pm, seven days of
threads. **Hundreds of potential clients were literally lost** to response
latency.

Evidence from the page inbox (reference screenshots, 2025–2026):

- "Hi hm packaging?" → generic auto-greeting → customer asks for a sample
  of box packaging with transparent front → thread stalls
- "please provide MOQ details and quotation for this design" (with attached
  label artwork + dimensions) → manual back-and-forth, manual intake form
  pasted into chat (Company Name / Address / ...)
- Threads tagged Intake / Priority / Follow up by hand in Meta Business
  Suite; ad account spending limit warnings while leads leak

### What it cost

- Ad spend paid weekly to *generate* inquiries that then died unanswered —
  paying for the lead twice: once to Meta, once in lost revenue
- Hundreds of lost customers over the years (founder's estimate)
- The 9am–9pm "online chat box" promise could only be kept by the founder
  personally being the chat box

### Root cause

1. **Quoting knowledge lived only in the founder's head** — no one else
   could answer "magkano?" correctly, so every inquiry queued on one person.
2. **No structured intake** — customers open with free-form questions;
   producing a quote requires spec (product, size, qty, material, finish,
   deadline, delivery), which had to be extracted by manual back-and-forth.
3. **The auto-reply didn't advance the sale** — it greeted, stated hours,
   and asked "how can we help", collecting nothing and pricing nothing.

### PMOS feature mapping

- **AI Front Desk (inquiry-to-quote agent)** on Messenger via the Meta
  Messenger Platform (page-connected bot; also covers Instagram DMs and
  WhatsApp through the same Business Suite). First PMOS module GumaPrint
  runs in production.
- Feeds the **PMOS quote pipeline**: every inquiry becomes a structured
  lead/quote record automatically — same pipeline that PrintAir
  opportunities (QMR inbox) land in. Two channels, one funnel.
- Prices against the **private rate book** (engine already supports 11 rate
  bases, sheet planning, minimums).

### AI upgrade (beyond plain chatbot/autoresponder)

1. **Instant, 24/7, in Taglish** — answers in seconds at 11pm on a Sunday,
   in the customer's own mix of Tagalog/English ("Hello mam, min. of 2 pcs
   po" energy, but always on).
2. **Conversational spec extraction** — asks only the questions the rate
   book needs for that product type; reads attached artwork/dimensions when
   present (the Maia Flora thread had 20mm×58mm×22mm labels attached — an
   AI intake reads that instead of asking again).
3. **Instant price or bounded estimate** — standard items priced on the
   spot from the rate book; complex jobs get a floor-to-ceiling estimate
   plus escalation to a human with the full spec already collected.
4. **MOQ and options handled natively** — MOQ questions were a recurring
   thread-starter; the agent answers them per product from the rate book.
5. **Follow-up on silent threads** — the "Follow up" tag becomes automatic:
   the agent re-pings a stalled thread once or twice, politely, instead of
   the lead rotting.
6. **Human handoff with context** — when the founder/staff steps in, the
   thread already carries structured spec + draft quote, not a cold "hm?".

### Guardrails / notes

- The agent must never invent a price: it quotes only what the rate book
  can compute, otherwise it estimates with an explicit range and escalates.
- Rate book stays private (ADR-0004): the agent uses it, never reveals it.
- GUMA ecosystem synergy: this is effectively **GUMA AI Messenger** applied
  to print — build it as a PMOS module, not a one-off page bot, so every
  future PMOS subscriber gets it against their own rate book.
- Metric to beat: time-to-first-meaningful-reply (target < 1 minute) and
  inquiry→quote conversion rate. Ad spend stays constant; captured leads
  should multiply.

---

## PP-002 — Quotation is owner-only and takes 45 minutes to 2 days

**Status:** captured 2026-08-27 · **Priority: P0 — the core bottleneck; the reason PMOS exists**

### The pain as lived

Once the client's spec was collected — boxes as H×L×W, fliers as H×L,
stickers by diameter — the price quotation could be produced by **only one
person: the owner**. Best case it took **45 minutes**; when he was not
physically in front of his computer, **up to 2 days**.

The manual pipeline, every single time:

1. Open **Adobe Illustrator** and *gang up* the job from the specs — lay
   the piece out on the running size to see how it fits.
2. Open the **Excel files** and hunt for the closest past project as a
   reference (e.g. a beauty-product box).
3. Feed the gang-up results back into the sheet: **number of outs** per
   running size, **number of large paper sheets** needed (43×31 — the
   supplier's large paper size).
4. **Re-confirm supplier pricing** — call/message the supplier to check
   whether the last quoted paper price still stands or they've repriced.
5. Calculate actual running pieces, re-run the Excel formulas, add the
   mark-up.
6. Excel yields the **price per piece / per box order**.
7. Send the quote back via Messenger, or email if the client prefers.

### What it cost

- 45 min – 2 days per quote × every inquiry that survived PP-001. The
  2-day tail is where customers walked (compounds directly with PP-001's
  lost-lead count).
- Zero delegation possible: the gang-up skill, the Excel formulas, the
  supplier rates, and the mark-up policy all lived in the owner's head and
  personal files. Quoting stopped whenever the owner was away — the
  business had a single point of failure and it was him.
- Supplier repricing risk: quote first, discover the paper price moved
  later → margin silently eaten.

### Root cause

1. **Outs/imposition computed by hand in Illustrator** — the geometric
   step (how many pieces fit a 43×31 sheet, with rotation) was manual CAD
   work for what is essentially arithmetic.
2. **Rate knowledge fragmented across personal Excel files** — priced by
   analogy to the "closest past project", not from a normalized rate book.
3. **Supplier prices had no freshness tracking** — every quote required a
   live re-confirmation because the sheet never knew when a price was last
   verified.
4. **No delegation boundary** — showing anyone the Excel meant showing
   them costs, supplier rates, and margins.

### PMOS feature mapping

- **Instant quote from the private rate book** — the PMOS pricing engine
  (11 rate bases, sheet planning, minimums, mark-up) is this Excel + its
  formulas, productized. Target: the 45-minute floor becomes < 1 minute
  for standard work.
- **Imposition / gang-up calculator** — compute outs automatically from
  piece dimensions + stock sheet size (43×31 and any other supplier
  sizes), with rotation, bleed, gripper and margins. *Engine gap
  identified: the current PMOS engine takes `outs` as an INPUT — this
  pain point says computing outs was ~half the manual work, so an outs
  calculator is a required engine extension, not a nice-to-have.*
- **Supplier price book with freshness** — per-material supplier prices
  carry a last-confirmed date; quotes flag when they rest on stale prices
  ("paper price last confirmed 34 days ago — reconfirm before committing").
- **Delegate without disclosure** — staff (or the PP-001 AI Front Desk)
  produce quotes against the rate book without ever seeing supplier
  costs or mark-up; the owner-only bottleneck dissolves without leaking
  the trade knowledge that took 12 years to build.
- **Quote history as the new "closest project"** — every quote is stored
  structured, so pricing-by-analogy becomes a searchable, priced catalog
  instead of an Excel archaeology dig.

### AI upgrade (beyond the engine)

1. **Spec → dieline inference for boxes** — H×L×W plus box style implies
   the unfolded blank size the gang-up actually needs; AI proposes the
   blank + layout, owner approves. (Fliers/stickers are trivial geometry;
   boxes are where Illustrator time went.)
2. **Anomaly guard** — the quote is sanity-checked against the history of
   similar jobs ("this came out 3× cheaper than every previous
   beauty-box quote — check the outs"). Catches the fat-finger that a
   tired owner at 11pm cannot.
3. **Supplier reprice assistant** — drafts the reconfirmation message to
   the supplier and updates the price book from the reply, keeping
   freshness dates current with near-zero owner effort.
4. **Away-from-desk quoting** — the whole pipeline runs from a phone chat
   with the AI Front Desk; "not physically in front of my computer" stops
   being a 2-day delay.

### Guardrails / notes

- Chains directly with PP-001: Front Desk collects spec → engine prices →
  quote goes back out via Messenger/email in the client's preferred
  channel. One pipeline, two pain points closed.
- The 43×31 sheet, outs-per-running-size, and closest-project workflow
  are exactly the vocabulary of the existing PMOS engine and its Amyzing
  regression suite — the founder's process independently validates the
  engine design, and the engine's `outs`-as-input shortcut is now a named
  gap with a real-world justification.
- Mark-up stays a private, owner-controlled knob — visible to no one,
  including staff and the AI's chat surface.
- **Founder addendum (2026-08-27):** not confident the current PMOS
  gang-up-to-calculation measures and architecture are accurate; they must
  be revisited and evaluated against actual records and tests before being
  relied on. → Formalized as `ENGINE-VALIDATION-PLAN.md` (engine treated as
  UNVERIFIED for GumaPrint until the validation gate passes).

---

## PP-003 — No system of record: job knowledge scatters and dies

**Status:** captured 2026-08-27 · **Priority: P0 — surfaced live, mid-interview**

### The pain as lived

While assembling the validation corpus, the founder went to supply the
exact specs (L×H×W) of a job he is STILL processing today — and could
not: *"since i don't have the system, that one imp thing is lost."*
Twelve years of jobs live fragmented across Messenger threads, Adobe
Illustrator/PDF files, Excel sheets, and memory. There is no single
place where a job's spec, quote, layout, sheet count, and price exist
together. When a thread scrolls away or a file's context is forgotten,
the job's knowledge is gone — even for active projects.

### What it cost

- Re-asking clients for details they already gave (looks unprofessional)
- Repeat orders cannot be repriced or rerun quickly — the "closest past
  project" hunt of PP-002 exists BECAUSE there is no record system
- The business's most valuable asset — 12 years of priced, produced,
  delivered jobs — is unqueryable
- Live demonstration: a current job's spec was unretrievable mid-task

### Root cause

Tools were channels and canvases (Messenger, Illustrator, Excel), never
a database. Nothing ever wrote a job record.

### PMOS feature mapping

- **Job record as the spine**: every job = one structured record (client,
  spec with units, style, blank, layout/outs, sheets, supplier prices
  used, quote, status, files attached). Created automatically by the
  AI Front Desk intake (PP-001) and the quote pipeline (PP-002) — the
  record is a BY-PRODUCT of quoting, zero extra data entry.
- **Files attach to the record**: die files, artwork, proofs live on the
  job, not in a folder graveyard.
- **Repeat order = one click**: recall record → refresh supplier prices
  (freshness dates, PP-002) → requote.

### AI upgrade

- **Artifact archaeology**: old .ai/PDF die files can be reverse-decoded
  (geometry → spec, blank, outs) to reconstruct records for past jobs —
  proven live on 2026-08-27, when the Kensotakara die file yielded the
  full spec (~L10×W7.5×H12.5 cm) that no record system held. The
  corpus for ENGINE-VALIDATION-PLAN can be built this way from files
  alone, without relying on memory.

---

*Next entry: PP-004 (awaiting founder).*
