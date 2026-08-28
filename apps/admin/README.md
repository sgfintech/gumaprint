# GumaPrint Admin

    cd packages\outs-calculator
    npm install
    npm run admin          ->  http://localhost:4311

**Rate Book** — set paper prices per kind & thickness and every process
rate. Weekly (paper) / monthly (processes) review cadence; anything past
its window shows OVERDUE with a one-click "Still the same". Every edit is
audited (who, when, from → to, why). Saves instantly — no file juggling.

**Quote Wizard** — enter the inquiry exactly as it arrives on Messenger
(dimensions, qty, material, finishing) and get: the blank, the running
bed, beds per 43×31 with the cut pattern, sheets to buy, every cost line
with its arithmetic, the price per piece, stale-rate warnings, and the
band of past comparable jobs.

## Storage

- **Default:** `packages/outs-calculator/data/rates.json` (offline, git-ignored).
- **Neon Postgres:** set `DATABASE_URL` (see `.env.example`), then

      npm run db:push      # creates tables + seeds the rate book
      npm run admin        # header will read "neon"

  Schema in `packages/outs-calculator/db/schema.sql` — `rate_book`,
  `rate_audit` (full history), and a `rate_review` view for what's due.
  Uses Neon's HTTP driver, so no TCP 5432 (the thing that blocked FCIC).

## Terminal equivalent

    npm run rates                                   # book + what's due
    npm run rates -- paper "Foldcoate 18 sand" 26.5 by=Sam why="weekly call"
    npm run rates -- set gluingPerPc 0.7 by=Sam
    npm run rates -- due | audit
