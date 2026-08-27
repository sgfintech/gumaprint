# Operator Network — production routing (founder-stated 2026-08-27)

D2C never printed everything itself. It ran a **vetted network of offset
run operators** and routed each job by its run profile:

- **Small quantities / short runs** → small-machine operators
  (**19×28 machine class**; the workbook's "small machine printing,
  18×25 max running" is this class — max running < machine format).
- **Large volume** → larger, capable companies — e.g. **the 2M-piece box
  order** was placed on a **4-color machine** company.
- **Corrugated** → subcontracted entirely (Liberty Corrugated supplier
  quotation in the archive).

Vetting was done "by me or by PMOS" — the founder explicitly expects the
vetting function to live IN the product.

## What this means for PMOS architecture

1. **PMOS is a production ORCHESTRATOR, not just a shop OS.** The tenant
   may own zero presses. A job's production plan includes WHERE each
   process runs: own equipment or a vetted operator.
2. **Operator profiles** join the data model: machine class/format
   (19×28, 4-color large format…), max/min running size, colors,
   processes offered (print, lamination, diecut, gluing), quantity sweet
   spot, vetting status, and a **rate card** with freshness dates (same
   staleness system as paper prices).
3. **The routing rule is a quote-time decision**: the engine picks the
   operator class by run profile (as the founder did by instinct), and
   the chosen operator's rate card feeds the cost model. Open question:
   whose rates are the workbook tiers (CTP 225–280, 1st-1k 400, succ
   200…) — D2C's own machine, or standing operator rates? (Determines
   whether the current cost model is already an operator rate card.)
4. **This is the PrintAir provider ecosystem in embryo.** A one-man
   marketplace, run by hand for 12 years: inquiries in from FB,
   production out to a vetted network. PMOS formalizes the vetting into
   operator profiles; PrintAir scales the same pattern to many tenants.
   The founder has already operated the model the platform encodes.

## Founder inputs needed

- Roughly how many vetted operators, and in which classes?
- Rate cards: do operators quote per job, or hold standing rates D2C
  kept in its head/sheets?
- Did D2C own any press at all, or was all printing routed? (Decides
  whether "own equipment" is a first-class case or just another
  operator profile.)
- The 2M-pcs job: worth a corpus entry of its own if records survive —
  largest-scale data point available.
