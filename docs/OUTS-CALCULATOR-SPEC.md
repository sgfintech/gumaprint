# Outs Calculator — Specification & Founder Interview Log

**Method:** knowledge-elicitation-driven. The founder (12 years of manual
gang-ups in Adobe Illustrator) is the reference implementation. Every rule
is asked, answered, encoded, and pinned by a test BEFORE the next rule is
added. No assumptions: a rule that was not stated by the founder does not
enter the code. Worked examples from real jobs are the ground truth
(they feed ENGINE-VALIDATION-PLAN Phase B).

**Home:** `packages/outs-calculator/` in this repo — standalone TypeScript
library, zero runtime dependencies, deterministic, works offline. Portable
into PMOS later through a single interface (per GANGUP-TECH-EVAL decision).

**Build order (founder-set, 2026-08-27):** **boxes first** — "this is
where most profits come from, not flyers, based on my 12 years of
experience." Then fliers/rectangles, then stickers/circles. The revenue
case leads even though it is the hardest geometry; rectangles and circles
fall out almost for free once the box path works.

---

## Interview log

Format: each round = questions asked → founder's answers (verbatim where
possible) → rules extracted → tests pinned. Unanswered questions stay open.

### Round 1 — flow & the rectangular case (ASKED 2026-08-27, awaiting answers)

**Q1. Units & sheet flow.** The supplier's large sheet is 43×31 — inches?
Do you first cut the large sheet into a *running size* for the press, and
then gang pieces on the running size? If so: what press(es) do you run,
and what running sizes do you typically cut 43×31 into (e.g. halves,
quarters)? Or do you gang directly on 43×31?

**Q2. One real flier, end to end, with numbers.** Pick one actual flier
job you remember well and walk it through: finished size (H×L), bleed you
add per piece, gap/cut spacing between pieces, gripper and edge margins on
the running size, the outs you achieved in Illustrator, the running size
used, how many pieces per large sheet that implied, and how many 43×31
sheets you bought for the ordered quantity — including the extra sheets
you allow for setup/makeready and spoilage. This single worked example
becomes test #1.

**Q3. Rotation & grain.** When ganging, are you free to rotate pieces 90°
to fit more, or do paper grain direction / artwork orientation restrict
rotation? Does it differ by product (flier vs box vs sticker)?

**Q4. Cutting method.** For fliers: guillotine straight cuts only (pieces
must line up in rows/columns — every cut goes edge to edge)? Or do you
also do die-cut/plotter layouts that allow staggered or interlocked
placement?

*Answers:*

- **Q1 (partial), 2026-08-27:** units are **inches** — "by suppliers'
  vocabularies too." Supplier large sheet **CONFIRMED 43×31 in** ("43x21"
  was a typo — founder: "43x31 my mistake"). 43×31 becomes the default
  stock size; stock sizes remain configurable.
- Still open from Q1: running-size flow (cut large sheet first, then gang
  on running size?), press model(s), typical running sizes.

### Round 2 — BOXES (ASKED 2026-08-27, awaiting answers) — moved to front per founder

**Q5. Box styles.** Which box constructions did D2C actually make and
which earned most? (E.g. tuck-end folding cartons for cosmetics, boxes
with window patches, snap-lock/auto bottoms, tray+lid/rigid, mailers,
sleeves — use your own names for them; your names become the code's
names.)

**Q6. From H×L×W to the flat blank — your formula.** For your most common
box style, teach the layout: starting from the finished box dimensions,
how do you construct the unfolded dieline in Illustrator? Panel by panel —
which dimension drives each panel, glue-flap width, tuck-flap depth, dust
flaps, any allowances you add (board thickness, folding tolerance). This
is the crown-jewel knowledge; take it slow, one style at a time.

**Q7. One real box job, end to end, with numbers.** A real order (e.g. a
beauty-product box): H×L×W, style, board/material used, the blank size it
produced, how many blanks you ganged per sheet (and the sheet/running size
used), total sheets bought for the order quantity incl. spoilage/makeready
allowance, and — if you remember — the price quoted. Becomes test #1.

