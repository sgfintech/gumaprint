-- GumaPrint Front Desk on Neon Postgres.
-- Run once:  npm run db:push          (creates rate book AND these)
--
-- Why these tables exist: the Front Desk simulator kept threads in a
-- JavaScript Map. That was fine while the only client was a browser tab
-- on the founder's machine. Two things kill it:
--
--   1. A restart drops every half-finished negotiation.
--   2. A Cloudflare Worker has no memory between requests at all. Two
--      messages from the same person can land on two different machines
--      on two continents. The thread has to live in the database or it
--      does not live anywhere.
--
-- Everything here is keyed by the Messenger PSID (page-scoped user id),
-- which is the only stable identifier Meta gives us for a person.

-- One row per conversation. The slots ARE the intake: product, L/W/H,
-- unit, quantity, material, finishes, artwork. Kept as jsonb so the
-- parser can grow new slots without a migration.
create table if not exists fd_thread (
  psid          text primary key,            -- Meta page-scoped user id
  page_id       text not null,
  client_name   text,
  slots         jsonb not null default '{}'::jsonb,
  asked         jsonb not null default '[]'::jsonb,   -- what we already asked, so we don't repeat
  last_language text check (last_language in ('en','tl')),  -- sticks per THREAD, not per message
  status        text not null default 'open'
                check (status in ('open','quoted','won','lost','dormant')),
  first_seen    timestamptz not null default now(),
  last_message  timestamptz not null default now(),
  -- When the order record lands (PP-003), a job hangs off this column.
  -- Declared now and left null so the lead -> job link needs no migration.
  job_id        bigint
);
create index if not exists fd_thread_status on fd_thread (status, last_message desc);

-- Every message both ways, forever. This is the record PP-003 says the
-- business has never had: what the client actually asked, and what we
-- actually told them, with the tier that decided whether a human saw it.
create table if not exists fd_message (
  id          bigserial primary key,
  psid        text not null references fd_thread (psid) on delete cascade,
  at          timestamptz not null default now(),
  direction   text not null check (direction in ('in','out')),
  text        text not null,
  send_policy text check (send_policy in ('auto','review','hold')),
  mid         text,                          -- Meta's message id, for dedupe
  raw         jsonb                           -- the untouched webhook payload
);
create index if not exists fd_message_psid_at on fd_message (psid, at desc);
-- Meta retries a webhook it thinks failed. Without this, a retry answers
-- the client twice.
create unique index if not exists fd_message_mid on fd_message (mid) where mid is not null;

-- The approval queue. Anything carrying a number waits here for the
-- founder's tap; 'auto' replies never land in this table at all.
--
-- kind = 'send'  a customer text he approves, and the console sends it
-- kind = 'task'  something he must do himself (take over a thread); it has
--                no customer text and approving it is refused.
create table if not exists fd_draft (
  id            bigserial primary key,
  psid          text not null references fd_thread (psid) on delete cascade,
  created_at    timestamptz not null default now(),
  send_policy   text not null check (send_policy in ('review','hold')),
  kind          text not null default 'send' check (kind in ('send','task')),
  customer_text text not null,               -- exactly what would be sent
  reason        text,                        -- why it was held
  brief         jsonb,                       -- cost lines, band, stale rates, warnings
  status        text not null default 'pending'
                check (status in ('pending','approved','sent','edited','discarded','expired')),
  decided_at    timestamptz,
  decided_by    text,
  sent_text     text                          -- what actually went out, if edited
);
create index if not exists fd_draft_pending on fd_draft (status, created_at) where status = 'pending';
-- Added 2026-11-28 for tables created before the column existed.
alter table fd_draft add column if not exists kind text not null default 'send';

-- Shop policy: MOQ, lead time, down payment, hours. One row, id = 1.
-- It lives in the database rather than a file for the same reason the
-- threads do - the Worker cannot read the founder's disk.
create table if not exists shop_policy (
  id         int primary key default 1 check (id = 1),
  policy     jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- What the founder still owes the Front Desk before it can answer those
-- questions itself, and how many live threads are waiting on him.
create or replace view fd_inbox as
select t.psid, t.client_name, t.status, t.last_message,
       (select count(*) from fd_draft d where d.psid = t.psid and d.status = 'pending') as pending_drafts,
       t.slots
from fd_thread t
order by t.last_message desc;
