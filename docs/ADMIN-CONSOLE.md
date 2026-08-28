# GumaPrint Admin Console — run book

_Added 2026-08-28. The loop is now closed: what you set in the rate book
is what the quote wizard prices with._

## Start it

PowerShell (one command per line — PS 5.1 has no `&&`):

```
cd "D:\All Apps\GumaPrint\packages\outs-calculator"
npm install
npm run admin
```

Then open **http://localhost:4311**

- **Rate Book** — every fixed cost, with a freshness pill (weekly for
  paper, monthly for processes, "policy" for margin/rounding). Type a new
  value and it saves instantly, audited, with your name and reason.
  "Still the same" re-stamps today's date without changing the number.
- **Quote Wizard** — L/W/H + qty + material + finishing → blank, bed,
  beds per 43×31 with the cut pattern, sheets to buy, yield, finish
  count, every cost line with its basis, stale-rate warnings, and the
  price band from the 121 historical jobs.

Terminal equivalents (same store, no browser):

```
npm run rates            # list
npm run rates due        # what needs reconfirming
npm run rates set gluingPerPc 0.7 by=Sam why="Aug supplier call"
npm run rates paper "Foldcoate 18 sand" 26.5 by=Sam
npm run demo             # the golden-case quote
```

## Where the rates live

Two backends, same behaviour. The server picks automatically:

| DATABASE_URL | backend | file |
|---|---|---|
| not set | local JSON | `packages/outs-calculator/data/rates.json` |
| set + reachable | **Neon postgres** | tables `rate_book`, `rate_audit` |
| set + unreachable | local JSON, with a loud warning | as above |

The console never dies on a network problem — it falls back to the file
and the badge turns red so you know the difference.

`data/rates.json` is **gitignored**. Your cost book is private data and
stays on your machine / in your Neon project; it is never committed.

## Turning Neon on

`neon init` already wrote `DATABASE_URL` into `D:\All Apps\GumaPrint\.env.local`
(gitignored). The engine runs two folders deeper, so `src/env.ts` walks
`.` → `..` → `..\..` looking for `.env` / `.env.local`, nearest first,
and never overrides a variable already set in your shell. Nothing to
copy or symlink.

One-time, from `packages\outs-calculator`:

```
npm run db:push
```

That creates `rate_book` + `rate_audit` and seeds them from your current
local rate book (existing keys are skipped; add `force` to overwrite).
Then `npm run admin` — the header should read
`rate book store -> NEON postgres (DATABASE_URL)` and the badge in the
browser should read **live · Neon postgres**.

> `db:push` must be run from **your** PowerShell. The cloud sandbox and
> the mounted-folder shell both sit behind an egress allowlist that does
> not include `*.neon.tech`, so from there it fails with `EAI_AGAIN` /
> `fetch failed`. That is a network boundary, not a code problem — the
> same command on your machine reaches Neon fine.

The connection uses the `@neondatabase/serverless` **HTTP** driver, not
TCP 5432. That is deliberate: 5432 is what blocked the FCIC database from
this machine.

## Why an audit table

PP-003 — no system of record. `rate_audit` keeps every change forever:
who, when, from, to, and why. A quote can always be re-explained months
later against the rates that were live when it was given. Nothing is
silently overwritten.

## Rate keys

`paper:<material name>` for stock; everything else is a flat key —
`ctpPerPlate`, `offsetFirstPer1kPerColor`, `offsetSucceedingPer1kPerColor`,
`diecutFirstPer1k`, `diecutSucceedingPer1k`, `diecutMinimum`,
`lamPlasticPerSqIn`, `gluingPerPc`, `bladeNewDie`, `stampingPerPc`,
`stampingCliche`, `embossPerPc`, `embossDie`, `deliveryLalamove`,
`damageRate`, `finishRoundTo`, `marginPct`, `quoteRoundStep`.

## Known state, 2026-08-28

Verified on your machine: `tsc` clean, **52/52 tests**, server boots,
API answers. The golden-case spec quotes **₱6.95/pc** through the console
— exactly ₱0.05 under the ₱7.05 golden case, because 5,100 finish × the
**₱0.70** gluing you set today versus the ₱0.75 your notepad tally used.
That gap is the console proving it drives the engine, not a regression.
The `golden-rejuv` / `quote` regression tests pin ₱0.75 explicitly so
history stays reproducible while the live book moves.
