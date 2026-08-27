# Gang-Up Technology Evaluation — build, buy, or hook up?

**Question (founder, 2026-08-27):** can we copy the technologies of the
commercial gang-up/imposition products (Enfocus Phoenix, Ultimate
Impostrip, OneVision, printIQ, OnPrintShop), or hook up through their APIs
for gang-up capability?

**Short answer:** copy the *algorithms* (public knowledge — legal and
practical), not the products; build the quote-time outs calculator
in-house; treat the Phoenix REST API as a possible *later* production-stage
add-on, not a dependency; do not build on printIQ/OnPrintShop at all —
they are the competition for PMOS itself.

---

## 1. The distinction that decides everything

The commercial tools solve **production imposition**: generating
press-ready ganged PDF layouts (marks, bleeds, dielines, JDF/JMF to the
press). PP-002 needs **quote-time outs estimation**: how many pieces fit a
43×31 sheet, so a price can be computed in seconds. These are different
problems:

| | Quote-time outs | Production imposition |
|---|---|---|
| Input | dimensions + sheet + margins | print-ready artwork files |
| Output | an integer (outs) + layout sketch | press-ready ganged PDF |
| Precision needed | counting, not micron placement | full prepress fidelity |
| When | at inquiry, hundreds of times | at job release, once per run |
| Difficulty | ~arithmetic + simple packing | genuinely hard, decades of R&D |

The 45-minute pain in PP-002 is the *quote-time* problem. Buying a
production-imposition suite to answer "how many fit?" is a truck to
deliver a letter.

## 2. What the commercial products actually are

- **Enfocus Phoenix** — AI print-planning/imposition, "digital twin" of
  the production floor; confirmed **REST API** for MIS/workflow
  integration. Pricing is contact-sales/reseller (SoftwareOne, Significans);
  no public price — enterprise-tier licensing. The only one of the five
  that could realistically serve as a *bolt-on ganging engine* via API.
- **Ultimate Impostrip** — enterprise imposition automation, JDF/JMF
  integration into major MIS; same class as Phoenix, heavier.
- **OneVision** — prepress automation suite (hotfolder/XML), aimed at
  large-format/signage hubs.
- **printIQ** — a full cloud Print MIS with ganging *inside it*. Its
  IQconnect API is **for printIQ customers** to integrate their own
  instance — it is not a standalone ganging service you can call.
  Strategically: printIQ IS what PMOS wants to become. Building PMOS on
  printIQ would be building our product on a competitor's subscription.
- **OnPrintShop** — web-to-print storefront with layout pipelines; same
  strategic conflict, storefront-side.

## 3. Can we "copy their technologies"?

Their **code**: no — proprietary, licensed, and legally off-limits.

Their **underlying algorithms**: yes — 2D rectangular packing, guillotine
layouts, and nesting are published, decades-old computer-science material
with active open-source implementations (GitHub topics: imposition,
2d-bin-packing, nesting; `libnest2d` for irregular-shape nesting — the
engine class used in 3D-printing slicers; SVGnest similarly). Implementing
outs computation from public algorithms is not copying anyone's product —
it is how those products were built in the first place.

For GumaPrint's actual product mix the math is friendlier still:

- **Fliers (H×L), labels, rigid rectangles:** grid packing with the two
  orientations + hybrid split layouts — exact, closed-form-ish, trivially
  fast. `outs = best over layouts of floor-arithmetic with gripper/bleed
  margins`. No research needed.
- **Stickers (diameter):** circles on a grid (square vs hex packing with
  cut-margin) — closed-form.
- **Boxes (H×L×W):** the real work is the **unfolded blank** (dieline)
  from box style + dimensions; once the blank's bounding shape is known,
  it packs like a rectangle (plus optional interlocking/rotation
  refinements later). This is where the founder's Illustrator knowledge
  gets encoded — and where the validation corpus (ENGINE-VALIDATION-PLAN
  Phase B) keeps us honest.

## 4. Decision

1. **Build in-house (now):** a deterministic quote-time outs calculator —
   rectangles + circles + box blanks on configurable stock sheets
   (43×31 first), rotation-aware, bleed/gripper/margins as parameters.
   Small, testable, no license, no per-call cost, works offline — which
   the downloadable-license PMOS vision requires anyway. Validated
   against the founder's real Illustrator gang-ups (Phase B gate).
2. **Adopt open-source selectively (later, if needed):** `libnest2d` or
   SVGnest-class nesting only when irregular die-cut shapes demand
   true-shape nesting. Check licenses before embedding (LGPL/MIT vary) —
   relevant for the sellable/downloadable product.
3. **Phoenix REST API = optional future production add-on:** if GumaPrint
   volume ever justifies automated press-ready gang layouts, Phoenix is
   the integration candidate — behind a PMOS adapter interface so it
   stays optional and the core never depends on an enterprise license.
   Get an actual quote before planning anything around it.
4. **Never build on printIQ / OnPrintShop:** competitors to PMOS's own
   category. Studying their *feature lists* for the subscription pitch is
   fair game; depending on their platforms is strategic self-harm.

## 5. Consequence for the roadmap

The PP-002 imposition-calculator engine extension stays **in-house** and
becomes part of the PMOS moat (works offline, private, no per-seat
third-party fee to pass on to subscribers). No external dependency enters
the quoting loop. This decision is reversible at exactly one seam: the
outs calculator sits behind a single interface, so a commercial engine
could be swapped in later without touching the pricing engine.
