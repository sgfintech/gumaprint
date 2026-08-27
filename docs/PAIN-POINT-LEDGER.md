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

*Next entry: PP-002 (awaiting founder).*
