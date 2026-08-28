# The four pillars are one pipeline

_Written 2026-08-28, after the founder named them: dielines/diecut,
nesting & imposition, 3D mockup, cost calculator / quote wizard — and
asked how the quote wizard sits inside or outside the rest._

They are not four features. They are one pipeline around **one object**,
and the quote wizard is not a sibling of the other three — it is the door
you walk in through.

```
                        ┌──────────────────┐
   a die file ────────► │                  │
   (DXF / PDF)          │     DIELINE      │ ◄──── L x W x H + style
                        │  panels, folds,  │       (generate when no
   a real blade ──────► │  cut vs crease   │        die exists yet)
                        └────────┬─────────┘
                                 │  one object, every consumer
                 ┌───────────────┼────────────────┐
                 ▼               ▼                ▼
          ┌────────────┐  ┌────────────┐   ┌────────────┐
          │  NESTING   │  │   MOCKUP   │   │   COST     │
          │ bed, outs, │  │  fold the  │   │  rates x   │
          │ parent,    │  │  panels in │   │  sheets x  │
          │ press      │  │  3D        │   │  processes │
          └──────┬─────┘  └──────┬─────┘   └──────┬─────┘
                 │               │                │
                 └───────────────┴────────────────┘
                                 ▼
                        ┌──────────────────┐
                        │   QUOTE WIZARD   │  ← the surface
                        └────────┬─────────┘
                                 ▼
                        ┌──────────────────┐
                        │   FRONT DESK     │  ← the door clients use
                        └──────────────────┘
```

## Why this shape and not four apps

**The dieline is the atom.** Panels, fold lines, cut lines, blank size.
Every other pillar consumes exactly that:

- **Nesting** needs the blank's outline. Nothing else.
- **Mockup** needs the panels and the fold graph — which is the crease
  lines the dieline reader already separates out. The 3D is a fold of the
  same data, not a second model of the box.
- **Cost** needs the nesting result (how many sheets) plus the rate book.
- **Quote** is cost, dressed for a human.

Build them against four different internal shapes and you get four
products that disagree about what a box is. Build them against one and
each new pillar makes the others better for free: the day the dieline
reader learned to measure a real die, the nester got 12.5% more accurate
on that shape without a line of nesting code changing.

## Where the money is, pillar by pillar

| pillar | what it protects | evidence |
|---|---|---|
| Dieline | correctness of everything downstream | predicted blank vs measured: 8 up instead of 9 |
| **Nesting** | **margin** | Beaumich: 3 beds per parent, not 2 — a uniform packer buys 50% more paper |
| Mockup | conversion | the client says yes before a competitor replies |
| Quote | speed | 45 min – 2 days, down to minutes |

Nesting is first because it is where the known defect lives, and because
it is the only pillar a competitor cannot copy by buying a subscription.

## Status, 2026-08-28

- **Dieline** — done for reading. DXF and vector PDF both decode; his own
  archive decodes. Generating a blank from L/W/H + style is done for
  Style A only, and overstates tall cartons (a known debt).
- **Nesting** — done for identical blanks: exact guillotine nesting with
  rotation and 180° meshing, over every (parent × bed × press) route,
  ranked by money. See `docs/NESTING.md`. Not done: mixed items on one
  sheet (two SKUs ganged together), non-rectangular nesting.
- **Mockup** — done for rectangular cartons. One fold model, two skins
  (client / proof), CSS 3D, zero dependencies, folding either a generated
  Style A blank or a die we measured. See `docs/MOCKUP.md`. Not done:
  artwork on the panels, tray and crash-lock constructions, board
  thickness.
- **Cost / Quote** — running, Neon-backed rate book, live at
  `localhost:4311`. Auto mode now calls the nester instead of guessing.
- **Front Desk** — answering, holding every price for approval.

## The rule that holds it together

Measured beats predicted, and an output is never an input.

- The **bed** is an output of the gang-up (R6), not something you type in.
- The **blank** is an output of the die when a die exists — measure it.
- The **parent sheet and press** are outputs of the route chooser, not
  assumptions baked into the cost model. That assumption is what made the
  pastry box quote +44% at 5,000 pcs.
- What the founder has not confirmed is never invented. Not a rate, not a
  sheet size, not an MOQ. The system says "I need to confirm this" and
  flags it, in every pillar.
