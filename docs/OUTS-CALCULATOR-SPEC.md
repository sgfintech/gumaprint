# Outs Calculator — Specification & Founder Interview Log

**Method:** knowledge-elicitation-driven. The founder (12 years of manual
gang-ups in Adobe Illustrator) is the reference implementation. Every rule
is asked, answered, encoded, and pinned by a test BEFORE the next rule is
added. No assumptions: a rule that was not stated by the founder does not
enter the code. Worked examples from real jobs are the ground truth
(they feed ENGINE-VALIDATION-PLAN Phase B).

**Home:** `packages/outs-calculator/` in this repo — standalone TypeScript
library, zero runtime dependencies, deterministic, works offline. Portable
into PMOS later through a single interface (per GANGUP-TECH-EVAL decision).

**Build order:** fliers/rectangles → stickers/circles → box blanks.
Simplest geometry first so the interview rhythm and test harness are
proven before the hard case.

---

## Interview log

Format: each round = questions asked → founder's answers (verbatim where
possible) → rules extracted → tests pinned. Unanswered questions stay open.

### Round 1 — flow & the rectangular case (ASKED 2026-08-27, awaiting answers)

**Q1. Units & sheet flow.** The supplier's large sheet is 43×31 — inches?
Do you first cut the large sheet into a *running size* for the press, and
then gang pieces on the running size? If so: what press(es) do you run,
and what running sizes do you typically cut 43×31 into (e.g. halves,
quarters)? Or do you gang directly on 43×31?

**Q2. One real flier, end to end, with numbers.** Pick one actual flier
job you remember well and walk it through: finished size (H×L), bleed you
add per piece, gap/cut spacing between pieces, gripper and edge margins on
the running size, the outs you achieved in Illustrator, the running size
used, how many pieces per large sheet that implied, and how many 43×31
sheets you bought for the ordered quantity — including the extra sheets
you allow for setup/makeready and spoilage. This single worked example
becomes test #1.

**Q3. Rotation & grain.** When ganging, are you free to rotate pieces 90°
to fit more, or do paper grain direction / artwork orientation restrict
rotation? Does it differ by product (flier vs box vs sticker)?

**Q4. Cutting method.** For fliers: guillotine straight cuts only (pieces
must line up in rows/columns — every cut goes edge to edge)? Or do you
also do die-cut/plotter layouts that allow staggered or interlocked
placement?

*Answers: (pending)*

### Round 2 — stickers/circles (not yet asked)

### Round 3 — box blanks from H×L×W (not yet asked)

---

## Rules extracted so far

(none — populated only from founder answers)

## Test corpus

(none — first entry will be Round 1 / Q2's worked example)

## Open risks

- Terminology mapping: founder's terms ("outs", "running size") are the
  canonical vocabulary; code identifiers follow HIS words, not textbook
  imposition jargon, so he can audit the logic by reading it.
- The previous agent's attempt failed to actualize this feature. Root
  cause unknown; this process guards against the likely cause (assuming
  instead of asking) by requiring a founder-confirmed worked example
  before any formula is written.
