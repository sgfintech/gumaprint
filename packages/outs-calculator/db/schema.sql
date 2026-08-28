-- GumaPrint rate book on Neon Postgres.
-- Run once in the Neon SQL Editor (or: npm run db:push).

create table if not exists rate_book (
  key           text primary key,          -- 'paper:Foldcoate 18 sand' | 'gluingPerPc'
  value         numeric(14,4) not null,
  unit          text,
  cadence       text not null default 'monthly'
                check (cadence in ('weekly','monthly','on-change')),
  confirmed_at  date not null default current_date,
  source        text,
  note          text,
  updated_at    timestamptz not null default now()
);

-- Every change, forever. Nothing is silently overwritten (PP-003).
create table if not exists rate_audit (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  by_who     text not null,
  key        text not null,
  from_value numeric(14,4),
  to_value   numeric(14,4),
  reason     text
);
create index if not exists rate_audit_key_at on rate_audit (key, at desc);

-- What the admin must reconfirm today.
create or replace view rate_review as
select key, value, cadence, confirmed_at,
       (current_date - confirmed_at) as age_days,
       case cadence when 'weekly' then 7 when 'monthly' then 30 else 3650 end
         - (current_date - confirmed_at) as due_in_days
from rate_book
where cadence <> 'on-change'
order by due_in_days;
