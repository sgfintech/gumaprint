# 3D Mockup — the same dieline, standing up

_Added 2026-08-28. Pillar 3 of four. Try it: `npm run admin`, then
**http://localhost:4311/mockup.html**_

A mockup is not a second model of the box. It is the **same object** the
nester and the costing use, with fold angles applied — which is the whole
reason the four pillars share one atom. Panels hang off panels, flaps hang
off panels, every joint is a crease that exists on the flat blank, and
folding is just walking that tree.

Two skins, one geometry (your call):

- **Client** — a clean folded carton with board colour, soft shading and a
  floor shadow. Drag to rotate, scroll to zoom, and a slider that runs the
  fold from flat blank to closed box. This is what goes in a Messenger
  reply or a PrintAir listing.
- **Proof** — the same fold, translucent, with the panels labelled and
  their real dimensions on them. Body panels blue, flaps amber, glue flap
  green. This is what you look at before a blade gets cut.

Zero dependencies. It is CSS 3D transforms — the browser folds real
rectangles in real perspective, no library, no WebGL, no build step.

## Where the model comes from

**From a spec** — `L × W × H` through the Style A generator, the same one
the quote wizard uses.

**From a die we measured** — `POST /api/mockup/from-die` with the path to
any DXF or vector PDF. It folds the panel widths, body height and flap
depths the reader actually found, and stamps the result `measured` so a
measured model is never mistaken for a guess.

On your BECF file that round-trips exactly: the fold model reads back
**L 3.937" × W 1.969" × H 5.906"** — 100 × 50 × 150 mm, the a/b/c the
template was generated from. Nothing read the filename.

## Does it close?

A mockup that always looks fine proves nothing. So the model runs the
checks a blade maker would ask, and each one has a severity:

| check | what it asks |
|---|---|
| lid reach | does the lid depth cover the opening's W? |
| dust flaps | do the two opposite flaps clear each other? |
| tuck depth | does the tuck fit inside the wall? |
| glue flap | does the flap land inside the panel it glues to? |
| bottom lock | do the lock flaps reach far enough to interlock? |
| blank width | do panels + glue add up to the blank? |

Two of them are already findings, and both are pinned in
`test/mockup.test.ts`:

**1. Your golden-case dust flaps collide by 0.08".**
2 × 1.79" of dust flap swinging into a 3.5" opening. The Style A flap
defaults were fitted to one die (the Rejuv/Kensotakara blade) and they do
not scale. Marginal here — but it is the same debt that made the tall
BECF carton come out 5.8% too long, and it now shows up as a picture
instead of a number in a spreadsheet.

**2. A 10 × 10 × 5 box cannot be this construction at all.**
The lock flaps reach 4.04" across a 10" opening, so the bottom will not
lock. That is the **geometric proof of the tray hypothesis** from
`docs/NESTING.md` — the pastry box was never a tuck-top carton, which
means the engine has been costing the wrong *box*, not the wrong press.
The +44% at 5,000 pcs has an explanation now, and it is not the sheet.

## Not done yet

- **Artwork on the panels.** The client skin takes a board colour; it
  should take his printed artwork, mapped panel by panel. That is the
  thing that actually closes a sale, and it is the next increment.
- **Trays and crash-lock bottoms.** The generator only knows Style A. The
  10 × 10 × 5 finding is precisely a demand for a tray generator.
- **Collision rendering.** The checks *report* a dust-flap collision; the
  proof skin does not yet paint the overlapping area red.
- **Thickness.** Panels are zero-thickness planes. Real board at 0.389 mm
  matters for tight tucks, not for a sales render.
