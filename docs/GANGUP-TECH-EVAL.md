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

## 4b. Pacdora (added 2026-08-27, founder asked)

**What it is:** freemium SaaS with 3,000+ **parametric** dieline
templates — pick a style (FEFCO boxes, tuck end, tray, display, pouches,
paper bags…), type L/W/H + material + thickness, get the dieline
instantly; export AI/PDF/DXF + 3D mockup PNG. Since July 2025 they also
sell a **3D API + dieline-generator API** for integration (commercial).

**What Pacdora is NOT:** a quoting/costing system. It generates geometry
and mockups; it knows nothing about outs on a 43×31 sheet, supplier
prices, press costs, or NET-per-scenario. It does not compete with the
PMOS core — it lives at the presentation/prepress layer.

**Decode → decisions:**

1. **It validates our architecture.** `styleABlank()` IS a Pacdora-style
   parametric template — except powered by the founder's own measured
   construction rules, which no template store has.
2. **Adopt the FEFCO/ECMA taxonomy** (public industry standards) as the
   style library backbone: founder dialect ↔ standard code (e.g. "top
   tuck end, bottom locked" ≈ reverse/straight tuck with 1-2-3 snap-lock
   bottom; "clamshell"; "sleeve and drawer" = the Match Box job). PMOS
   speaks both languages; implementing FEFCO styles from the public spec
   is legitimate — copying Pacdora's template files is not.
3. **Candidate BUY at the presentation layer only:** their 3D API could
   render customer-facing mockups (the Reina-style mockup the founder
   makes by hand today) — optional, behind an adapter, never in the
   quoting path. Same seam rule as Phoenix.
4. **Immediate practical use for GumaPrint — capability extender, not
   just convenience (founder, 2026-08-27):** most free-tier styles the
   founder has built himself; but some he NEVER built — and over the
   years he turned clients away for exactly those, for lack of actual
   construction knowledge. Lost sales. Using Pacdora's free tier as the
   working reference for unfamiliar styles turns those refusals into
   accepted jobs: "not only relying on experience, but also on
   technology."
   The legitimate-use line: driving Pacdora's app as a TOOL inside
   GumaPrint's workflow (generating a dieline for a real job, per their
   tier terms) is what the product is for. Bulk-copying their template
   library into PMOS-the-product remains off-limits.
   **The conversion loop:** each unfamiliar style goes Pacdora reference
   → real GumaPrint job → measured production die → encoded into OUR
   style DB with tests (exactly the Style A path). Technology bootstraps
   the style; the delivered job makes it experience; the test makes it
   permanent. Over time PMOS's own style DB outgrows the need for the
   reference.
5. **Dieline export goes on our roadmap:** our blank generator already
   knows the geometry; emitting SVG/PDF dielines is a small step and
   removes the last reason to redraw blanks by hand.

## 4c. Pacdora subscription decision (founder proposal, 2026-08-27)

Founder tested the actual Rejuv box (3.5 × 2.3598 × 4.1402 in) in
Pacdora's generator — it produced the tuck-end blank with manufacture /
inner / outer dimensions (board-thickness compensation, 0.0197 in
caliper). Proposal: subscribe ($199/yr Pro or $708/seat/yr Business) as a
3–5 year bridge while PMOS learns, then graduate.

**Decision (agreed rationale):**

1. **YES — $199/yr Pro as a DESIGN TOOL — but timed, not immediate**
   (revised 2026-08-27: free tier does not allow downloads, so the paid
   tier is required for any dieline export). Since the founder's OWN
   archive (515 AI/PDF dies) covers every style he actually earned from —
   and his dies encode his margins/nesting, which Pacdora's don't — the
   core style DB is built from the archive at ₱0. Subscribe the day the
   first paying inquiry arrives for a never-built style, so a customer
   funds the bridge. Until then the free tier's on-screen dimension
   readouts serve as a no-cost cross-check reference.
2. **NO — Pacdora inside the per-quote loop.** Two hard reasons:
   (a) the app tiers ($199/$708) are the web app — the **API is
   Pacdora's separate enterprise product** (2025 launch, contact-sales
   pricing); automating the web app with a bot would violate its terms.
   (b) A per-quote external dependency contradicts the downloadable/
   offline PMOS vision and adds latency/availability risk to the
   2-minute promise.
3. **The bridge, done right — "measure once per style, not call per
   quote":** quoting needs only blank-spread-size = f(L, W, H, style,
   caliper) — a FORMULA, not a service. For each style: generate 3–5
   sizes in the Pacdora app (legit manual use), measure the exported
   dielines (same pipeline that decoded the Dalya die), fit our
   parametric blank function, pin with tests. After that the style is
   OURS forever, offline, free. Pacdora remains at the design/production
   layer for artwork dielines and brand-new styles. This is 4b's
   conversion loop made systematic — the "3–5 years" of learning
   compresses to roughly one afternoon per style.
4. If live API integration is ever genuinely wanted (3D mockups in the
   marketplace UI), request an actual API quote from Pacdora sales
   first — budget is unknown and separate from the app tiers.

## 5. Consequence for the roadmap

The PP-002 imposition-calculator engine extension stays **in-house** and
becomes part of the PMOS moat (works offline, private, no per-seat
third-party fee to pass on to subscribers). No external dependency enters
the quoting loop. This decision is reversible at exactly one seam: the
outs calculator sits behind a single interface, so a commercial engine
could be swapped in later without touching the pricing engine.
