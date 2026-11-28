# Box Library

The library is the pricing engine's **memory**: every box we have ever priced, filed by
family → construction style → size → quantity, with the evidence that produced the price.
The engine (`quoteJob`) is the **physics** — sheets, outs, runnings, press cost. The
library is what lets the engine check itself against what the shop actually charged.

Files:

- `box-library.json` — the data (schema version 2). Machine-written; do not hand-edit.
- `INDEX.md` — the human view, regenerated on every write from the JSON.
- `README.md` — this file.

## How an entry is filed

| field | meaning |
|---|---|
| `family` | the shop's own vocabulary: cake box, pastry box, clamshell box, soap box, perfume box … (`classifyFamily`) |
| `style` + `styleConfirmed` | construction (lid-and-base, top-tuck-end-bottom-locked, clamshell, hinged-tray, sleeve, rigid-chipboard, corrugated, flat). `confirmed` means the founder said so; otherwise it is the family default and marked *assumed* |
| `size` / `sizeKey` / `sizeClass` | normalized to inches (`10x10x5in`); class XS <3", S <6", M <10", L <14", XL by longest inner dimension |
| `qty`, `pricePerPc` | the quantity ladder step and its unit price as priced |
| `material`, `finishes`, `window` | FC caliper, lamination/foil/emboss/spot UV, window premium yes/no |
| `evidence` | what the price was built from when known: outs per sheet, cuts per parent, parent size, runnings, waste runnings, per-process rates, total cost, markup × |
| `source` | `workbook` (2022-23 ODS blocks), `quotation` (archived PDF/ODT), `frontdesk` (approved live quote), `manual` (`library:add`) |
| `status` | quoted / won / lost — keep this honest; only won prices are proof the market accepted them |

Dedupe key: `source.kind | source.ref | qty | pricePerPc`, so re-importing is safe.

## How it grows

```
npm run library:import-blocks -- docs/corpus/workbook-blocks-2026-09-25.json   # decoded ODS scenario blocks
npm run library:import-quotes -- docs/library.json                            # archived quotations (v1 corpus)
npm run library:add -- --product "cake box" --size "10x10x5" --qty 1000 --price 55 --material FC20 --client "Name" --source "quote:file.pdf" --kind quotation --style lid-and-base --status quoted --window yes
npm run library:find -- "cake box" 10x10x5 1000     # comparables: exact size → size class → family
npm run library:index                                # regenerate INDEX.md
```

Front Desk hook: `fromFrontDeskApproval(...)` in `src/boxLibrary.ts` turns an approved
quote (engine price vs founder's final price) into an entry, so every live approval
becomes a calibration point. Wire it into the approval queue when that queue exists.

## Reading the numbers

- Prices are **as priced at the time**. Workbook rows are 2022–23 rates; quotations are
  dated. Use them for ratios (markup, waste, outs) more than for absolute pesos.
- Workbook `markup` is total price ÷ total cost. Median across the corpus ≈ ×1.9.
- Perfume/soap workbook rows often carry only the **parent** sheet, not the box size —
  the box size was never written in the sheet. They still file by family and evidence.
- A negative waste figure means the workbook's runnings were below the arithmetic
  minimum (a typo in the sheet); it is kept in the JSON and hidden in the index.

## Graduation rule (proposed)

A family may be quoted **auto** only when the library holds ≥ N won entries in the
same size class and the engine's price lands within ±10% of them. Until then that
family stays on **hold** (founder reviews the addendum). Cake box today: 4 workbook
entries, 0 won, construction builder missing → hold.
