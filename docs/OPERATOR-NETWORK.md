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

## ANSWERED (founder, 2026-08-27): D2C owned NOTHING

*"D2C own none. Just knowledge, guts, and marketing decision."*

Consequences, all structural:

1. **Every cost tier in the workbooks is an OPERATOR rate card** — CTP
   225–280, 1st-1k 400/succ 200, diecut 500/200, gluing 0.50–1.00: these
   are the vetted network's standing prices as D2C knew them. The cost
   model we encoded IS the operator-network rate book. Freshness markers
   apply to every line.
2. **"Own equipment" is not a special case** — it's just another
   operator profile (one the tenant happens to control). The
   orchestrator model is PRIMARY, not an extension.
3. **GumaPrint can reboot asset-light**: the original business ran 12
   years on zero iron. The reboot needs the AI Front Desk + the engine +
   re-vetted operators — no capital equipment. The scarce asset was
   always the knowledge, and that is what is being encoded into PMOS
   right now.
4. **PMOS market widens**: subscribers don't need to own presses. Print
   brokers, resellers, designers-turned-sellers — anyone with clients
   and guts can run the D2C model with PMOS as the knowledge. "A print
   business in a box."

## ANSWERED (founder, 2026-08-27): network sizing & redundancy

**3–10 vetted operators per category**, deliberately redundant because
the most-vetted operator is often fully loaded: standing bench of
**2–3 small machines + 3 big machines, the rest backups — "the more the
better."** The SAME 3–10 redundancy pattern applies to **finishing
process operators** and **paper suppliers**.

Model consequence: routing is **capacity-aware failover**, not just
class matching. Operator profiles carry an availability/load status;
the engine routes to the preferred operator and falls through the bench
when loaded — exactly a primary-plus-replicas pattern. Supplier and
finishing benches work identically. Network health metric: bench depth
per category (alert when a category drops below the founder's floor).

## QUEUED — PP-006 candidate: auto call-center for network coordination

Founder: once the current two pain points are done (quote library +
Messenger automation), the next is an **auto call-center mini system
inside PMOS** that sends calls and messages — **WhatsApp, Telegram,
Viber, mobile numbers** — to coordinate the operator/supplier network:
availability checks, job dispatches, price reconfirmations (feeds the
freshness system), delivery coordination. Logged for later; not
designed yet. (Ecosystem note: this is GUMA AI Messenger / GumaDial
territory — the outbound twin of the inbound Front Desk.)

## Founder inputs still open

- Operator rate cards: standing rates (as the workbooks suggest) or
  re-quoted per job? How often did they reprice?
- The 2M-pcs job: worth a corpus entry of its own if records survive —
  largest-scale data point available.
