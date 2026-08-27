# The 5-Minute Quote Flow

**Founder's target (stated 2026-08-27):** from "do you have sample boxes I
can see and choose from?" to a decision-ready quotation in **under 5
minutes** — against 45 minutes to 2 days manually (PP-002). The two most
common Messenger openers, verbatim from 12 years of inquiries:

> "do you have sample box i can see and choose from?"
> "do you have any box suggestion for my product packaging?"

These are also PrintAir pre-qualifying questions — the same flow serves
both channels.

## The pipeline

```
1. STYLE GALLERY   client asks for samples → system shows box styles
                   instantly (photos + names)
2. STYLE PICK      client taps a style → PMOS loads that style's
                   parametric dieline template from the style database
3. SPEC CONFIRM    system asks only what the template needs:
                   "W=? H=? L=?" (inches or cm) + qty + material
4. GANG-UP (auto)  blank generated from the style rules →
                   • running size spread chosen (15.5×21.5 / 12×18 /
                     15.5×24 / ...)
                   • outs per running size
                   • running sheets needed for qty (+ waste headroom)
                   • large sheets (43×31) to buy
5. QUOTATION FEED  those numbers drop into the scenario cost model
                   (his Excel, now costModel.ts) → TOTAL / GROSS / NET
                   at candidate prices → quote out via Messenger/email
```

Client decides while the conversation is still warm — the sale closes in
the same session that opened it.

## What each stage stands on (already built / to build)

| Stage | Exists today | To build |
|---|---|---|
| 1 Gallery | 12 years of REAL box photos (Kensotakara, Reina, Elegance, cake boxes, Box Samples folder + zip) | Style catalog data model; gallery UI/chat cards |
| 2 Style DB | Style A encoded (`styleA.ts`); FEFCO/ECMA public taxonomy adopted as backbone | Styles B, C, clamshell, sleeve-and-drawer, ... one founder interview each |
| 3 Spec confirm | Intake convention ("W=? H=? L=?", in/cm) in spec | AI Front Desk wiring (PP-001) |
| 4 Gang-up | `styleABlank` + `gangOnSheet` + running-size candidates, 12/12 tests | Running-size chooser (best-of candidates); waste/spoilage rule (founder input needed); outs calculator for stickers/fliers |
| 5 Quote feed | `costModel.ts` replays his workbooks to the peso | Rate book with freshness dates; quote document generator (his letterhead format, already captured) |

## The IP boundary (honest version)

- **FEFCO/ECMA style CODES and constructions**: public industry
  standards — free to implement ourselves. This is the "Pacdora-style
  technology" we build legitimately.
- **Pacdora's template files, images, and renders**: proprietary — never
  scraped, never copied.
- **The gallery photos**: the founder's OWN printed work. Better than
  generic 3D renders — a client choosing from real boxes D2C actually
  produced is simultaneously a style picker and a portfolio pitch.
  (Optional later: Pacdora 3D API, behind an adapter, for styles with no
  photo yet.)

## Founder inputs still needed for stage 4

1. Waste/spoilage rule: how many extra running sheets per job (setup +
   makeready)? His workbooks show yield headroom (e.g. 2,400 pieces for
   a 2,000 order) — is the rule "~20% over", a flat sheet count, or
   per-process?
2. Running-size chooser: given a blank, does he always try quarter sheet
   first, or does paper grain / press limits decide? (12×18 vs 15.5×21.5
   vs 15.5×24 — what picks the winner?)
3. Remaining styles, one interview each (clamshell next — 5 of 17 corpus
   quotes are clamshells, it's the #2 earner after tuck-end cartons).
