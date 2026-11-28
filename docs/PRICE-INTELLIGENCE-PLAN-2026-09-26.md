# Price Intelligence — materials list, process/tool list, supplier calls (plan, 2026-09-26)

_Founder, after first seeing the admin console during the Telegram tests: review and
recalibrate every rate against current prices; keep a **separate price list for paper
materials** (types × thickness × price) and one for the **tools/processes**; and give
"GumaPrint Intelligence" the ability to **call suppliers itself** — mobile, landline,
Telegram or other — whenever a price needs setting or recalibrating, with the agent on
duty able to pick up the conversation once the supplier answers._

## 1. What exists and what changes

Today the rate book is one flat table (`rate_book`: key → value, unit, cadence,
confirmed date, source) plus an audit log. Paper lives in it as `paper:<name>` keys
(`paper:Foldcoate 18 sand` = ₱20.30/large, 2023, stale). That was right for August; it
is too flat for what the founder now wants: a material is a *thing* (kind, caliper,
sheet size, supplier, grain, finish) with a *price history*, not a key with a number.

Three registries replace the flat list, all in Neon, all edited in the console, all
read by the engine through the same `RateBook` the Worker already uses:

```
material_catalog      one row per stock the shop buys
  id, kind (Foldcoate | Carrier | C2S | chipboard | E-flute | window PET …),
  caliper (15/18/20 pt or gsm), sheet_w, sheet_l (43x31, 31x43, 22x28 …),
  finish (sand / gloss / kraft), grain, supplier_id, active
material_price        price history per material
  material_id, price_per_sheet, price_per_ream, moq, effective_from,
  source (founder | supplier-call:<call_id> | invoice:<ref>), confirmed_by, note

process_tool          one row per machine / operator / service the shop uses
  id, process (offset | lamination | diecut | stamping | emboss | gluing | window
      patching | delivery | CTP | blade), name ("19x28 GTO, Mang Rey"), owner/operator,
  max_sheet_w, max_sheet_l, gripper_in, colors, location, contact_id, active
process_rate          rate history per tool - the SHAPE is per process:
  tool_id, shape (per_1k_first | per_1k_succeeding | per_pc | per_sqin | per_sheet |
      per_plate | flat | minimum), value, qty_band_from, qty_band_to (for ladders),
  effective_from, source, confirmed_by

supplier              who to call
  id, name, kind (paper | press | laminator | diecutter | blade maker | courier …),
  phones[] (mobile / landline), telegram, viber, email, address, hours, language,
  contact_person, notes, last_called_at, reliability score
```

The engine keeps reading `RateBook` — a view assembled from *current* rows of these
tables (`effective_from <= today`, latest wins). Quantity-dependent factors (allowance,
press rate by sheet class, markup band) come from `process_rate` rows with a quantity
band instead of one number, which is the "ladder" the rate book lacked.

The existing Rate Book page becomes three tabs — **Materials**, **Processes & tools**,
**Policy** (margin, allowance, minimums, terms) — with the same freshness pills and
audit trail. Cadence per row (paper weekly, processes monthly) already exists.

## 2. Supplier price checks by phone — "GumaPrint Intelligence"

**Goal.** When a rate is due for review (its cadence expired) or the founder asks, the
system calls the supplier, asks for the current price of the specific items, and files
the answer as a *proposed* price for the founder to approve. Nothing enters the rate
book without his tap. If the supplier's answer needs judgement, the agent on duty joins
the call.

**This is GumaDial's job, not a new dialer.** GumaDial (AiPowerDialer) already has the
Asterisk core, the human-led AI screening layer, agent conference rooms, the AudioSocket
media gateway and the browser agent console in its approved plan. A supplier price check
is a small outbound campaign with a scripted goal and a structured result. GumaPrint
provides the *what* (which supplier, which items, which units); GumaDial provides the
*how* (dial, talk, hand over, record).

