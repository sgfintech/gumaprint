# Dieline reader — getting the lost layouts back

_Added 2026-08-28, after the founder asked whether a paid diecuttemplates.com
tier is worth 2–3 months to rebuild the library._

```
cd packages\outs-calculator
npm run die -- ..\..\docs\corpus\pakul-diecut-final.pdf
npm run die -- ..\..\some-template.dxf --qty 5000
```

Drop any dieline on it — a template download, a blade maker's proof, a PDF
sitting in a client folder — and it returns the measured blank, the panel
structure, how it gangs on 43×31, and (with `--qty`) a full quote off the
**measured** die instead of a predicted blank.

## The short answer on diecuttemplates.com

**Don't buy a tier to build the library. Do consider one month as a test
bench, and only if we want it.**

Three reasons, in order of weight.

**1. A subscription does not return your files.** The problem is not that
standard carton geometry is unavailable — it is that *your* dies, *your*
gang-ups and *your* layouts went missing. No template site holds those. A
reader does: every die of yours that survives anywhere, as a DXF or a
vector PDF, decodes back into a blank the engine can lay out. That reader
now exists and it works on your archive — `pakul-diecut-final.pdf` reads
as a 378 × 541 mm sheet, 4 up on 43×31, in about a second.

**2. The format is not a moat.** The file you sent is DXF `AC1006`
(AutoCAD R10) — LINE, ARC and TEXT on layers named `cut` / `crease`, in
the universal die colours, red 1 and green 3. That is the simplest CAD
dialect that exists. The PDF is a flat content stream: `SCN` sets the
colour, `m/l/c/h` build the path, `S` strokes it. Both readers together
are about 400 lines and no dependencies. What a subscription sells is
*generated geometry*, and generated geometry is arithmetic on a, b, c —
which is what the engine already does.

**3. Their geometry is theirs.** Same line we drew with Pacdora: the
carton styles are public trade knowledge (tuck top, auto/crash bottom,
FEFCO/ECMA), and implementing a style from the standard is fine.
Downloading their output and shipping it inside PMOS is not. Building our
library *out of* their files would put someone else's asset at the centre
of the thing we intend to license.

**Where a short subscription genuinely pays:** as **ground truth**. One
month, pull one file per carton style we intend to support, and use them
the way `becf1110d.dxf` is used now — as a fixture our own generator must
match. That buys correctness, not capability, and it is a one-off cost
with a defined end. See `test/fixtures/NOTICE.md` for how those files are
allowed to be used.

## What the file proved

Your BECF-11104 download (tuck top auto bottom, 100 × 50 × 150 mm,
SBS C1S 300gsm) decoded exactly:

```
blank    312.5 x 256 mm   (12.3031" x 10.0787")
panels   100 | 50 | 100 mm across a 150 mm body
flaps    top 70   bottom 36   glue 13   end 49.5 mm
callouts 100.00mm, 50.00mm, 150.00mm      <- read back out of the file
gang-up  9 up on a 43x31 sheet (3x3 rotated)
```

Panels `100 | 50 | 100`, body `150` — a, b, c recovered from geometry with
no filename to read. The PDF of the same family decodes to the same panel
structure independently, 6 mm shorter on top because that variant has no
hang slot.

## Why measured beats predicted — the number that matters

Our Style A generator, asked for the same 100 × 50 × 150 mm box:

| | width | height |
|---|---|---|
| real die | 12.3031" | 10.0787" |
| our generator | 12.587" | 10.664" |
| error | +2.3% | **+5.8%** |

The flap defaults were measured off your small Rejuv perfume die, so they
do not scale to a 150 mm-tall carton. That 5.8% is not cosmetic:

**the real die gangs 9 up on 43×31; our predicted blank gangs 8.**

One lost out in nine is **12.5% more paper on every job of that shape** —
larger than the whole margin cushion. This is pinned in
`test/dieline.test.ts` so it cannot quietly regress, and it is the
strongest argument yet for the rule that already governs the bed: when a
real die exists, measure it. Generate only when there is no die yet.

## How it reads intent

Dies mark cut vs crease one of three ways, and the reader decides per file
after a full pass:

1. **colour** — red cuts, green creases. Trusted absolutely: in a file
   that colours its lines, anything uncoloured is furniture (header
   tables, dimension arrows) and is excluded from the blank.
2. **dashes** — solid cuts, dashed creases. The older drafting
   convention, and what most Illustrator dies use.
3. **neither** — everything stroked is treated as cut. The outline is
   still exact, so the gang-up is still right; only the fold structure is
   unknown, and the analysis says so rather than guessing.

## Honest limits

- On your own archive files the **outline** is trustworthy — that is what
  the gang-up needs. The **panel breakdown** on those files has not been
  checked against your memory of the job, and one of them reads panels
  that do not match the golden-case box, so treat the panel numbers on
  legacy files as a first pass until you eyeball them.
- `reina-rejuv-diecut.pdf` shows a **repeat at 165 mm pitch, three times**
  — consistent with a 3-up gang-up, which is what the golden case used.
  Reading the repeat properly (outs, pitch, orientation, and whether
  blanks are opposed) is the next feature, and it is the one that turns
  the archive back into your lost gang-ups rather than just blanks.
- Rotated or nested gangs are not detected yet. Nor are multi-page PDFs
  beyond page one's content stream.

## Next

1. Repeat detection → recover the actual gang-up (outs + pitch +
   orientation) from every archived die.
2. Per-style flap tables so the generator stops overstating tall cartons.
3. Sweep the whole archive with `npm run die` and file every result into
   `library.json`, so a future inquiry matching an old die reuses the real
   layout and skips the blade charge.
