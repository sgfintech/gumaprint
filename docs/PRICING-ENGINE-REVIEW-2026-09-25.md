# Pricing Engine Review — 2026-09-25

_Requested by the founder the morning the Front Desk answered its first real
customer: "it's high time to review the pricing engine logic of process in
place." Recommendations first, findings second, founder questions last.
Nothing here has been refactored; this is the reading before the surgery._

Scope read end to end: `quote.ts`, `pricing.ts`, `costModel.ts`, `rateBook.ts`,
`styleA.ts`, `types.ts`, `strip.ts`, `bedPack.ts`, `stack.ts`, `nest/*`, the
golden/pastry/Dalya tests, `OUTS-CALCULATOR-SPEC.md` (R1–R7) and
`ENGINE-VALIDATION-PLAN.md`. Numbers below were produced by running the engine
as deployed today.

---

## 0. The verdict in one paragraph

The **arithmetic** is faithful and well-evidenced: every cost line traces to a
founder statement or a measured die, the golden case reproduces his notepad to
the peso, and the pastry box matched his workbook at 1,000 pcs without ever
having seen it. The **geometry** is the problem, and it is a bigger problem
than the validation plan currently states: the engine knows exactly one box
construction (Style A, top-tuck-end / bottom-locked, fitted from one die), and
the Front Desk now feeds it the product the founder says is *not* that
construction. Every cake-box quote issued today is priced as a tuck-end carton.
The `hold` tier is the only reason no customer has been given a wrong number.

---

## 1. Recommendations (in order)

**R1 — Interview before code.** Six answers from the founder unblock most of
what follows (§4). None can be inferred from the archive.

**R2 — Give the engine a style taxonomy.** `styleABlank()` becomes one of
several blank builders; `product -> default style` becomes founder data (cake
box -> lid-and-base). A lid-and-base box is *two* blanks, *two* dies (or one
combined), two pieces through diecut, and a window option. `QuoteRequest`
gains `style` and `window`; `QuoteResult.lines` gains the second blank and the
window lines. The Front Desk already captures `window` — it has nowhere to
send it.

**R3 — Model the window.** Two rates with provenance (`windowFilmPerPc` or
per sq-in, `windowPatchingPerPc`), `stale: true` until the founder confirms.
Until then the quote text says "premium, added by the founder" — which is
what it does today — but the owner note should carry a *number* to add, not
just a warning.

**R4 — Replace the flat 125-sheet waste with a per-process table.** At 300
pcs the flat allowance is 42% of all paper bought and 47% of the quote (§3,
F5). The founder's own measured jobs ran 33–100. This is the single largest
distortion on small runs — the runs the Front Desk will see most.

**R5 — Confirm the two routes that unlock volume.** The chooser is well
built and already asks the right two questions (big-press sheet size; parent
sheets stocked + price). Until answered it can never pick the route he
actually uses for big jobs, and the +44% / +49% at 5,000 / 10,000 stays.

**R6 — Wire what the intake already knows.** `existingBoxes` -> `newDie:
false` (die on file, saves ₱3,000 on every repeat quote). Window -> R3.
Deadline -> nothing yet, but a rush premium has no field (F9).

**R7 — Put his own pricing method next to the engine's.** `costModel.ts`
encodes how he *actually* priced for years: scenarios, read the NET. The
queue's owner note should show NET at the engine price and at ±₱1 — it is
the check he trusts, and it costs one function call.

**R8 — Seed the validation corpus.** Phase A of the validation plan was never
started. Five real past jobs (one cake box, one Style A, one flier, one
sticker, one he remembers quoting badly) turn "UNVERIFIED" into a number.

**Do NOT (until the gate is green):** let any auto-estimate quote leave `hold`;
tune Style A flap parameters to make a single workbook match; add a rate
without `asOf` and `source`; price a lid-and-base box on the Style A blank
"for now".

---

## 2. What is right (keep it)