**Q8. Die & nesting rules.** Boxes are die-cut: minimum spacing between
blanks on the layout (or do blanks share knife lines?), can blanks be
rotated 90° or nested head-to-toe/interlocked to fit more, and does board
grain direction constrain orientation? Any rule about how many ups the
die itself allows (die cost vs outs trade-off)?

**Carried over (still open):** ~~sheet size~~ **resolved: 43×31 in
confirmed**; whether the large sheet is cut to a running size before
ganging, press model(s), typical running sizes — for boxes specifically
too, since board may run different sizes than paper.

*Answers:*

- **Q5, 2026-08-27:** "mostly it's packaging boxes for either beauty
  products with stickers, cake boxes, all types or kinds of boxes, top
  tuck end, bottom locked." → Canonical style names (founder's words):
  **top tuck end** and **bottom locked**; product families: beauty-product
  packaging (with stickers) and cake boxes. Founder is sending physical
  box samples to illustrate. First target style pair: top-tuck-end +
  bottom-locked carton.
- **Q5 samples received (photos, 2026-08-27):** Hershey's-style promo
  box, Elegance soap box, Shines Smooth Skin box, Diyosa box, Yanzhi
  rejuvenating-kit box, Lucky Cat box, Philips bulb box, Nourcare facial
  set box, red cake box with window lid, orange cookie box (donut-box
  style sample).

**Style taxonomy DRAFT from samples (Claude's read — founder must
correct):**