```
rate due / founder request
      │
      ▼
GumaPrint: price_check_request { supplier_id, items:[{material_id | tool_id, unit}], window }
      │  (HTTP to GumaDial's campaign API)
      ▼
GumaDial: outbound call  ── mobile / landline via SIP trunk
                          ── Telegram voice via the bot (the pager bot can call)
      │
      ├─ answered → AI screener (Taglish): identifies itself as GumaPrint's assistant,
      │   asks each item: "Magkano po ngayon ang Foldcoate 18, 43x31, per ream?",
      │   confirms unit and MOQ, reads the answer back, thanks.
      │   ── supplier says "kausapin ko yung tao" / price needs negotiation / anything
      │      off-script → **agent on duty** is rung into the conference and takes over;
      │      the AI keeps transcribing.
      │
      ├─ no answer / busy → retry rule (GumaDial's reschedule_lead)
      │
      ▼
result: { item, quoted_price, unit, moq, valid_until?, confidence, transcript, recording }
      │
      ▼
GumaPrint: material_price / process_rate row with source = supplier-call:<id>,
           status = PROPOSED  →  console shows "3 proposed prices from today's calls"
      │
      ▼
founder approves → effective_from = today → the engine prices with it on the next inquiry
```

**Guardrails (non-negotiable):**
- Proposed, never applied. A supplier's spoken number is evidence; the founder's tap
  makes it a rate.
- The AI says what it is at the start of the call and only asks prices of items the shop
  already buys from that supplier; it never negotiates or commits to an order.
- Calls only inside the supplier's stated hours; one attempt per item per cadence
  window; the founder can mark a supplier "call me, not the bot".
- Recording and transcript are kept with the proposed price (that is the audit source);
  the supplier is told the call is recorded.
- Confidence below a threshold (mumbled number, unit unclear) → flagged, not proposed.

**Channels.** Mobile/landline through GumaDial's SIP trunk (a PH trunk with local
numbers so suppliers see a Manila number). Telegram voice through the same bot that
pages the founder — suppliers on Telegram get a call from "GumaPrint Front Desk".
Viber is common with PH suppliers and has no public voice API; Viber stays text-only
(a message asking for the price list) or manual.

**Human "agent on duty".** Today that is the founder; later, whoever is logged into the
GumaDial agent console with the GumaPrint skill. The hand-over is GumaDial's existing
barge-in: the agent hears the last 20 seconds of transcript on the console, joins, the
AI mutes. Same mechanism as the SafeGuard screening layer.

**Text first, voice second.** Half the price checks can be done without a call: a
Telegram/Viber/SMS message "Good morning po, current price of FC18 43x31 per ream?" and a
parser for the reply. Cheaper, no telephony to build, and it produces the same proposed
row. Build the message path first; the voice path rides on GumaDial when its media
gateway is up.

## 3. Order of work

| step | what | why first |
|---|---|---|
| 1 | Founder reviews the console; recalibrates rates by hand against current prices (the 9 lines already listed in the calibration doc) | engine prices with today's numbers during the remaining Telegram tests |
| 2 | `material_catalog` + `material_price`; Materials tab; migrate the four `paper:` keys | the paper line is the largest cost line on every job |
| 3 | `process_tool` + `process_rate` with quantity bands; Processes tab; migrate the process keys; allowance/press/markup become ladders | the "changes with quantity" factors he asked for |
| 4 | `supplier` registry; "due for review" list per supplier; **text-message price check** (Telegram/Viber/SMS) → proposed rows → approve in console | most of the value, no telephony |
| 5 | GumaDial campaign API + AI screener script for price checks; barge-in to the agent on duty; Telegram voice | the call the founder described |

Steps 2–4 fit inside Phase 0 of the Packaging Studio plan (they *are* the "full-cycle
rate book"). Step 5 is a GumaDial deliverable that GumaPrint consumes.

## 4. Questions for the founder before step 2

1. Materials you actually stock or buy today — kind, caliper, sheet size, supplier — a
   photo of an invoice or price list per supplier is enough.
2. The presses/operators you route to (name, max sheet, colours, gripper) — the Q7
   margin rule comes from this list.
3. Which suppliers are fine being called by an assistant, and which want a person.
4. Preferred channel per supplier (mobile / landline / Telegram / Viber).
