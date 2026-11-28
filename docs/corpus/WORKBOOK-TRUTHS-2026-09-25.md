# What his own workbooks and quotations say — 2026-09-25

_Second pass over `Corrugated Shelf Box.ods` (+ `...Box1.ods`) and the three
clamshell quotations, done the day the Front Desk went live. The 2026-08-27
pass catalogued the sheets; this pass **decodes every scenario block into
numbers the engine can be tested against** — 61 unique blocks, structured in
`workbook-blocks-2026-09-25.json` (qty, price, paper, cuts, outs, waste, every
unit rate, cost, gross, net, markup). Everything below is read off those
blocks; nothing is inferred from outside them._

Read this next to `../PRICING-ENGINE-REVIEW-2026-09-25.md`: several of that
review's open questions are answered here by his own hand, and two of its
findings turn out to be **confirmed by his data** (size-blind press cost,
flat-waste distortion).

---

## 1. How he actually prices (the block anatomy, decoded)

Each block is three rows. Row 1 = quantities, row 2 = unit prices or counts,
row 3 = products. Column A is the order: **qty × price/pc = GROSS**. Column B
is **paper: large sheets bought × price/sheet**. Then a chain of formulas that
hide the layout:

- `E = B × k` — **k = runnings per parent sheet** (how he cuts the paper:
  1 = the parent IS the running size, 2 = halves, 4 = quarters, 3/6/8/12 = other splits)
- `C = E × m` — **m = outs per running** (pieces yield). When C is just `=E`,
  the job is 1-out and C is the running count.
- CTP: price/plate × plates. 1ST 1K: price × colours. SUCC: price/1k ×
  **(⌈runnings/1000⌉ − 1)** — his own counts (1 → 2 → 4 → 9 blocks for 1,100 /
  2,100 / 5,100 / 10,100 runnings) **confirm `tieredPer1k` exactly.**
- DIECUT / DIECUT2: first-1k price + succeeding-1k price × blocks.
- Per-piece lines (GLUING, STAMPING, EMBOSS): qty × unit. LAMINATION: runnings ×
  price **per running sheet**.
- TOTAL = paper + all components; NET = GROSS − TOTAL. **He reads NET.**

`costModel.ts` had this shape right; the column letters differ per sheet, the
formulas are what to parse.

## 2. Truths for the engine, ranked by how much they move a price

### T1 — He marks up ~×1.9, not ×1.5 (n = 60 blocks)

| gross band | n | median gross ÷ cost |
|---|---|---|
| < ₱15k | 5 | **×1.70** |
| ₱15–30k | 17 | **×1.89** |
| ₱30–60k | 22 | **×1.95** |
| > ₱60k | 16 | **×1.84** |
| all | 60 | median **×1.92**, quartiles ×1.75 – ×2.05 |

The engine's `marginPct: 0.5` (×1.5) is his **floor** — it appears only on
the 5k/10k full-sheet pastry ladder (×1.45–1.51) and one corrugated job. On a
typical ₱15–60k box job the engine under-quotes him by ~20–25%. Recommend:
default ×1.9 with the founder's per-job override, and the NET view (R7 of the
review) so he sees what he is actually taking.

### T2 — Press cost scales with sheet size (confirms review F6)

| running sheet | CTP / plate | 1st 1k / colour | succeeding 1k | blade |
|---|---|---|---|---|
| quarter (15.5×21.5) | 250–300 | 300 (small machine) – 400 | **800** (400 on 2-colour) | 1,500–3,500 |
| half / thirds | 280–300 | 400 | **800** | 2,000–3,500 |
| **full 43×31** | **300–400** | 400 | **1,200–1,400** | 2,500–4,000 |
| chipboard / corrugated | 280 | 600–800 | 1,200 | 3,500–8,000 |

So a full-sheet running costs ~1.6× a quarter-sheet running on the press and
plates cost more. The chooser's "2,125 impressions on 9-inch sheets" answer is
wrong in *his* economics too: **small runnings are cheaper per impression.**
The rate book needs a press class per bed, not one tier set.

### T3 — Waste is not a flat 125 (confirms review F5)

| runnings needed | n | waste runnings: median (min–max) | as % |
|---|---|---|---|
| < 150 | 2 | 35 (33–37) | ~30–50% |
| 150–400 | 7 | 53 (50–233*) | ~12–32% |
| 400–1,000 | 13 | 53 (40–200) | ~5–20% |
| 1,000–3,000 | 30 | 125 (50–300) | ~5–12% |
| > 3,000 | 7 | 100 (100–600) | 1–3% |

He also rounds runnings up to a "clean" count (220, 660, 1,100, 2,200, 5,600).
A rule that reproduces most rows: **waste = max(35, ~10% of needed) below
2,000 runnings, ~100 flat above** — vs. the engine's 125 always. On a
300-piece job that alone moves the quote by a third. (*one outlier is a
mis-keyed block.*)

### T4 — Lamination is priced per running sheet by size class, not per sq in

| running class | ₱ per running (observed) | implied ₱/sq in |
|---|---|---|
| quarter 15.5×21.5 | 0.73–0.83 (older) · **2.16** (most recent, ×9 rows) | 0.0022–0.0065 |
| half | 0.72–1.54 · 2.6 | 0.0011–0.0039 |
| full 43×31 | 1.93 (pastry ×4) · **4.83–5.03** (cake ×4) | 0.0015–0.0038 |

The rate book's 0.007/sq in is the top of this range; on a full sheet it
charges ₱9.3 per running against his ₱1.93–5.03. Ask him which laminator and
basis he uses today; model it per running by class (his way), with per-sq-in
kept only as a fallback.

### T5 — Cake and pastry boxes ran at ONE per 43×31 sheet, and mostly unglued

