# PMOS Pricing-Engine Validation Plan

**Trigger:** founder statement, 2026-08-27 — *"I'm not confident that the
current PMOS gang-up to calculation measures and architecture is accurate.
It needs to be revisited, reconfirmed, evaluated against the actual records
and tests."*

**Rule this creates:** the PMOS engine is treated as **UNVERIFIED** for
GumaPrint purposes until it passes this plan. No GumaPrint quote goes to a
real customer on engine output alone until the gate below is green. The
existing Amyzing regression suite (11/11, recorded 2026-08-03, never re-run
since) counts as one data point, not as validation — it proves the engine
reproduces one job set, not 12 years of real quoting.

---

## What "accurate" means here (three separate claims, tested separately)

1. **Arithmetic chain** — given the same inputs the founder's Excel used
   (outs, sheet count, supplier price, waste/allowance, mark-up), does the
   engine produce the same price per piece? Tests the formulas.
2. **Gang-up / outs geometry** — given only the spec (piece dimensions,
   43×31 stock, rotation allowed, bleed/gripper/margins), does a computed
   outs match what the founder actually achieved in Illustrator? Tests the
   future imposition calculator — *note: today the engine takes outs as an
   input, so this claim is currently untested by design.*
3. **Model coverage** — are there real D2C jobs whose pricing logic the
   engine cannot express at all (a rate basis, a minimum, a finishing
   charge, a rush premium that has no field)? Tests the architecture.

A discrepancy is triaged into exactly one bucket: engine bug, missing
feature/rate basis, or tacit founder knowledge that was never written down
(the most valuable find — it gets captured into the rate book).

## Ground-truth corpus (founder-supplied)

Target: **15–30 real past jobs** from the D2C Excel records, chosen for
spread, not convenience:

- Product mix: rigid/folding boxes (the hard case), fliers, stickers,
  labels — at least 3 of each the shop actually sold
- Quantity spread: smallest MOQ-ish runs and the largest runs on record
- At least a few jobs where the founder REMEMBERS the quote being tight or
  wrong — edge cases teach more than clean wins

Per job, capture (a template sheet will be provided):

| Field | Source |
|---|---|
| Spec (dims, material, colors, finish, qty) | Excel / messenger thread |
| Outs achieved + running size | Illustrator gang-up / memory |
| Sheets consumed (43×31) incl. waste allowance | Excel |
| Supplier price used at the time + date | Excel |
| Mark-up applied | Excel |
| Final quoted price (per piece / per order) | Quote sent |
| If available: actual consumption vs plan | Job records |

## Test protocol

- **Phase A — replay:** feed each job's recorded inputs (outs given) into
  the engine; assert price within tolerance (start ±1%; every miss
  explained and triaged). This validates claim 1 and produces a permanent
  regression suite — GumaPrint's own Amyzing, but 15–30 jobs wide.
- **Phase B — geometry:** run the (to-be-built) outs calculator on each
  spec; compare to founder's achieved outs. Score exact / better / worse.
  "Worse" = missing constraint (grain direction, gripper, dieline
  spacing…) → interview the founder, encode it, re-run.
- **Phase C — coverage sweep:** founder walks any job types NOT in the
  corpus (rush jobs, partial deliveries, design-fee-included quotes…);
  each unrepresentable rule is logged as an engine gap.
- Every phase is repeatable by command, results committed to this repo.
  The suite re-runs on every future engine change — confidence is a
  property of the tests staying green, not of anyone's memory.

## Gate

The engine is VERIFIED for GumaPrint when: Phase A ≥ 95% of corpus within
tolerance with all misses explained; Phase B has zero unexplained "worse"
results; Phase C gaps are either implemented or explicitly accepted by the
founder as out-of-scope-for-now.

## Boundaries

- The GUMA-ONE repo remains frozen (convergence plan awaiting founder
  approval). This plan lives in GumaPrint as documentation; touching
  `apps/pmos` code or tests happens only after the founder unfreezes.
- Founder's Excel files and supplier prices are private rate-book data:
  they stay in the founder's hands / this private repo, never in shared
  or published material.

## Immediate next step (founder)

Pick the first 5 past jobs (one box, one flier, one sticker, plus two of
your choice — ideally one you remember quoting badly) and share the Excel
rows / files for them. That seeds Phase A's corpus and lets the replay
harness be specced against real column structure instead of guesses.
