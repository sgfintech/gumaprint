# GumaPrint Print-Knowledge Library v1

**What this is:** 12 years of D2C quoting knowledge, machine-readable.
`library.json` is the data; this file is the human map. Built 2026-08-27
from the E:\D2C Newest Jobs archive + founder interviews. This is what
the AI Front Desk will answer from when a Messenger client asks "magkano?"

## Contents at a glance

- **121 priced jobs** — 17 from quotation PDFs (client, size, material,
  finish, qty, price, total) + 104 from the master workbook's scenario
  blocks (qty, price/pc, paper price, net profit per block).
- **Quantity-break price curves** per product, e.g. PASTRY BOX 10×10×5:
  1k @ ₱55 → 2k @ ₱45 → 5k @ ₱30 → 10k @ ₱28. These curves ARE the
  answer to "how much for N pcs?"
- **9 known beds** (founder's word for running size): 15.5×21.5,
  15.5×24, 15.5×25, 15.5×20, 15.5×10.5, 13×24.5, 12×18, 19.5×14.5,
  plus small-machine max 18×25.
- **11 measured layouts** with ups + nesting pattern (2-up opposed,
  3-up translation, 2-up offset, 2×2 grid, 20-up small-machine grid,
  28-out label run).
- **Materials with prices** (stale-marked ~2023): Foldcoate 18/20 sand
  ₱20.30/23.60, Carrier 18/20 ₱24.20/26.00 per large; golden-case paper
  ₱18 (2026); chipboard 26×28.
- **Process rate card** (operator network rates): CTP 225–280 big /
  250 small machine; offset 400+200 per color per 1k runnings; diecut
  500+200 (+₱100 unexplained in founder's tally); plastic lamination
  ₱0.007/sq in of bed; gluing ₱0.75–1.00/pc; LALAMOVE ₱1,000; waste
  100–200 runnings flat; ~5% damage to finish count; margin = cost ×
  1.5 rounded up to ₱0.05.
- **Client roster** extracted from quotes (Amy Paule, Manny Santos,
  Mark Boncodin, Shiel Ganzagan, Nien Mendoza, Brent Bartolome, John
  Jay, Kat Hernandez, Alyssa Tejada, Lynne Abas …) — repeat-order
  lookups start here.

## How the Front Desk uses it (target behavior)

1. Client asks about a product type → nearest jobs by size/style give
   an instant indicative range with quantity breaks.
2. Client gives exact L×W×H + qty → engine path (styleABlank →
   bestStripPlan → planSheets → cost model → ×1.5) computes the real
   quote; library provides the closest historical comparables as a
   sanity band (anomaly guard).
3. Every new quote APPENDS to this library — it grows with GumaPrint.

## Known gaps / stale flags

- All 2022–2023 rates carry stale markers; first live jobs replace them.
- 4 image-scan quote PDFs still need OCR (incl. the ₱184k Michael
  Benito job).
- Workbook parser is v1: a few blocks with odd shapes (merged labels,
  the corrugated sticker project) parsed partially — raw JSON retains
  everything for re-parsing.
- Clamshell style not yet geometrically encoded (quotes exist; die
  still to be found in NWhite/Boncodin subfolders).