- **Rates are data with provenance.** Every `Rate` carries `asOf / stale /
  source`; stale ones surface on the quote. This is exactly right and rare.
- **Rules are encoded as shapes, not numbers** (`tieredPer1k`, `diecutCost`
  minimum, `estimateFinishCount` nearest-100, `quotePrice` ceil-to-0.05).
  Each one cites the sentence it came from.
- **Bed is an output (R6)** and the route chooser enumerates parent × bed ×
  press and ranks by money, with `assumptions[]` on every unconfirmed leg.
  This is the correct architecture for the volume problem; it is only
  starved of confirmed inputs.
- **Golden case pinned to the peso** (₱23,390 / ₱7.05) and the pastry test
  pins *both* the match and the divergence. Tests that document a known
  failure are worth more than tests that hide it.
- **The `hold` tier.** It has already prevented one wrong price reaching a
  customer today (F1).

---

## 3. Findings

### F1 — CRITICAL: cake boxes are priced as tuck-end cartons
The engine has one blank model, Style A, fitted from the Kensotakara die. The
founder's rule (2026-09-25): *cake boxes are lid-and-base, with or without
window.* Run today, a 10x10x5 cake box becomes a **40.78 x 17.79 in** Style A
blank — a tuck-end carton with a 10-inch lid tuck — yielding **1 out per 43x31
sheet**, no confirmed route (the small press cannot take a 40-inch bed), and a
fallback strip layout. A lid-and-base box is two blanks of roughly
(L+2H) x (W+2H) plus corner flaps, two dies, and two pieces per box through
every finishing step. Paper may come out in the same region by coincidence;
blade, diecut, gluing/locking and the window do not. The ₱54.90 ≈ ₱55.00
match at 1,000 pcs is one point, and at one-out-per-sheet almost any blank
this size lands near a sheet-per-box; it is not evidence the construction is
right. **Every cake-box quote in `fd_draft` today is on the wrong geometry.**

### F2 — Window is not modelled
No rate, no line, no geometry. The Front Desk captures it and warns the
founder; the engine cannot price it. Premium job with zero cost lines.

### F3 — Volume routing is starved, not wrong
Only `43x31` (parent) and `small 19x28` (press) are `confirmed`. The
4-colour press he uses for big runs is a CANDIDATE with an *assumed* sheet
size; the three other parents have *assumed* area-pro-rated paper prices.
`chooseRoute` therefore filters them out and the pastry ladder cannot bend.
The chooser already computes the exact question worth asking (`unlocks`).

### F4 — Style A flap depths are one die's measurements used as universal
`STYLE_A_DEFAULTS` (dust 1.79, lock 2.07/1.97, tuck 0.71, glue 0.78) came from
one measured die. `stack.ts` already records that these "overstate small-box
flaps" (Rejuv). A 3x3x1 soap box and a 10x10x5 carton do not carry the same
flap depths. Needs three or four more measured dies across sizes, then a
size-banded table or a proportional rule — founder-confirmed either way.

### F5 — Flat waste allowance dominates small runs
R4 is a flat 125 runnings regardless of quantity or process count. At
10x10x5 x 300 pcs (1 out): 300 + 125 = 425 sheets, paper ₱10,030 of a ₱21,055
job, quote **₱95.30/pc**. His measured allowances on comparable small blocks
were 33–100, and he suspects the count scales with the *number of processes*
(each eats its own makeready). The spec flags this as an open refinement;
the Front Desk makes it urgent because small runs are the bulk of inbox
inquiries.

### F6 — Per-sheet costs are size-blind, which biases the optimiser
Offset and diecut are tiered per 1,000 *sheets* regardless of sheet size, and
lamination is per sq-in. So a 1-up bed of 20.78 x 9.29 costs the same press
money per impression as a full 15.5 x 21.5 bed. For the 6x4x2.5 x 2,000 job
the chooser picked exactly that — 2,125 impressions on 9-inch-tall sheets —
because it saved paper (6 beds per parent vs 4). It is money-optimal under
the model; whether an operator would actually run it is a founder question
(minimum practical bed, handling, makeready per bed). If not, the model needs
a per-bed setup cost or a minimum bed size per press.

