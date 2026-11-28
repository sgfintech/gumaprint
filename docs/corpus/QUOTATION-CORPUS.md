# Quotation Corpus — 12 years of manual quoting, structured

Extracted 2026-08-27 from `E:\D2C Newest Jobs` quotation PDFs (his own
documents; his own field labels). Raw extraction in `quotations-raw.json`.
Parsed: 17 quotes · Unparsed (image-scan PDFs, need OCR later):
`Trisia Palisoc Box 1/2.pdf`, `D2C Sales Invoice_ChocoBox.pdf`,
`D2C-PRINT PRICE QUOTATION_PDQ_Michael Benito.pdf` (layout garbled; total ₱184,000 visible).

| Client | Product/file | Size (as written) | Material | Finish | Qty | Price | Total |
|---|---|---|---|---|---|---|---|
| Amy Paule | Amy_Paule_Soap Box | 8.5 x 5.5 x 3 cm | Foldcoat Caliper 15 | Glossy Lamination With Gold Stamping; Emboss | 10,000 pcs | 8.00 per pc | 80,000.00 pesos |
| Brent C. Bartolome | Clamshell Box_BrentBartolome | L: 5” H: .75” W: 3” | Foldcoat Caliper 18 | Matte finish With Gold Stamping & Emboss | 1,000 pcs | 15.00 per pc (+ 1" sticker seal 2,000 × 1.00) | 15,000.00 (+2,000) |
| Mark Boncodin | Clamshell Box_Mac_Boncodin | L: 6.3” H: 6.2” W: 2.25” | Foldcoat Caliper 18 | Glossy | 2,000 pcs | — | 40,000.00 |
| Mark Boncodin | Clamshell Box_Mac_Boncodin1 | L: 6.3” H: 6.2” W: 2.25” | Foldcoat Caliper 18 | Glossy | 2,000 pcs | — | 40,000.00 |
| Mark Boncodin | Clamshell Box_Mac_Boncodin2 | L: 6.3” H: 6.2” W: 2.25” | Foldcoat Caliper 18 | Glossy | 1,000 pcs | — | 35,000.00 |
| — | D2C-PRINT PRICE QUOTATION_PDQ_Michael Benito | — | COLORS:  QUANTITY:    OTHER SPECS: | H: 7.125" L: 8.25                      With Outside | OTHER SPECS: | — | P 184,000 |
| Manny Santos | Defense Box_Manny_Santos | H: 2.5 L: 2.5 W: 0.6 | Foldcoat Caliper 12 | Matte finish With Spot UV | 20,000 pcs | 4.00 per pc | 80,000.00 |
| Alyssa Maristz Tejada | Deo Packaing | 1.96” x 12.63” | Foldcote Caliper 18 | Matte finish With Spot UV | 10,000 pcs | 4.50 per pc | 45,000.00 pesos |
| Manny Santos | Massager Box_Manny_Santos | H: 23.5 L: 6.8 W: 4.3 cm | Foldcoat Caliper 18 | Matte finish With Spot UV | 2,000 | 18.00 per pc | 36,000.00 |
| John Jay | Match Box - John Jay | — | FC18 (Sleeve and drawer) | UV Lamination (Glossy) | 1,000 pcs | — | 28,000.00 |
| Shiel Ganzagan | Clamshell Box with Sticker Set_price quotation | L: 1.29” H: 4.61” W: 5.15” | Foldcoat Caliper 18 | Glossy | 2,000 pcs | — | 28,000 |
| Shiel Ganzagan | NWhite Set box with Lotion Sticker Quotation Price | L: 1.29” H: 4.61” W: 5.15” | Foldcoat Caliper 18 | Glossy | 2,000 pcs | — | 28,000.00 |
| Shiel Ganzagan | Rejuv Set_NWhite | L: 1.29” H: 4.61” W: 5.15” | Foldcoat Caliper 18 | Glossy | 3,100 pcs | — | 43,400.00 |
| Nien Mendoza | Nien Mendoza Eye Lash Box | 14 cm x 7 cm x 2 cm | Foldcote Caliper 15 | Glossy Finish | 2,000 pcs | 25.00 per pc | 50,000.00 pesos |
| Kat Hernandez | Scrapbook - Kat Hernandez | A4 size (11” x 8.5”) | Cardboard (400 grams) with cover | With Logo Stickers | 500 | 350.00 per set | — |
| Ms Lynne Abas | Soap Box Hubavenue | H: 5.9 cm L: 9.6 cm W: 2.091 cm | Foldcoat Caliper 15 | Matte finish/Plastic/UV None | 5,000 pcs | 6.00 per pc | — |
| Amy Paule | Soap Box_new | 6.2 x 6.2 x 3 cm | Foldcoat Caliper 15 | Glossy Lamination With Gold Stamping; Emboss | 10,000 pcs | 8.00 per pc | 80,000.00 pesos |

## Patterns extracted (feed the intake + rate book)

- **Materials vocabulary:** Foldcoat/Foldcote Caliper **12 / 15 / 18**
  (also written FC18); Cardboard 400 grams. → the material catalog's
  first entries, in his spelling.
- **Finish vocabulary:** Glossy / Matte lamination, Spot UV, UV
  Lamination, Gold Stamping, Emboss, window/sticker add-ons.
- **Size formats are wild** — `8.5 x 5.5 x 3 cm`, `L: 5" H: .75" W: 3"`,
  `H: 2.5 L: 2.5 W: 0.6`, `1.96" x 12.63"` (2D sleeve), `A4 size` —
  mixed units, mixed label orders, sometimes unitless. The intake parser
  must handle ALL of these; a rigid form would have lost half these jobs.
- **Requote iterations are real:** Mac Boncodin clamshell exists in 3
  versions (2,000 pcs/₱40,000 → 1,000 pcs/₱35,000) — each a manual
  Illustrator+Excel loop (PP-002). PMOS requote = seconds.
- **Price spread:** ₱1–25/pc, ₱350/set; totals ₱15,000–184,000. Sweet
  spot: cosmetics folding cartons, 1,000–20,000 pcs.
- **Multi-item quotes exist** (box + sticker set on one document) — the
  quote model needs line items, not a single product per quote.
