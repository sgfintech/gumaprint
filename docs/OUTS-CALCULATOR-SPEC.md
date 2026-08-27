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

(none — populated only from founder answers)

## Test corpus

(none — first entry will be Round 1 / Q2's worked example)

## Open risks

- Terminology mapping: founder's terms ("outs", "running size") are the
  canonical vocabulary; code identifiers follow HIS words, not textbook
  imposition jargon, so he can audit the logic by reading it.
- The previous agent's attempt failed to actualize this feature. Root
  cause unknown; this process guards against the likely cause (assuming
  instead of asking) by requiring a founder-confirmed worked example
  before any formula is written.
