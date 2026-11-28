# Packaging Studio — a Pacdora-class workflow inside GumaPrint (plan, 2026-09-26)

_Context: the founder asked ChatGPT to inspect pacdora.com and find cheaper options; ChatGPT
proposed re-developing the concept inside D2C. This is the review of that proposal against
what GumaPrint already has, and the plan that follows from it._

## 1. Verdict on the ChatGPT iteration

**Right on strategy, wrong on where the work is.**

Right:
- Don't buy Pacdora for the shop. The commercial tier is the expensive one, and the 3,000
  templates are mostly structures the shop never prints (E-flute mailers, pouches, cans).
- Parametric structures, not a template library. Dimensions in → geometry out.
- Rebuild the *concept*, never copy their files, models or templates.
- The end state is a print-to-production pipeline, not a mockup toy.

Wrong or missing:
- **"Start with the parametric dieline engine and 3D folding — the two hardest pieces."**
  For a print shop the hardest piece is the one Pacdora does not have at all: the gang-up
  and the costing. That is the trade secret, and it is already ~60 % built in
  `packages/outs-calculator` (blank builders, guillotine nesting, 180° interleave,
  bed packing, route chooser, rate book, calibrated on real jobs). 3D folding is a
  rendering problem — commodity three.js work.
- **It ignores what exists.** GumaPrint already has: a dieline *reader* (DXF/PDF → measured
  blank), Style A and clamshell *builders*, a fold model with "does the die close" checks,
  a live Front Desk, a box library with 76 priced entries, and a pager loop with the founder.
  ChatGPT's plan starts from zero.
- **Template libraries get the construction wrong for this shop.** Pacdora's own
  "cosmetics box" for 6.3 × 6.2 × 2.25 (the exact Telegram test job) is a straight tuck
  carton — not the one-piece long-side-hinge clamshell the founder actually builds. A
  library of *someone else's* structures would have quoted the wrong box. The family →
  construction knowledge has to be the shop's own; the box library is where it lives.
- **Scope.** "Canva + Pacdora + Printify + AI" is four products. The GUMA ONE scope
  discipline applies: build the next thing the founder needs to approve a quote faster,
  and let the customer-facing studio fall out of that.
- Pacdora's inner/outer dimension math (caliper-aware: 6.3 manufacture → 5.71 inner /
  6.34 outer at 1.5 mm board) is worth copying *as an idea*: it is the answer to the
  lid-and-base clearance question. Board caliper becomes a first-class parameter.

**Can Pacdora's technology be patterned inside D2C/GumaPrint? Yes** — and the honest
framing is: GumaPrint is already a Pacdora with the pricing brain Pacdora lacks and
without the picture Pacdora has. The plan below adds the picture.

## 2. What exists vs. what Pacdora offers

| capability | Pacdora | GumaPrint today | gap |
|---|---|---|---|
| pick a structure | 3,000 templates | 2 builders (Style A, clamshell) + family map in the box library | lid-and-base, hinged tray, sleeve, mailer builders |
| dimensions → dieline | yes, caliper-aware | blank *bounding box* + panel widths; no cut/crease geometry export | geometry model + SVG/PDF/DXF export; caliper |
| read an existing dieline | no | yes (DXF/PDF analyzer, gang on 43x31) | — |
| 3D fold / mockup | yes, photoreal | fold model + closure checks, **no renderer** | three.js viewer, artwork on panels |
| artwork upload + preflight | basic | none | PDF preflight (CMYK, bleed, dpi, fonts) |
| **gang-up / imposition** | **no** | stack, strip, bed pack, guillotine, route chooser — validated on die files | multi-blank (lid+base), imposition SVG |
| **costing / quotation** | **no** | rate book, cadence, engine calibrated to ±2 % on a live job | per-press rates, waste rule, markup bands |
| customer intake | no | Messenger Front Desk, Taglish, pager to founder | — |
| approval / production | no | draft queue on Neon | approval UI, production ticket |
| price | $108–708/seat/yr | own | — |

## 3. Architecture (one geometry atom, four consumers)

```
spec (L,W,H, family, board, window, finishes)  ←  Front Desk / Studio UI / prompt
        │
        ▼
  BLANK BUILDER  (blanks/*.ts)  → Blank { panels[], creases[], cuts[], flaps[], bbox }
        │
        ├──► DIELINE RENDER   → SVG / PDF / DXF   (blade maker, client "dieline")
        ├──► GANG-UP          → Layout { placements, strip, stripsPerParent }
        │        └──► IMPOSITION RENDER → SVG (the founder's artboard)
        │        └──► COSTING → quote lines → price (hold / auto)
        └──► FOLD MODEL       → 3D mesh → three.js viewer (+ artwork textures)
                                          → PNG/GLB for Messenger and the client link
```

