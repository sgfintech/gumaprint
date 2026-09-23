# HANDOFF — GumaPrint / PMOS Print SaaS — 2026-08-27 (rev 7, 3D mockup)

> **rev 3 (2026-08-28):** the admin console is wired end-to-end — API
> server, rate book UI, quote wizard, Neon backend. **Run book:**
> [`docs/ADMIN-CONSOLE.md`](ADMIN-CONSOLE.md). Short version:
> `cd packages\outs-calculator` then `npm install`, `npm run admin`,
> open http://localhost:4311. For Neon: `npm run db:push` once, from
> your own PowerShell.
>
> **rev 4 (2026-08-28):** the AI Front Desk answers Messenger inquiries
> (PP-001) — instant intake, held quotes, tightened anomaly guard.
> See [`docs/FRONT-DESK.md`](FRONT-DESK.md) and try it at
> http://localhost:4311/frontdesk.html
>
> **rev 5 (2026-08-28):** dieline reader — `npm run die -- <file>` turns
> any DXF or vector PDF die into a measured blank + gang-up. See
> [`docs/DIELINE-READER.md`](DIELINE-READER.md), which also carries the
> build-vs-subscribe answer on diecuttemplates.com.
>
> **rev 6 (2026-08-28):** nesting & imposition — exact guillotine nesting
> over every (parent x bed x press) route, ranked by cost. It reproduces
> his Beaumich bed from the blank alone. See
> [`docs/NESTING.md`](NESTING.md) and
> [`docs/ARCHITECTURE-PILLARS.md`](ARCHITECTURE-PILLARS.md).
>
> **rev 7 (2026-08-28):** 3D mockup — the dieline folded, client skin and
> die-proof skin on one geometry, zero dependencies. See
> [`docs/MOCKUP.md`](MOCKUP.md) and http://localhost:4311/mockup.html

> **2026-09-23 — SUPERSEDED IN PART.** A full business-cycle review and
> the Messenger build happened a month later. Read
> [`HANDOFF-2026-09-23-MESSENGER.md`](HANDOFF-2026-09-23-MESSENGER.md)
> first — it carries the current state, the next action, and the traps.
> Also new: [`BUSINESS-CYCLE-REVIEW.md`](BUSINESS-CYCLE-REVIEW.md) and
> [`MESSENGER-CONNECT.md`](MESSENGER-CONNECT.md).

**For:** the founder (Sam / JL) and any future session or agent resuming
this work. Everything below is committed to `D:\All Apps\GumaPrint`
(local git repo, branch `main`, ~25 commits today; no remote yet).

---

## 1. What GumaPrint is

Rebrand and asset-light reboot of **D2C Printing Services** (12 years,
Puerto Princesa, FB page ~6K followers, halted ~2–3 years ago). D2C
owned **no press** — "knowledge, guts, and marketing decision": inquiries
in from Facebook, production routed to a vetted operator network.
GumaPrint = the same business with the founder's knowledge encoded in
software (PMOS), positioned as: **D2C proves PMOS. PMOS powers D2C
(GumaPrint). PrintAir brings opportunities to GumaPrint and other
providers.** PMOS end-state: print SaaS "works like POS", later a
downloadable licensed product; the features are validated here first.
(The GUMA-ONE monorepo convergence plan remains FROZEN awaiting founder
approval — nothing in apps/pmos or apps/printair was touched.)

## 2. Repo map (D:\All Apps\GumaPrint)