1. **Style A — "Top tuck end, bottom locked" carton** (soap/cosmetic
   boxes: Elegance, Shines, Yanzhi, Lucky Cat, Philips, Nourcare,
   Hershey's promo). One glue seam; lid = tuck flap w/ dust flaps on
   top; bottom = interlocking locked panels (no glue). Blank ≈ 4 body
   panels in a row + glue flap; height adds tuck/dust/lock flaps above
   and below. THE volume style.
2. **Style B — window cake/pastry box** (red box): tray + hinged window
   lid, corners lock by folding (no glue seam?), plastic window patch
   on lid. Often shipped/stored flat, assembled by customer.
3. **Style C — cookie/donut box** (orange sample): one-piece tray with
   hinged full lid, front tuck + side dust flaps, self-locking corners.

*Open corrections for founder: are B and C actually one family in your
vocabulary? Do B/C corners lock without glue? Which styles get the
window patch option?*

- **Dimension intake, 2026-08-27:** founder asks the client to specify
  "W=? H=? L=?"; client replies e.g. "L=4, W=4.2, H=5" — **in inches or
  cm** (calculator must accept both units per quote). The client
  self-reports the three numbers; mapping of L/W/H onto specific box
  panels still to be confirmed with the founder (hypothesis pending:
  L = front-panel width, W = side-panel depth, H = standing height along
  the tuck-lid axis).

### Round 3 — fliers/rectangles (Round 1 Q1–Q4 above, now second in line)

### Round 4 — stickers/circles (not yet asked)

---

## Rules extracted so far

### From "pakul diecut final.pdf" (Kensotakara foot-pads box — live job, measured 2026-08-27)

Vector geometry measured directly from the founder's production die file
(1116×1548 pt page). ALL numbers below await founder confirmation.

**R1 — Running size = quarter of the 43×31 sheet.** The die page is
exactly **15.5 × 21.5 in = (31/2) × (43/2)**. Evidence that the large
sheet is quartered before ganging (at least for this job).

**R2 — Style A blank structure (top tuck end, bottom locked):**

- Body row of four panels + glue flap, in order **W | L | W | L | glue**:
  measured 2.948 / 3.945 / 2.958 / 3.931 in wide × 4.931 in tall,
  glue flap ≈ **0.78 in** wide (angled corners), on the far L panel.
- **Client spec almost certainly L=10 cm, W=7.5 cm, H=12.5 cm**
  (= 3.937 / 2.953 / 4.921 in — matches measured panels within ~0.01).
  Confirms the calculator must be bilingual in units (spec in cm, sheet
  in inches, same quote).
- **Panel widths are deliberately unequal** (candidate tacit rule):
  panel 1 W = 2.948 but panel 3 W = 2.958 (+0.010); panel 2 L = 3.945
  but panel 4 L = 3.931 (−0.014); body height 4.931 vs H=4.921 (+0.010).
  Looks like wrap/board-thickness allowances applied per panel.
  FOUNDER TO CONFIRM the rule.
- **Tuck lid** sits on panel 2 (an L panel — the front): lid depth =
  **2.942 ≈ W**, then tuck flap ≈ **0.71 in** deep, rounded corners.
- **Dust flaps** on panels 1 & 3 (the W panels), ≈ **1.79 in** deep.
- Panel 4 (back) top edge: plain cut, no flap.
- **Locked bottom**: flaps below all four panels — ≈ 2.07 in deep on
  the L panels (the interlocking pair), ≈ 1.97 in on the W panels.

**R3 — 2-up head-to-toe interleaved gang.** Two blanks per quarter
sheet, the second rotated 180° and shifted, so the bottom-lock flaps of
blank A and blank B occupy ONE shared 4.15 in band (2.07 + 2.07). This
interleave is why 2 blanks fit where naive row-stacking would need ~2 in
more. Sheet margins ≈ 0.1–0.75 in. **Outs: 2 per quarter sheet → 8 per
43×31 sheet** (founder to confirm).

## Test corpus

1. **Dalya Skin premium rejuvenating set box** ("pakul diecut final") —
   die file in `docs/corpus/`. *(Identity corrected 2026-08-27: the die
   was first logged as the Kensotakara box because its photos arrived
   alongside; rendering the PDF shows the Dalya Skin artwork. All
   measured geometry unchanged.)* Style A, spec ~L10×W7.5×H12.5 cm, 2-up
   opposed on 15.5×21.5 quarter sheet, bottom-lock flaps of the two
   blanks interleaving in one shared band (visually confirmed from the
   rendered die). PENDING from founder: order qty, sheets bought, quoted
   price. Client: Neil Padilla - Dalya (folder exists in archive).
2. **Reina Cosmetics facial-set window box** — mockup + dieline images
   received; window-lid variant, to be decoded in a later round.

### Gang-up files decoded (2026-08-27)

- **Midbox gang up.ai, page 2**: quarter sheet 15.5×21.5, **4-up**;
  box ≈ L 4.17 × W 2.80 × H 3.03 in; lid = L×W ✓ (lid-depth-equals-W rule
  holds); tuck ≈ **0.59** (vs 0.71 on Kensotakara → tuck depth is per-job,
  not constant).
- **Midbox gang up.ai, page 1**: running size **12×18 in**, **20-up** of a
  mini box ≈ L 1.30 × W 0.79 × H 2.87 in.
- **maebelle gang up.ai**: running size **15.5×24 in**, 2-up;
  box ≈ L 4.72 × W 2.68 × H 4.23 in.
- Conclusion: running sizes are per-job choices (15.5×21.5, 12×18,
  15.5×24 so far), and tuck/flap depths vary by box size. Both become
  job-level inputs with defaults, not constants.

### Cost model decoded and encoded (2026-08-27)

From `All Computations_New.xlsx` + `Ysquivel Perfume Box.xlsx` (his own
formulas): scenario-pricing, NOT fixed markup. Per scenario block:
qty row (A=order qty, C=PAPER large sheets, E=RUNNING sheets =C×2, outs
hidden as literal multiplier in D formula =E×outs), unit-price row
(candidate price/pc, paper ₱/sheet, CTP ₱280×plates, press "1 1K" ₱400 +
"PER/1K" ₱800, BLADE ₱1800–2500, CLICHÉ ₱300, DIECUT ₱300/₱150,
LALAMOVE ₱1000, PLASTIC ₱1.77–2.35/running sheet, UV ₱0.89–0.90/sheet,
gluing ₱0.40/pc), then TOTAL / GROSS / NET = compare NET across
(qty, price) scenarios and choose. Implemented in
`packages/outs-calculator/src/costModel.ts`; replay tests pin his exact
TOTALs and NETs (Ysquivel block 1: 12,012 / 11,988; All-Computations
perfume block 1: 7,913 / 5,087). **12/12 tests green.**

⚠️ **Founder question (bug or intent?):** in `All Computations_New.xlsx`
the *gluing* column (R) sits OUTSIDE the TOTAL sum range (=SUM(C:Q)) —
gluing cost (e.g. ₱480 on the 31×23 perfume block) never entered TOTAL
or NET. If unintentional, some historical quotes understated cost.

**Founder ruling (2026-08-27):** cannot confirm bug-vs-intent (out of
business ~2–3 years, memory of the rate uncertain). Historical gluing was
**₱0.50–0.80 per box**; his safe estimate today is **₱0.75–1.00 per box**.
Rules adopted: (1) gluing is ALWAYS a per-piece cost inside TOTAL going
forward — the exclusion is not carried over; (2) rate entered in the rate
book as a RANGE with confidence=estimate and a stale-since marker — the
first live glued job replaces it with an actual. General principle
confirmed: every 2022–2023 unit cost in the decoded workbooks is
stale-by-definition; the freshness system (PP-002) applies to ALL of
them, not just paper.

### R4 — Wastage allowance (founder-stated 2026-08-27)

"From running sheet counts, it's always **100–200 running pcs extra** to
cover wastage in ALL processes — offset printing, lamination (plastic or
UV), diecut (incl. stamping, emboss, others), and gluing." A FLAT count,
not a percentage — consistent with offset makeready reality. Encoded in
`src/plan.ts` (`planSheets`, default band 100–200) and replayed against
his own workbook rows (16/16 tests green: Ysquivel blocks used +100 and
+50; the 31×23 perfume blocks +33 and +66).

**Open refinement question:** measured allowances (33–100) sit below the
stated band (100–200) on the smaller/simpler blocks. Does the count scale
with the NUMBER of processes on the job (each process eats its own setup
sheets)? If yes, R4 becomes a per-process table instead of one band.

### R5 — Layout chooser: most economical outs (founder-stated 2026-08-27)

The running size / layout decision "largely depends on how many outs, in
the most economical way": either **duplicating each layout as-is**
(translation) or **fitting layouts in OPPOSITE directions** (180°
rotation) "just to save the wastage... because it matters in the end,
cost-wise." Known patterns so far:

- **2-up opposed** — both blanks rotated 180° to each other, lock-bottom
  flap bands interleaved (Dalya die, visually confirmed on the rendered
  PDF; encoded qualitatively in R3).
- **3-up "2 symmetric + 1 opposite"** — two blanks same orientation, the
  third opposed. Founder will supply an actual layout to illustrate;
  NOT encoded until that artifact is measured.

Implementation consequence: the gang calculator's v0.2 must try, per
candidate running size: (a) straight grid, (b) rotated grid, (c) opposed
pairing with flap interleave, (d) mixed 2+1 pattern — and pick max outs
(tie-break: fewer large sheets). Currently only (a)+(b) exist; (c) passes
corpus test #1 via bounding boxes, (d) awaits the founder's sample.

**R5 measured examples (three more dies decoded 2026-08-27):**

- **Beauty Bliss box set** (`BOX SET FINAL May 31 2023.pdf`,
  **15.5×25** running): **3-up pure translation** — all three blanks
  same orientation ("3 outs symmetrical", founder's example). Blank band
  1.36 | body 4.81 | 1.99 (≈8.16 tall) ×3 = 24.5 of 25. Body panels
  across: 5.48 | 1.38 | 5.47 → flat set box ≈ 5.5 × 4.8 × 1.4 in
  (Reina/Dalya family).
- **Reina Cosmetics Rejuv** (`Reina Cosmetics Rejuv Diecut 01_19_23.pdf`,
  **15.5×21.5** quarter): **3-up pure translation** as well; blank ≈
  front 6.1 | side 1.3 | back 6.1 wide, body 4.18 tall → box ≈
  6.1 × 4.18 × 1.3 in.
- **Gentle Skin** (`Gentle Skin Diecut Final.pdf`, **15.5×10.5**
  running): **2-up with vertical OFFSET** (second blank shifted ~0.4 in
  down, not rotated) — a third nesting strategy. Mini carton ≈
  3.27 × 1.33 × 2.07 in.

**Running sizes observed so far:** 15.5×21.5, 15.5×24, 15.5×25,
15.5×10.5, 12×18.

### R6 — Running size is an OUTPUT of the gang-up (founder-CONFIRMED 2026-08-27)

Founder: *"This is absolutely correct. Because to determine the price per
piece, I need to know how many large pcs to buy, based on the number of
running size, and this in turn is determined by the gangup."* The chain:
**gang-up → running size → runnings per large sheet → large sheets to
buy → price per piece.** Encoded in `src/strip.ts` (`stripPlan`,
`largeSheetsForOrder`): pack blanks on a 15.5-wide strip, strip length is
whatever the layout needs, runnings per 43×31 = 2 strips × floor(43 ÷
strip length). Replayed against all four measured dies (21/21 tests
green): Dalya 21.5 → 8/large, zero off-cut; Beauty Bliss 25 → 6/large +
18-in off-cut; Gentle Skin 10.5 → 16/large; maebelle 24 → +19-in off-cut.

**Still open:** off-cut disposition (the 18/19-inch strips) — another
job, same job's labels/stickers, or waste in the quote?

### R7 — THE GOLDEN CASE (founder-narrated end to end, 2026-08-27)

Rejuv set box: **L=3.5 W=2.36 H=4.14 in, 5,000 pcs, laminated, no
window**. His complete math, now `test/golden-rejuv.test.ts` (26/26
green):

- Running size **13×24.5**, 3-up; **3 runnings per 43×31** — only
  possible cutting strips along the 43 side (3×13=39) → **R6b: strip
  orientation must be tried BOTH ways** (`bestStripPlan`).
- 5,000 ÷ 3 outs = 1,666.66 runnings **+125 waste (R4, in-band)** ÷ 3
  runnings/large = 597.222 → **598 large**; paper priced on the
  UNROUNDED count: 597.222 × ₱18 = **₱10,750**.
- **CTP ₱225/plate × 4 = 900** (2026 rate; 2022 workbook had 280).
- **Offset run: 400/color first 1k + 200/color per succeeding 1k,
  driven by ORDER QTY** (5,000 = first 1k + 4 more) = **4,800**.
- **Plastic lamination: ₱0.0070 per sq inch of running spread** ×
  runnings NEEDED (1,666.66, not the waste sheets) = **3,716**.
- **Diecut: 500 first 1k + 200 succeeding**, qty-driven = **1,300**.
- **Gluing 0.75 × 5,100 FINISH COUNT** (order + overrun) = **3,825**.
- Named items sum to 25,290; his stated total is **26,290** — the
  ₱1,000 gap is exactly the LALAMOVE delivery constant from his old
  workbooks, included but unnamed. FOUNDER TO CONFIRM.
- Unit cost 26,290 ÷ 5,000 = **5.258**; **margin 50%** → 7.887 →
  **quoted ₱7.90** (rounded up to ₱0.05 step).

New rule shapes encoded in `src/pricing.ts`: qty-driven per-1k tiers
(offset per color, diecut flat), per-sq-inch lamination on needed
runnings, per-finished-piece gluing, 50% margin with round-up step.

**Founder corrections (2026-08-27, same day):**

- **Lamination = running-cut area × ALL runnings physically processed**
  (~1,792 incl. waste — "actual count depends on the quality of the
  process; less waste, higher output"). Rejuv corrected: 318.5 sq in ×
  0.007 × 1,792 = **3,995**.
- **Offset & diecut tiers count RUNNING SHEETS, not pieces**: 1,792 =
  "1k premium plus another 1k for the remainder 792" → offset
  (400+200)×4 = **2,400**; diecut 500+200 = **700**.
- **Finish count = yield less damages**: 1,792 × 3 = 5,376, less
  damages → **5,100 best estimate** (~5% damage rate; encoded in
  `estimateFinishCount`).
- Corrected job total: **₱23,570 → unit 4.714 → quote ₱7.10** at 50%.
  The as-narrated v1 math (26,290 / ₱7.90) is kept in the test as a
  regression marker — the corrected rules price this job **₱0.80/pc
  lower**, i.e. the same margin with a more competitive quote, or ~67%
  effective margin at the old price.
- ~~Still open: ₱1,000 delivery confirmation~~ **CONFIRMED via the
  founder's final notepad tally (v3, 2026-08-27):** Paper 10,750 / CTP
  900 / running 2,400 / Plastic lam 3,715 / Diecut 800 / Glueing 3,825 /
  **Lalamove 1,000** = **23,390** → unit 4.678 → quote ₱7.05 at 50%.
  Lamination basis settled by the tally: runnings NEEDED (3,715).
  **Open: diecut 800** — the 500+200 tier gives 700; breakdown of the
  extra ₱100 awaited. Note for the record: the three passes of the same
  job in one day priced ₱7.90 → ₱7.10 → ₱7.05 — a ₱2,900 wobble that IS
  the argument for the engine.

### Archive finds (E:\D2C Newest Jobs, mined 2026-08-27)

- **The founder already designed the job record** — `D2C Printing Job
  Details.xlsx/.ods` (Feb 2023) is a header row, never filled: *Project
  Name | Box size | Materials | Specs | Price/Pc | Quantity | Printing
  Press | Paper | Running Size | Running Qty | Total Outs | Date
  Processed | Del Date | Status*. Manual entry never happened (PP-003's
  smoking gun). **These 14 columns, in his words, are the PMOS job
  record's field list.** Confirms canonical vocabulary: "Running Size",
  "Running Qty", "Total Outs".
- **Corpus item 3 — Amyzing soap box** (`Soap Box Price Quotation_new.pdf`,
  Jan 2023): Size **6.2×6.2×3 cm**; Materials **Foldcoat Caliper 15**;
  Full colors; Glossy lamination; gold stamping + emboss; **10,000 pcs @
  ₱8.00 = ₱80,000**; DP terms: 60% first-time clients / 50% repeat,
  balance before delivery; lead time 2–3 weeks after artwork+mockup
  approval. (Same client as the pmos Amyzing regression suite —
  cross-check opportunity.)
- **Quote document format** captured (his letterhead → attn → FINAL
  PRICE QUOTATION block → specs list → DP terms → lead time) — becomes
  the PMOS quote-PDF template.
- **`D2C PRICING.pdf` is a SUPPLIER quotation** (Liberty Corrugated
  Boxes → D2C, Dec 2022): corrugated clamshell 13½×11×6½ #175 B-flute,
  qty breaks 1,000 @ ₱78 / 5,000 @ ₱57, VAT-inc, 7-day price validity.
  Findings: corrugated work was SUBCONTRACTED (rate book needs
  buy-vs-make jobs), supplier prices carry quantity breaks and expire in
  days (validates PP-002 freshness tracking).
- Also staged for decode: `Midbox gang up.ai`, `maebelle gang up.ai`,
  `Rejuv 1 box diecut pattern.pdf`, `Railen Paper Pricelist.jpg`
  (supplier paper prices), `Corrugated Shelf Box.ods`, three more client
  quotation PDFs (Clamshell/Mac Boncodin, Eye Lash/Nien Mendoza, Deo).

## Open risks

- Terminology mapping: founder's terms ("outs", "running size") are the
  canonical vocabulary; code identifiers follow HIS words, not textbook
  imposition jargon, so he can audit the logic by reading it.
- The previous agent's attempt failed to actualize this feature. Root
  cause unknown; this process guards against the likely cause (assuming
  instead of asking) by requiring a founder-confirmed worked example
  before any formula is written.