The `Blank` type grows from "bounding box + panel widths" to real 2-D geometry
(polylines tagged cut / crease / glue / window). Everything downstream reads that one
object. This is the single non-negotiable design rule; it is what keeps the mockup
honest against the dieline the blade maker gets.

## 4. Phases

Each phase ends with something the founder uses on a live quote the same week.

### Phase 0 — close the loop that is open (now → 2 weeks)
- Deploy the clamshell builder + short pager + per-large lamination; enter the 7 rate lines.
- Answer Q1–Q6 from the calibration doc as inquiries arrive.
- First cake-box inquiry → lid-and-base interview → builder (needs caliper + clearance).
- Approval queue in the console (drafts are on Neon already; UI is missing).
- **Done when:** two families quote within ±10 % of the founder on live jobs.

### Phase 1 — Blank geometry + dieline export (2–3 weeks)
- `Blank` v2: panels/creases/cuts as geometry; `styleA`, `clamshell` migrated; `lidAndBase`,
  `hingedTray`, `sleeve`, `mailer (RETT)` added as the shop needs them.
- Board caliper model: manufacture / inner / outer dimensions (Pacdora's idea, our
  boards: FC15/18/20, Carrier, chipboard, E-flute).
- Export: SVG (cut red / crease blue / bleed green), PDF, DXF. Round-trips through the
  existing dieline *reader* as its own test: build → export → analyze → same blank.
- **Done when:** the blade maker accepts an engine-generated DXF for a real job.

### Phase 2 — Imposition render + gang-up v2 (2–3 weeks)
- `Layout` emitted by the nester with placements; SVG of the running strip and the parent.
- Multi-blank ganging (lid + base on one strip or split).
- Regression suite: the 61 workbook blocks + die files + every founder gang-up since
  (`docs/corpus`). A miss → a question to the founder → a rule with the row as its test.
- Pager gets a link/PNG of the proposed imposition, so "gang it up" becomes "check this".
- **Done when:** the founder approves three drafts without redrawing in Illustrator.

### Phase 3 — 3D mockup (3–4 weeks)
- Fold model → mesh (panels as quads on crease hinges, open/close slider like Pacdora's).
- three.js viewer in the admin console; artwork PDF/PNG → texture per panel; board
  material presets (kraft, white FC, matte/gloss lam, foil accent).
- Static PNG render server-side (Cloudflare Browser Rendering or a small Node service) so
  the Front Desk can *send a picture* with the quotation — "here's your box".
- Public mockup link (`guma.one/m/<id>`) on Cloudflare Pages: rotate, open/close, approve.
- **Done when:** a client approves artwork from the link instead of a PDF proof.

### Phase 4 — Packaging Studio, self-serve (4–6 weeks)
- Web UI on guma.one: family → dimensions → board → finishes → live 3D → live price
  (auto where graduated, "we'll confirm" where on hold) → artwork upload → preflight
  (CMYK/RGB, bleed, dpi, fonts, safe area, artwork-vs-dieline) → DP payment → production
  ticket (dieline DXF, imposition, artwork, spec sheet) into the shop queue.
- Same engine, same rate book, same library as the Front Desk — one brain, two doors.
- **Done when:** a first-timer orders a standard box end-to-end with no chat.

### Phase 5 — Prompt-first + PMOS (ongoing)
- "Make me a 6×4×2 kraft mailer for a soap brand" → family, dims, board, finishes →
  the same pipeline. The Front Desk parser already does half of this.
- Package the four pillars as PMOS for other shops (their rate book, their families).

## 5. Build principles (carry-overs)

- Physics in the engine, evidence in the library, judgement with the founder. No
  curve-fitting prices.
- A construction enters the engine only from the founder's drawing or a measured die.
- Never seed a rate the founder did not state.
- Never scrape or import Pacdora templates/models. The diecuttemplates.com free tier and
  the shop's own die files are the reference material.
- Every phase is validated on a live job before the next starts.

## 6. Rough effort

Solo founder + this assistant, part-time on GumaPrint alongside GI/SafeGuard: Phases 0–2
≈ 6–8 weeks, Phase 3 ≈ 4, Phase 4 ≈ 6. Roughly a quarter to a customer-facing studio
that quotes from the shop's own numbers — versus Pacdora Business at $708/seat/year for
a mockup of the wrong box.
