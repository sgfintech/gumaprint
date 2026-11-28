// Front Desk state in Neon - threads, messages, the approval queue and
// shop policy.
//
// Two reasons this exists rather than the in-memory Map the simulator
// used. A restart used to drop every half-finished negotiation. And a
// Cloudflare Worker keeps nothing between requests at all: two messages
// from the same person can land on two different machines, so the thread
// has to live in the database or it does not live anywhere.
//
// No filesystem and no `process` here - this module is bundled into the
// Worker. The connection string is passed IN, because a Worker gets it
// from its env binding, not from an environment variable.
//
// DDL mirrors db/frontdesk.sql.

import { neon } from '@neondatabase/serverless';
import type { FrontDeskSession, Slots } from './frontDesk/session.js';
import type { ShopPolicy, SendPolicy } from './frontDesk/policy.js';
import { ratesToBook, type StoredRate } from './rateShape.js';

type Sql = ReturnType<typeof neon>;

export interface DraftRow {
  id: number;
  psid: string;
  createdAt: string;
  sendPolicy: 'review' | 'hold';
  /** 'send' - customer text waiting for the founder's approval.
   *  'task' - something he must DO (take over a thread), with no text to
   *  send. Approving a task would send his internal note to the client, so
   *  the approval path refuses it; he marks it done instead. */
  kind: 'send' | 'task';
  customerText: string;
  reason: string | null;
  brief: unknown;
  status: string;
}

export interface MessageRow {
  id: number;
  at: string;
  direction: 'in' | 'out';
  text: string;
  sendPolicy: SendPolicy | null;
  ownerNote: string | null;
}

export interface InboxRow {
  psid: string;
  clientName: string | null;
  status: string;
  lastMessage: string;
  pendingDrafts: number;
  slots: Slots;
}

const rowDraft = (r: Record<string, unknown>): DraftRow => ({
  id: Number(r.id), psid: String(r.psid),
  createdAt: new Date(r.created_at as string).toISOString(),
  sendPolicy: r.send_policy as 'review' | 'hold',
  kind: (r.kind as DraftRow['kind']) ?? 'send',
  customerText: String(r.customer_text),
  reason: (r.reason as string) ?? null,
  brief: r.brief, status: String(r.status),
});

// Every query below spells its column list out literally: neon()'s tagged
// template turns an interpolation into a bind parameter, and a column list
// has to be SQL text.