Every cake/pastry block on full sheet — 10×10×5 (4 qty), 11×9×3 (2), 12×12×3.5
(2), 17×10×2.5, 10×8×2.5, 12×10×2, 12×6×6 — is **1 out per parent**, with a
**cheaper stock** (₱11.8–15.38/sheet vs FC18 ₱20.30). Gluing is **0** on
10×10×5, 12×12×3.5, 7×7×2, 6×9×2 and 0.35 on 11×9×3.

This is consistent with **lid-and-base = 2 blanks per set, one set per
sheet** for 10–12-inch boxes (two ~21×21 blanks fill a 43×31), and with a
fold-lock assembly that needs no glue — but 10×8×2.5 and 12×10×2 would fit two
sets per sheet if they were simple trays, and he ran one. **That is the
question for him (review §4 Q1), now sharper:** for a 10×10×5 pastry box, one
sheet = one box — is that base + lid, or a one-piece hinged box? And which
cake boxes are glued?

### T6 — He buys several parent sheets, at several prices

Block titles carry the parent: **43×31, 31×26, 26×34, 28×30, 36×36, 38×22,
26×17, 15.5×21.5 (pre-cut)**. Paper prices seen: ₱9.67–₱25 per sheet (₱35 and
₱125 are corrugated/chipboard). This answers review F3/R5 in part: the
chooser's "only 43×31 is confirmed" is too narrow — these sizes were real
purchases. **Still needed from him:** which of these his supplier stocks
today and at what price for FC18/FC20; the chooser can then be seeded from
this list instead of trade-size guesses.

### T7 — Quantity ladders (his de-facto price list)

| product | 1k | 2k | 5k | 10k |
|---|---|---|---|---|
| pastry 10×10×5 | ₱55 | ₱45 | ₱30 | ₱28 |
| cake 11×9×3 | — | ₱40 | ₱35 | — |
| cake 12×12×3.5 | ₱40 | — | ₱35 | — |
| pastry 7×7×2 | ₱33 | — | — | — |
| choco box (38×22 parent) | ₱22 | ₱18 | ₱14 | — |
| perfume (26×34, 4-out) | ₱16 | ₱12 | ₱7 | — |
| soap 4.4×3.5×2.25 (8-out) | — | — | ₱5 | — |
| Aegean soap 6.2×6.2×3 cm | — | — | — | ₱8 |
| small-run box, 15×21.5 3-out | 200 pcs ₱35 · 500 pcs ₱20–28 |
| **clamshell 6.3×6.2×2.25 FC18 glossy** (quotation) | **₱35** | **₱20** | **₱15** | — |
| clamshell 5×0.75×3 FC18 matte + gold stamp + emboss | ₱15 | — | — | — |

Each row is a Phase A replay case once its construction is known.

### T8 — Rates as they were (2022–23), for the rate book's provenance

Diecut 300–350 first-1k + 150 succeeding (today's golden case: 500/200/min
800 — prices rose). Gluing 0.30 (small runs) / 0.35 / 0.40 / 0.75. Stamping
0.40–0.63/pc; cliche **500 or 2,000** (two die sizes). Emboss die 450. "3D LAM"
₱2/pc (spot/3D lamination — a finish the engine has no line for). **ACETATE**
column exists on cookie and perfume blocks at 0 — his slot for the **window**
material; no rate ever entered. Lalamove 300 / 500 / 1,000 by distance.
Chipboard 26×28 ₱2,000/80 = ₱25/sheet. Corrugated 4×8: ₱125 single / ₱160
double wall.

### T9 — His standard terms (printed on every quotation)

1. **Delivery charge not included** (the engine's quote copy says the
   opposite — fixed today, see §4).
2. **±10% under/overrun** is acceptable as part of the process.
3. 50% deposit to begin, 50% before release.
4. **Validity 7 days; lead time 2–3 weeks** upon approval of final artwork and
   mock-up (so: after artwork, not after DP).
5. Actual sample: advance ₱2,500–3,500, deductible from the PO.
6. He quotes **options** (1k / 2k / 5k) on one document, and multi-item
   quotes exist (box + 1" sticker seal).

## 3. Corrections to earlier corpus notes

- `QUOTATION-CORPUS.md` lists Brent Bartolome's clamshell at "1.00 per pc" —
  that is the **sticker seal**; the box is **₱15.00/pc** (1,000 pcs, ₱15,000;
  seal 2,000 × ₱1.00). Corrected in that file.
- The 10×10×5 "PASS" in `ENGINE-VALIDATION-PLAN.md` matched because he too ran
  1 out per sheet — see T5; the match says nothing about the blank's shape.

## 4. Applied today (from his printed terms only — no rates changed)

- Quotation copy: **delivery not included**, **±10% over/underrun**, lead
  time stated as after artwork + mock-up approval. Front Desk quotes now pass
  `delivery: false` (the golden case, which includes Lalamove, is untouched).
- Shop policy: lead time **10–15 working days** (his "2–3 weeks") — the
  Front Desk can finally answer "ilang days po?".
- Product vocabulary: clamshell, cookie, choco, chipboard box, sleeve.

## 5. Proposed next (needs his yes, or his numbers)

1. Margin default ×1.9 with per-job override; NET shown in the owner note (T1).
2. Press class per bed: quarter / half / full rate sets in the rate book (T2).
3. Waste rule from T3 in place of the flat 125.
4. Lamination per running by class (T4); confirm today's laminator.
5. Seed `nest/sheets.ts` parents from T6 once he confirms what is stocked.
6. Build the lid-and-base (and/or hinged) builder against T5 + T7 rows; the
   10×10×5 ladder becomes the first Style B golden test.
