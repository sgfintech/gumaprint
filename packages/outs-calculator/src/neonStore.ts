// Neon Postgres storage for the rate book.
//
// Same shape as the JSON store, so the server and quote engine do not
// care which is in use:  DATABASE_URL set -> Neon;  unset -> data/rates.json.
// Uses the @neondatabase/serverless HTTP driver (no TCP 5432, which is
// what blocked the FCIC connection from this machine).

import { neon } from '@neondatabase/serverless';
import type { RateStoreFile, StoredRate, Cadence, AuditEntry, DueItem } from './rateStore.js';
import { seedStore } from './rateStore.js';

export const hasNeon = (): boolean => !!process.env.DATABASE_URL;
const sql = () => neon(process.env.DATABASE_URL as string);

/** Create the tables (idempotent) - same DDL as db/schema.sql. */
export async function ensureSchema(): Promise<void> {
  const q = sql();
  await q`create table if not exists rate_book (
    key text primary key, value numeric(14,4) not null, unit text,
    cadence text not null default 'monthly' check (cadence in ('weekly','monthly','on-change')),
    confirmed_at date not null default current_date, source text, note text,
    updated_at timestamptz not null default now())`;
  await q`create table if not exists rate_audit (
    id bigserial primary key, at timestamptz not null default now(), by_who text not null,
    key text not null, from_value numeric(14,4), to_value numeric(14,4), reason text)`;
  await q`create index if not exists rate_audit_key_at on rate_audit (key, at desc)`;
}

export async function loadStoreDb(): Promise<RateStoreFile> {
  const q = sql();
  const rows = await q`select key, value, unit, cadence, confirmed_at, source, note from rate_book order by key`;
  const audit = await q`select at, by_who, key, from_value, to_value, reason from rate_audit order by at desc limit 200`;
  const rates: Record<string, StoredRate> = {};
  for (const r of rows as Record<string, unknown>[]) {
    const confirmedAt = String(r.confirmed_at).slice(0, 10);
    rates[String(r.key)] = {
      value: Number(r.value), asOf: confirmedAt, stale: false,
      source: String(r.source ?? 'neon'), cadence: String(r.cadence) as Cadence,
      confirmedAt, unit: (r.unit as string) ?? undefined, note: (r.note as string) ?? undefined,
    };
  }
  return {
    version: 1, updatedAt: new Date().toISOString(), rates,
    audit: (audit as Record<string, unknown>[]).reverse().map((a): AuditEntry => ({
      at: new Date(String(a.at)).toISOString(), by: String(a.by_who), key: String(a.key),
      from: a.from_value === null ? null : Number(a.from_value),
      to: Number(a.to_value), reason: (a.reason as string) ?? undefined,
    })),
  };
}

export async function setRateDb(
  key: string, value: number, by: string, reason?: string, cadence?: Cadence, unit?: string,
): Promise<void> {
  const q = sql();
  const prev = await q`select value from rate_book where key = ${key}`;
  const from = (prev as { value: string }[])[0]?.value ?? null;
  await q`insert into rate_audit (by_who, key, from_value, to_value, reason)
          values (${by}, ${key}, ${from}, ${value}, ${reason ?? null})`;
  const cad = cadence ?? (key.startsWith('paper:') ? 'weekly' : 'monthly');
  await q`insert into rate_book (key, value, unit, cadence, confirmed_at, source, updated_at)
          values (${key}, ${value}, ${unit ?? null}, ${cad}, current_date, ${'admin:' + by}, now())
          on conflict (key) do update set
            value = excluded.value, confirmed_at = current_date,
            source = excluded.source, updated_at = now(),
            unit = coalesce(excluded.unit, rate_book.unit),
            cadence = coalesce(${cadence ?? null}, rate_book.cadence)`;
}

export async function removeRateDb(key: string, by: string): Promise<void> {
  const q = sql();
  const prev = await q`select value from rate_book where key = ${key}`;
  const from = (prev as { value: string }[])[0]?.value ?? null;
  await q`insert into rate_audit (by_who, key, from_value, to_value, reason)
          values (${by}, ${key}, ${from}, null, 'removed')`;
  await q`delete from rate_book where key = ${key}`;
}

export async function reviewDueDb(): Promise<DueItem[]> {
  const q = sql();
  const rows = await q`select key, value, cadence, (current_date - confirmed_at) as age_days,
      (case cadence when 'weekly' then 7 when 'monthly' then 30 else 3650 end - (current_date - confirmed_at)) as due_in_days
    from rate_book where cadence <> 'on-change' order by due_in_days`;
  return (rows as Record<string, unknown>[]).map((r) => ({
    key: String(r.key), cadence: String(r.cadence) as Cadence,
    ageDays: Number(r.age_days), dueInDays: Number(r.due_in_days), value: Number(r.value),
  }));
}

/** One-time migration: push the local JSON store (or the seeded defaults)
 *  into Neon. Existing keys are left alone unless force is set. */
export async function pushToNeon(store: RateStoreFile = seedStore(), by = 'migration', force = false): Promise<number> {
  await ensureSchema();
  const q = sql();
  let n = 0;
  for (const [key, r] of Object.entries(store.rates)) {
    if (!force) {
      const exists = await q`select 1 from rate_book where key = ${key}`;
      if ((exists as unknown[]).length) continue;
    }
    await q`insert into rate_book (key, value, unit, cadence, confirmed_at, source)
            values (${key}, ${r.value}, ${r.unit ?? null}, ${r.cadence}, ${r.confirmedAt}, ${r.source})
            on conflict (key) do update set value = excluded.value, unit = excluded.unit,
              cadence = excluded.cadence, confirmed_at = excluded.confirmed_at, source = excluded.source`;
    await q`insert into rate_audit (by_who, key, from_value, to_value, reason)
            values (${by}, ${key}, null, ${r.value}, 'seeded from local rate book')`;
    n++;
  }
  return n;
}