```
docs/
  PAIN-POINT-LEDGER.md        PP-001..003 captured (see §3)
  ENGINE-VALIDATION-PLAN.md   validation gate; engine UNVERIFIED until passed
  GANGUP-TECH-EVAL.md         build-vs-buy: build in-house; Pacdora decisions
  OUTS-CALCULATOR-SPEC.md     interview log; rules R1–R7; die decodes
  QUOTE-FLOW-SPEC.md          the 5-minute quote flow (5 stages)
  OPERATOR-NETWORK.md         orchestrator model; bench redundancy; call-center queued
  KNOWLEDGE-LIBRARY.md        library v1 map (this session's harvest)
  ADMIN-CONSOLE.md            run book: admin server, rate book, Neon (rev 3)
  FRONT-DESK.md               Messenger auto-answer: send tiers, Meta checklist (rev 4)
  DIELINE-READER.md           read any DXF/PDF die back into a blank (rev 5)
  ARCHITECTURE-PILLARS.md     the four pillars as one pipeline (rev 6)
  NESTING.md                  guillotine nesting + route chooser (rev 6)
  MOCKUP.md                   3D fold model + client / proof skins (rev 7)
  corpus/
    pakul-diecut-final.pdf    Dalya Skin production die (corpus #1)
    QUOTATION-CORPUS.md       17 structured historical quotes
    quotations-raw.json
    SHELFBOX-WORKBOOK.md      master workbook decode (7 sheets)
    corpus_shelfbox_raw.json  full cell dump (~500 rows)
  library.json                121 priced jobs + beds + layouts + rates (v1)
packages/outs-calculator/     TypeScript engine v0.2, 35/35 vitest green
  src/types.ts     BoxSpec (W/H/L, in|cm), StyleAParams (die-fitted)
  src/styleA.ts    top-tuck-end/bottom-locked blank from client spec
  src/gang.ts      grid gang, both rotations; margin default 0.08in
  src/plan.ts      R4 wastage (flat 100–200 extra runnings) -> sheets
  src/strip.ts     R6 strip model: bed is an OUTPUT; bestStripPlan (R6b both orientations)
  src/pricing.ts   R7 rules: per-1k tiers on runnings, lamination/sq-in,
                   finish-count estimator, margin x1.5 round-up
  src/rateBook.ts  every rate w/ provenance + STALE flags (2023 archive
                   rates stale-marked; golden-case rates current);
                   staleRatesUsed() feeds quote warnings
  src/quote.ts     quoteJob() — the WHOLE pipeline in one call; two
                   modes: 'faithful' (founder-given ups+bed, reproduces
                   his numbers) and 'auto-estimate' (bounding-box strip
                   packing, labeled ESTIMATE until R5 interleave lands)
  src/library.ts   loadLibrary()/findSimilar()/anomalyCheck() — quotes
                   are checked against the historical price band of
                   similar jobs (verdict in/below/above-band)
  src/cli.ts       terminal quoting; src/index.ts barrel export
  test/            corpus1-dalya, costmodel (his Excel replayed to the
                   peso), plan, strip, golden-rejuv (3-pass golden
                   case), quote (end-to-end + library + anomaly guard)
```
Run tests (PowerShell 5.1 has NO `&&` — use separate lines or `;`):
```powershell
cd "D:\All Apps\GumaPrint\packages\outs-calculator"
npm install
npx vitest run
```
Run a quote: `npm run demo` (faithful golden case: bed 13×24.5, 3 outs,
598 large, quote ≈₱7.00–7.05, anomaly IN-BAND vs 12 comparables); any
box: `npx tsx src/cli.ts --L 10 --W 7.5 --H 12.5 --unit cm --qty 3000
--material "Foldcoate 18 sand" [--ups N --bedL x --bedW y] [--like
"perfume box"]` — stale materials print reconfirm warnings.
Known engine-vs-notepad gap: ₱94 on the golden case (diecut ₱100
unexplained + finish 5,107 vs his 5,100 estimate) — parked in tests.

## 3. Pain points captured

- **PP-001** Messenger inquiries outran human response; hundreds of
  leads lost → AI Front Desk (24/7, Taglish, spec extraction, instant
  price or bounded estimate, follow-ups, human handoff with context).
- **PP-002** Quoting owner-only, 45min–2 days (Illustrator gang-up +
  Excel + supplier reconfirm) → the engine now in packages/.
- **PP-003** No system of record; job knowledge scattered in threads/
  files/memory → PMOS job record = his own 14-column schema
  (found designed-but-never-filled in `D2C Printing Job Details.xlsx`).
