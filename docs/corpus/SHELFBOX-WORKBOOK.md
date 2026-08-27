# "Corrugated Shelf Box.ods" — the master quoting workbook, decoded

Extracted 2026-08-27. This single file is the closest thing D2C had to a
system: **7 sheets, ~500 non-empty rows, dozens of priced jobs.** Raw
cell dump in `corpus_shelfbox_raw.json`. Sheet map:

| Sheet | Contents |
|---|---|
| Cake_Pastry_Boxes | ~118 rows: pastry/cake boxes with sizes (10×10×5, 12×4.5×3, 17×10×2.5, 10×8×2.5, 12×10×2, 12×6×6, 7.9×7.47×2, 11×9×3, 12×12×3.5…), full cost blocks, **quantity-break price curves** (10×10×5: 1k @ ₱55 → 2k @ 45 → 5k @ 30 → 10k @ 28) |
| Perfume_Boxes | Perfume/scrub/serum boxes; running sizes IN THE TITLES (26×34, 31×26…) |
| rejuv_others | Diamond, condom, cookie (36×36!), perfume 15.5×21.5 & 38×22, NWhite, Kagayaku, Choco, **Aegean soap 6.2×6.2×3 (= the Amyzing quote's box)**, Beau Mich |
| small_quantities | Small-run economics: 500 pcs @ ₱55 / 200 pcs @ ₱25 blocks; named repeat sizes ("6.1×4.2×1.3 Skin Habit", "4.4×3.5×2.25 Beaumich"), chipboard, sleeves |
| stickers | Sticker + sleeve costing |
| **Paper_&_Running** | **THE RATE BOOK**: TRIPLEX paper prices — Foldcoate 18 sand ₱20.30, Foldcoate 20 sand ₱23.60, Carrier 18 ₱24.20, Carrier 20 ₱26.00 /large sheet; **small machine: 18×25 max running, 6×9 min(?), 4 colors spot/ESP; 26×28 chipboard 2000/80** |
| Project_Details | The same 14-column job-record header (never filled) |

## New knowledge this unlocks

1. **Material catalog with real prices**: Foldcoate 18/20 "sand", Carrier
   18/20 — matches the quotes' "Foldcoat Caliper 15/18" family. (Golden
   case used ₱18/large — older price or different stock; freshness
   marker applies to all.)
2. **A SECOND PRESS**: "Small machine printing, 18×25 max running" —
   explains the 12×18 running size (Midbox 20-up) and small-quantity
   economics (CTP 250 vs 225/280, 1st-1k 300). The machine is a
   quote-time choice: small machine for small runs.
3. **Running sizes beyond 43×31 quarters** (26×34, 36×36, 38×22, 26×17,
   31×26): either other parent sheets or full-sheet layouts — founder to
   clarify when we encode those jobs.
4. **Quantity-break price curves per product** — the pastry sheet is
   effectively his public price list; PMOS can regenerate it from the
   engine as a sanity check (Phase A material).
5. **Named repeat clients with locked sizes** (Skin Habit, Beaumich) —
   the "closest past project" lookup, formalized.

## Encoding queue (one by one, per founder's directive)

- [ ] Paper_&_Running → rate-book seed data (with stale-since markers)
- [ ] Small-machine rules (max running 18×25, its CTP/run tiers)
- [ ] Pastry-box blocks → corpus replay tests (price curves)
- [ ] Aegean/Amyzing block ↔ cross-check vs the Amyzing quote PDF
- [ ] Perfume/rejuv blocks → corpus replay tests
- [ ] Client folders still unmined: Neil Padilla-Dalya (corpus #1
      completion), Mark Boncodin (clamshell die), Amyzing, NWhite, Klay,
      Diamond Box
