# Nesting & imposition

_Added 2026-08-28. Pillar 2 of four — see `docs/ARCHITECTURE-PILLARS.md`._

## What it does

Given a blank, it enumerates **every route that is physically possible** —
each parent sheet × each bed the blank can form × each press that can grip
that bed — nests the blank guillotine-cuttably into each, prices the
route-dependent costs, and ranks by money.

```
cd packages\outs-calculator
npm run demo                 # faithful mode, unchanged
```

Auto mode inside `quoteJob` now calls it instead of guessing with a
bounding box.

## The guillotine constraint is real

Every sheet in this trade is cut on a guillotine: each cut runs edge to
edge, all the way across whatever is in front of the blade. A packing a
generic rectangle packer loves is worthless if the cutter cannot produce
it in straight passes.

So the nester is a recursive best-of — cut vertically at x, cut
horizontally at y, or lay a uniform grid in either orientation — memoised,
and it only tries **canonical** cut positions (sums i·w + j·h), because an
optimal guillotine cut can always be slid flush against the pieces it
separates. That turns a hopeless continuous search into a small one. It
runs in milliseconds.

It reproduces every layout you actually cut:

| case | result |
|---|---|
| Beaumich bed 15.5×27 on 43×31 | **3 beds** — `cut down at 15.50" \| 1x1 upright \| 1x2 rotated` |
| your standard bed 15.5×21.5 | **4 up, 100% of the sheet** — R1 rediscovered, no offcut |
| BECF tuck-top blank | 9 up |
| golden-case bed 13×24.5 | 3 up |

## The bed is an output (R6), mechanised

Beds are not arbitrary rectangles and they are not equal splits of the
parent. They are exactly what a grid of blanks needs — which is why your
Beaumich bed came out 15.5×27 and your standard one 15.5×21.5.

So the chooser generates beds from the blank: cols × rows, either
orientation, and two heights per grid — plain stacked, and **rows meshed
180° so the lock flaps interleave** (R3), saving 0.44" per boundary.

Meshing is only offered along the blank's own height axis. Flaps
interleave because the head of one blank faces the foot of the next; turn
the bed on its side and that stops being true. A rotated bed gets no
saving.

**Given only "the blank is 15.5 × 9.29", the chooser picks:**

```
bed 15.5 x 26.99 = 1x3 MESHED -> 3 up
3 beds per 43x31 = 9 per parent, 97% yield
cut down at 15.50" | 1x1 upright | 1x2 rotated
```

That is your Beaumich layout, arrived at from cost alone.

## Parent sheets and presses are data, not assumptions

This is the variable that was missing when the engine failed the pastry
box at volume. It modelled one parent and one route, so cost stayed linear
and the price could not fall the way your real ladder falls.

`src/nest/sheets.ts` now carries both as data, and every entry is marked
**confirmed** or **candidate**:

- **confirmed**: 43×31 parent; the small 19×28 press. That is all you have
  actually told me.
- **candidate**: 25×38, 23×35, 28×40 parents; the big 4-colour press with
  a guessed maximum sheet.

Candidates never price a live quote unless explicitly enabled, and every
candidate route lists what it is assuming — including that its paper price
was **scaled by area** from your 43×31 rate, which is a guess, not a
quote from your supplier.

When a candidate route would genuinely beat the best confirmed one, the
result carries an `unlocks` list: the exact question worth asking your
supplier. When it would not, it stays quiet. No busywork.

## Two findings you should look at

**1. The nester thinks it can beat your Rejuv layout by one out.**
On the golden-case blank it picks a 2-up meshed bed, 5 beds per parent =
**10 per parent**, against the 9 per parent your 3-up bed gave — and
quotes ₱6.60 instead of ₱7.05. That is either a real improvement or the
meshing assumption applied where the flaps do not actually interleave.
**Worth your eyes before it prices anything real.**

**2. The pastry box still cannot fall, and the reason is probably not the press.**
With candidate routes enabled the 10×10×5 ladder barely moves
(₱54.85 / ₱47.50 / ₱43.20 / ₱41.75). No parent sheet gangs a 40.78" blank
more than 1 up — 28×40 is not even wide enough.

Which points somewhere else entirely. A 10×10 footprint needs
10+10+10+10 = 40" of panels **as a tuck-top carton**. But cake and pastry
boxes are usually not tuck-tops — they are **one-piece trays** (crash-lock
or pinch-lock, often with a separate lid), and a tray blank for 10×10×5 is
roughly 20×20":

| construction | blank | on 43×31 | parent area per piece |
|---|---|---|---|
| tuck-top Style A | 40.78 × 17.79 | 1 up | 1,333 sq in |
| one-piece tray | ~20 × 20 | 2 up | **667 sq in** |

**Half the paper per piece.** That would move ₱43.20 a long way toward
your ₱30.

**The question that settles it:** your 10×10×5 pastry box — was it a
tuck-top carton, or a one-piece tray? If it was a tray, the engine has
been costing the wrong box, not the wrong press, and the fix is a tray
blank generator rather than a bigger sheet.

## Not done yet

- **Mixed-item imposition** — two different SKUs ganged on one sheet to
  share a run. Common on small jobs, and the current nester only handles
  identical blanks.
- **Non-rectangular nesting** — blanks are packed by bounding box plus the
  meshing saving. True shape nesting (interlocking irregular outlines)
  would find more, and the dieline reader already supplies the outline it
  would need.
- **Gripper and trim** are modelled (`usable()`) but not yet subtracted by
  default — I need your real gripper margin per press.
- **Route cost** covers paper, offset, die-cut and lamination. Fixed costs
  do not vary by route, so they sit outside the ranking.