- **Queued next (founder's order):** finish library → **FB Messenger
  automation** (webhook capture of replies to paid posts + instant
  response) → **auto call-center** (WhatsApp/Viber/Telegram/mobile
  outbound to coordinate operators & suppliers).

## 4. Founder rules encoded (all tested)

- **R1** bed 15.5×21.5 = quarter of 43×31 (supplier large sheet, inches).
- **R2** Style A blank: W|L|W|L|glue(0.78"), lid depth = W, tuck 0.71",
  dust flaps 1.79", bottom locks 2.07/1.97", per-panel allowances
  (+0.010 / −0.014 / height +0.010) — fitted from the Dalya die.
- **R3** 2-up opposed 180° with lock-flap bands interleaved.
- **R4** wastage = FLAT 100–200 extra runnings (all processes);
  refinement open: scale with process count? (measured 33–100 on
  simpler workbook blocks).
- **R5** layout chooser = most economical outs: translation, 180°
  opposition, vertical offset, and "2 symmetric + 1 opposite" (sample
  layout for the 2+1 still awaited).
- **R6** **bed is an OUTPUT of the gang-up** (his words: gang-up →
  running size → large pcs to buy → price/pc). **R6b**: strips cut
  along EITHER dimension of 43×31 (golden case needed along-43).
- **R7 golden case** (Rejuv set L3.5×W2.36×H4.14 in, 5,000 pcs): three
  founder passes, final tally = Paper 10,750 + CTP 900 + running 2,400
  + lam 3,715 + diecut 800 + gluing 3,825 + Lalamove 1,000 = **23,390 →
  unit 4.678 → quote ₱7.05** (margin ×1.5, round up ₱0.05). Tiers count
  RUNNING SHEETS; lamination = bed area × ₱0.007 × runnings needed;
  finish = yield − ~5% damages. The day's three passes (7.90→7.10→7.05)
  are kept as regression markers — the argument for the engine.

## 5. Strategy decisions on record

- **Build gang-up in-house** (public algorithms; Phoenix API = optional
  future production add-on behind an adapter; never build on
  printIQ/OnPrintShop — they are the competition).
- **Pacdora**: taxonomy (FEFCO/ECMA) free to implement; their assets
  off-limits; free tier = reference viewer only (no downloads);
  **subscribe $199/yr only when the first paying unfamiliar-style job
  arrives**; "measure once per style, not call per quote" — style DB
  is fitted from HIS dies (₱0) + Pacdora exports for never-built styles.
- **Operator network**: PMOS is a production ORCHESTRATOR. 3–10 vetted
  operators per class (2–3 small 19×28 machines, 3 big 4-color, rest
  backups; same bench pattern for finishing + paper suppliers);
  capacity-aware failover routing; all workbook tiers are operator
  rate cards; 2M-pc job = largest historical data point (records TBD).
- **Gallery = his own printed boxes**, not stock renders.

## 6. Open founder questions

1. Diecut ₱800 vs tier's 700 — where's the extra ₱100?
2. Off-cut disposition (18–19" strips from non-dividing beds).
3. R4 refinement: waste scale with process count?
4. Operator repricing cadence (standing rates vs per-job).
5. 2M-pc job records, Dalya job qty/price (corpus completion).
6. Style B/C (cake/window, cookie) construction interviews; clamshell
   die hunt (NWhite/Boncodin subfolders).
7. Beds 26×34 / 36×36 / 38×22 / 31×26 — other parent sheet sizes?

## 7. Next actions (in founder's chosen order)

0. **DONE this session — engine assembled (v0.2)**: rate book with
   freshness, quoteJob() end-to-end (faithful + auto-estimate modes),
   library lookup + anomaly guard, CLI. Founder should run `npm run
   demo` on his machine and judge the output — his eyes are the last
   test.
1. **Library growth**: OCR the 4 image quotes; parse remaining workbook
   blocks; mine remaining client folders (Neil Padilla–Dalya numbers,
   Boncodin clamshell die); encode clamshell (style #2).
2. **Messenger automation (PP-001 build)**: Meta app + page webhook →
   inquiries land in PMOS instantly; Front Desk answers from
   library.json + quoteJob(); requires FB App review (pages_messaging),
   page token; test on the D2C page before GumaPrint page exists.
3. **Auto call-center** (queued third): outbound WhatsApp/Viber/
   Telegram to operators & suppliers; feeds availability + freshness.
4. Engine debts: R5 interleave/2+1 packing for auto mode (founder's
   sample layout awaited); auto-estimate blank heights vs real dies
   (Style A defaults overestimate small-box flaps — refit per style);
   diecut ₱100; off-cut credit policy.
5. SafeGuard side (unrelated repo): user still to deploy hosting +
   push (commits through 47377d8).

## 8. Session continuity notes

- Device-git workflow: sweep `.git/*.lock` + `objects/*/tmp_obj_*` into
  `_to_delete/locks/` before/after ops (mount can't unlink); commit
  identity `-c user.name='JL' -c user.email='jlee.ffiecgov@gmail.com'`.
- Granted folders this session: `D:\All Apps\GumaPrint` (rw),
  `E:\D2C Newest Jobs` (archive mining; staging can be slow — use
  device_list_dir/device_stage_files, not the mount).
- The GumaPrint repo has NO GitHub remote yet — founder to create one
  when ready (PowerShell, separate lines):
  `git remote add origin <url>` then `git push -u origin main`.
- **PowerShell 5.1 does not support `&&`** — chain with `;` or run
  commands on separate lines. (Bit us on the first `npm install && npm
  run demo`.)
- Excel is NOT needed to read any of the archive: xlsx/ods are parsed
  directly; founder advised to install LibreOffice (free) locally.