export function frontDeskStore(databaseUrl: string) {
  const q: Sql = neon(databaseUrl);

  return {
    /** Idempotent. Safe on every cold start; Neon parses it in one round trip. */
    async ensureSchema(): Promise<void> {
      await q`create table if not exists fd_thread (
        psid text primary key, page_id text not null, client_name text,
        slots jsonb not null default '{}'::jsonb,
        asked jsonb not null default '[]'::jsonb,
        last_language text check (last_language in ('en','tl')),
        status text not null default 'open'
          check (status in ('open','quoted','won','lost','dormant')),
        first_seen timestamptz not null default now(),
        last_message timestamptz not null default now(),
        job_id bigint)`;
      await q`create index if not exists fd_thread_status on fd_thread (status, last_message desc)`;
      // Added 2026-09-25: the client asked for a person; bot stays quiet 24h.
      await q`alter table fd_thread add column if not exists handoff_at timestamptz`;
      await q`create table if not exists fd_message (
        id bigserial primary key,
        psid text not null references fd_thread (psid) on delete cascade,
        at timestamptz not null default now(),
        direction text not null check (direction in ('in','out')),
        text text not null,
        send_policy text check (send_policy in ('auto','review','hold')),
        mid text, raw jsonb)`;
      await q`create index if not exists fd_message_psid_at on fd_message (psid, at desc)`;
      await q`create unique index if not exists fd_message_mid on fd_message (mid) where mid is not null`;
      await q`create table if not exists fd_draft (
        id bigserial primary key,
        psid text not null references fd_thread (psid) on delete cascade,
        created_at timestamptz not null default now(),
        send_policy text not null check (send_policy in ('review','hold')),
        customer_text text not null, reason text, brief jsonb,
        status text not null default 'pending'
          check (status in ('pending','approved','sent','edited','discarded','expired')),
        decided_at timestamptz, decided_by text, sent_text text)`;
      // Added 2026-11-28: the queue holds two different things now. A 'send'
      // draft is customer text the founder approves; a 'task' draft is a
      // handover he performs himself. Existing rows are sendable messages.
      await q`alter table fd_draft add column if not exists kind text not null default 'send'`;
      await q`create index if not exists fd_draft_pending on fd_draft (status, created_at) where status = 'pending'`;
      await q`create table if not exists shop_policy (
        id int primary key default 1 check (id = 1),
        policy jsonb not null,
        updated_at timestamptz not null default now(),
        updated_by text)`;
    },

    async loadThread(psid: string): Promise<{ session: FrontDeskSession; language: 'en' | 'tl' | null } | null> {
      const rows = (await q`select psid, client_name, slots, asked, last_language, first_seen, status, handoff_at
                            from fd_thread where psid = ${psid}`) as Record<string, unknown>[];
      if (!rows.length) return null;
      const r = rows[0];
      return {
        session: {
          threadId: String(r.psid),
          clientName: (r.client_name as string) ?? undefined,
          slots: r.slots as Slots,
          asked: (r.asked as string[]) ?? [],
          turns: [],                       // turns live in fd_message, not in memory
          openedAt: new Date(r.first_seen as string).toISOString(),
          quoted: r.status === 'quoted',
          handoffAt: r.handoff_at ? new Date(r.handoff_at as string).toISOString() : undefined,
        },
        language: (r.last_language as 'en' | 'tl' | null) ?? null,
      };
    },

    async saveThread(
      pageId: string,
      s: FrontDeskSession,
      language?: 'en' | 'tl',
    ): Promise<void> {
      const status = s.quoted ? 'quoted' : 'open';
      await q`insert into fd_thread (psid, page_id, client_name, slots, asked, last_language, status, handoff_at, last_message)
              values (${s.threadId}, ${pageId}, ${s.clientName ?? null},
                      ${JSON.stringify(s.slots)}::jsonb, ${JSON.stringify(s.asked)}::jsonb,
                      ${language ?? null}, ${status}, ${s.handoffAt ?? null}, now())
              on conflict (psid) do update set
                client_name  = coalesce(excluded.client_name, fd_thread.client_name),
                slots        = excluded.slots,
                asked        = excluded.asked,
                handoff_at   = excluded.handoff_at,
                -- open <-> quoted follows the brain; won/lost/dormant are the
                -- founder's to set and a webhook must never undo them.
                status       = case when fd_thread.status in ('won','lost','dormant')
                                    then fd_thread.status else excluded.status end,
                -- The brain owns the stickiness rule (tl never flips back
                -- to en); the store just keeps whatever it last decided.
                last_language = coalesce(excluded.last_language, fd_thread.last_language),
                last_message = now()`;
    },

    async recordMessage(
      psid: string,
      direction: 'in' | 'out',
      text: string,
      opts: { sendPolicy?: SendPolicy; mid?: string; raw?: unknown } = {},
    ): Promise<boolean> {
      // The dedupe index is PARTIAL (where mid is not null), and Postgres only
      // matches a partial index when the conflict target repeats its predicate.
      // Without it: "no unique or exclusion constraint matching the ON CONFLICT
      // specification" on every real message (found on the first live one, 2026-09-25).
      //
      // Returns TRUE when the row was written. A false return means this mid
      // was already recorded - the caller must not process it again. Doing the
      // check as the insert itself (instead of a SELECT before it) is what
      // makes two concurrent deliveries of one message safe: the unique index
      // picks a single winner.
      const rows = (await q`insert into fd_message (psid, direction, text, send_policy, mid, raw)
              values (${psid}, ${direction}, ${text}, ${opts.sendPolicy ?? null},
                      ${opts.mid ?? null}, ${opts.raw ? JSON.stringify(opts.raw) : null}::jsonb)
              on conflict (mid) where mid is not null do nothing
              returning id`) as Record<string, unknown>[];
      return rows.length > 0;
    },

    async queueDraft(
      psid: string,
      sendPolicy: 'review' | 'hold',
      customerText: string,
      reason?: string,
      brief?: unknown,
      kind: 'send' | 'task' = 'send',
    ): Promise<number> {
      const rows = (await q`insert into fd_draft (psid, send_policy, customer_text, reason, brief, kind)
                            values (${psid}, ${sendPolicy}, ${customerText}, ${reason ?? null},
                                    ${brief ? JSON.stringify(brief) : null}::jsonb, ${kind})
                            returning id`) as Record<string, unknown>[];
      return Number(rows[0].id);
    },

    /** A revised spec makes every older pending reply wrong. Expire them so
     *  the founder's queue only ever offers the current price - approving a
     *  superseded quote would send a number that no longer applies. */
    async expirePendingDrafts(psid: string): Promise<number> {
      const rows = (await q`update fd_draft set status = 'expired', decided_at = now(), decided_by = 'superseded'
                            where psid = ${psid} and status = 'pending'
                            returning id`) as Record<string, unknown>[];
      return rows.length;
    },

    async pendingDrafts(limit = 50): Promise<DraftRow[]> {
      const rows = (await q`select id, psid, created_at, send_policy, kind, customer_text, reason, brief, status
                            from fd_draft where status = 'pending'
                            order by created_at asc limit ${limit}`) as Record<string, unknown>[];
      return rows.map(rowDraft);
    },

    /** Take a pending draft for sending. The status check is in the UPDATE
     *  itself, so two taps (or a double-click) cannot both win and send the
     *  same text twice. Returns null when someone already decided it. */
    async claimDraft(id: number, by: string, text?: string | null): Promise<DraftRow | null> {
      const rows = (await q`update fd_draft
                            set status = 'approved', decided_at = now(), decided_by = ${by},
                                customer_text = coalesce(${text?.trim() || null}, customer_text)
                            where id = ${id} and status = 'pending'
                            returning id, psid, created_at, send_policy, kind, customer_text, reason, brief, status`) as Record<string, unknown>[];
      return rows[0] ? rowDraft(rows[0]) : null;
    },

    async markDraftSent(id: number): Promise<void> {
      await q`update fd_draft set status = 'sent', sent_text = customer_text,
                     decided_at = coalesce(decided_at, now())
              where id = ${id}`;
    },

    /** The send failed. Put it back at the head of the queue, keeping the
     *  original reason and appending why it could not go out. */
    async releaseDraft(id: number, why: string): Promise<void> {
      await q`update fd_draft set status = 'pending', decided_at = null, decided_by = null,
                     reason = case when reason is null or reason = '' then ${why}
                                   else reason || E'\\n' || ${why} end
              where id = ${id} and status = 'approved'`;
    },

    /** Save the founder's edit and keep the draft pending, so a saved edit
     *  is still one tap away from being sent. */
    async editDraft(id: number, text: string): Promise<DraftRow | null> {
      const rows = (await q`update fd_draft set customer_text = ${text}
                            where id = ${id} and status = 'pending'
                            returning id, psid, created_at, send_policy, kind, customer_text, reason, brief, status`) as Record<string, unknown>[];
      return rows[0] ? rowDraft(rows[0]) : null;
    },

    async decideDraft(
      id: number,
      status: 'discarded',
      by: string,
    ): Promise<void> {
      // Only a pending draft can be discarded: a stale tab must not undo a
      // reply that has already gone out.
      await q`update fd_draft set status = ${status}, decided_at = now(), decided_by = ${by}
              where id = ${id} and status = 'pending'`;
    },

    /** One thread's conversation, oldest first - what the founder reads on
     *  the Live dashboard while a test runs. `raw.ownerNote` on an outbound
     *  row carries the briefing the brain wrote for him. */
    async messages(psid: string, limit = 100): Promise<MessageRow[]> {
      const rows = (await q`select id, at, direction, text, send_policy, raw
                            from fd_message where psid = ${psid}
                            order by at asc limit ${limit}`) as Record<string, unknown>[];
      return rows.map((r) => ({
        id: Number(r.id), at: new Date(r.at as string).toISOString(),
        direction: r.direction as 'in' | 'out', text: String(r.text),
        sendPolicy: (r.send_policy as SendPolicy) ?? null,
        ownerNote: ((r.raw as { ownerNote?: string } | null)?.ownerNote) ?? null,
      }));
    },

    /** Recent drafts of every status, newest first - the decision history. */
    async recentDrafts(limit = 50): Promise<DraftRow[]> {
      const rows = (await q`select id, psid, created_at, send_policy, kind, customer_text, reason, brief, status
                            from fd_draft order by created_at desc limit ${limit}`) as Record<string, unknown>[];
      return rows.map(rowDraft);
    },

    async inbox(limit = 50): Promise<InboxRow[]> {
      const rows = (await q`select t.psid, t.client_name, t.status, t.last_message, t.slots,
                                   (select count(*) from fd_draft d
                                     where d.psid = t.psid and d.status = 'pending') as pending
                            from fd_thread t order by t.last_message desc limit ${limit}`) as Record<string, unknown>[];
      return rows.map((r) => ({
        psid: String(r.psid),
        clientName: (r.client_name as string) ?? null,
        status: String(r.status),
        lastMessage: new Date(r.last_message as string).toISOString(),
        pendingDrafts: Number(r.pending),
        slots: r.slots as Slots,
      }));
    },

    /** The rate book, straight out of Neon and into the shape the quote
     *  engine prices with. The Worker cannot read data/rates.json, so this
     *  is where its rates come from - the same table the admin console
     *  edits, which is what keeps the console and Messenger in agreement. */
    async rateBook(): Promise<import('./rateBook.js').RateBook | null> {
      const rows = (await q`select key, value, cadence, confirmed_at, source
                            from rate_book`) as Record<string, unknown>[];
      if (!rows.length) return null;
      const rates: Record<string, StoredRate> = {};
      for (const r of rows) {
        rates[String(r.key)] = {
          value: Number(r.value),
          asOf: String(r.confirmed_at).slice(0, 10),
          confirmedAt: String(r.confirmed_at).slice(0, 10),
          cadence: (r.cadence as StoredRate['cadence']) ?? 'monthly',
          stale: false,                      // ratesToBook decides, by date
          source: (r.source as string) ?? undefined,
        };
      }
      return ratesToBook(rates);
    },

    async loadPolicy(): Promise<ShopPolicy | null> {
      const rows = (await q`select policy from shop_policy where id = 1`) as Record<string, unknown>[];
      return rows.length ? (rows[0].policy as ShopPolicy) : null;
    },

    async savePolicy(p: ShopPolicy, by: string): Promise<void> {
      await q`insert into shop_policy (id, policy, updated_by) values (1, ${JSON.stringify(p)}::jsonb, ${by})
              on conflict (id) do update set policy = excluded.policy,
                                             updated_at = now(), updated_by = excluded.updated_by`;
    },
  };
}

export type FrontDeskStore = ReturnType<typeof frontDeskStore>;