### F7 — Fixed costs that should scale
- **Delivery ₱1,000 flat** — right for one Lalamove run; wrong for 10,000
  boxes. Needs a piece-count or volume band.
- **Damage rate 5% flat** — long runs damage less; short runs more.
- **CTP always 4 plates** unless `colors` is passed; the Front Desk never
  passes it (1-colour kraft boxes exist).

### F8 — Lamination basis: docstring and code disagree
`pricing.ts` says lamination applies to *all runnings processed incl. waste*
(1,792 -> ₱3,995); `quote.ts` charges `runningsNeeded` (1,667 -> ₱3,715.8) and
the golden test pins ₱3,715.8 to his notepad. Code matches the notepad; the
docstring is stale. Fix the comment — and confirm with him which the laminator
actually bills.

### F9 — Model coverage gaps (no field exists)
Rush premium; design fee; partial delivery; window (F2); 2-piece boxes (F1);
board-thickness allowance per material; off-cut disposition (R6 open). Each
is a Phase C item in the validation plan.

### F10 — Two pricing philosophies coexist
`quote.ts` marks up cost by a fixed 50% and rounds up to ₱0.05.
`costModel.ts` encodes his workbook method — iterate (qty, price) scenarios
and read NET. Both are "his"; today only the first is used. R7 puts the
second next to it so he can see the margin he is actually taking on a job
where the yield rounds against him.

### F11 — The rate book is stale by definition
Every paper rate is `~2023, stale`; stamping/emboss likewise. Every quote
carries STALE warnings, which is correct — but it means no quote today is on
a confirmed paper price. A supplier refresh is a founder task, not code.

### F12 — Validation status
Golden case ✔, pastry 1,000 ✔ (on the wrong geometry — see F1), Amyzing 11
never re-run, Phase A corpus never seeded. **UNVERIFIED stands**, and F1
means the pastry pass should be re-labelled "coincidental" until a
lid-and-base builder reproduces it.

---

## 4. Founder questions (each one unlocks something specific)

1. **Lid-and-base construction (unlocks F1/R2).** From L x W x H, how do you
   build the *base* blank and the *lid* blank? Lid height (a fixed depth, or
   a fraction of H?), the clearance you add so the lid slides over the base,
   corner style (glue flap, or lock/fold with no glue?), flap depths. One
   worked example — a real cake box you have made, with its die — is worth
   more than the description.
2. **Window (unlocks F2/R3).** What do you pay for the window film and for
   patching, per piece or per sq-in? Is the window cut on the same die? Any
   standard window size rule (e.g. 60% of the lid)?
3. **Big press and parents (unlocks F3/R5).** Maximum sheet the 4-colour
   machine takes; which parent sizes your supplier stocks and the price per
   sheet for FC 18/20 on each.
4. **Waste per process (unlocks F5/R4).** Roughly how many makeready sheets
   does each step eat — offset, lamination, diecut, gluing — and does it
   depend on run length?
5. **Minimum practical bed (unlocks F6).** Would you ever run a 1-up bed of
   ~9 x 21 to save paper, or is there a smallest running size you'd hand an
   operator?
6. **Delivery for volume (F7).** At 5,000 / 10,000 boxes, how is delivery
   actually charged?

---

## 5. Suggested order of work once §4 is answered

1. Style taxonomy + lid-and-base builder + `product -> style` data (R2), with
   the founder's worked example as the golden test for Style B.
2. Window lines (R3) and `existingBoxes -> newDie:false` (R6). Small.
3. Waste-per-process table (R4). Small; needs his numbers.
4. Confirm big-press / parents in `nest/sheets.ts` (R5). Data only.
5. NET scenario view in the owner note (R7). One function.
6. Seed Phase A with five jobs (R8); re-run Amyzing; keep `hold` until the
   gate is green.
