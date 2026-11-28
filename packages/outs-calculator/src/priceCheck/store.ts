// Suppliers and price checks in Neon.
//
// Same rules as frontDeskStore: no filesystem, no `process`, the connection
// string comes in - this runs inside the Worker (supplier replies land there)
// and inside the admin console (the founder asks and approves there).
//
// The one invariant: a supplier's reply becomes a PROPOSED price. Only
// approve() - called from the console, by the founder - writes the rate book,
// and it does so through the same setRate path the console already audits.

import { neon } from '@neondatabase/serverless';
import type { PriceUnit, ParsedPrice } from './parse.js';
import { newInviteToken } from './invite.js';

export interface Supplier {
  id: number;
  name: string;
  kind: string;                 // paper | press | laminator | diecutter | blade | courier | other
  telegramChatId: string | null;
  telegramUsername: string | null;
  phone: string | null;          // mobile, for SMS and calls
  messenger: string | null;      // Facebook username / profile link, for sending the invite
  viber: string | null;          // Viber number (often the same as phone)
  payTerms: string | null;       // advance | cod | terms | other - the default for their orders
  contactPerson: string | null;
  items: { key: string; label: string; unit: PriceUnit }[];   // rate-book keys this supplier can price
  notes: string | null;
  active: boolean;
  lastAskedAt: string | null;
  inviteToken: string | null;   // the ?start= payload of this supplier's Telegram invite link
}

export interface PriceCheck {
  id: number;
  supplierId: number;
  supplierName: string;
  itemKey: string;
  itemLabel: string;
  unit: PriceUnit;
  askedAt: string;
  askedText: string;
  replyText: string | null;
  replyAt: string | null;
  parsedValue: number | null;
  parsedUnit: PriceUnit | null;
  perSheet: number | null;
  confidence: number | null;
  parseNote: string | null;
  proposedValue: number | null;   // what would go into the rate book, in the rate's own unit
  currentValue: number | null;    // what the rate book had when we asked
  status: 'pending' | 'replied' | 'proposed' | 'approved' | 'rejected' | 'expired';
  decidedBy: string | null;
  decidedAt: string | null;
}

/** A Telegram chat that wrote to the bot but matches no supplier and is not
 *  the founder. The console shows these so he can link them to a supplier. */
export interface UnlinkedContact {
  chatId: string;
  firstName: string | null;
  username: string | null;
  lastText: string | null;
  lastAt: string;
}

const cell = (r: Record<string, unknown>, k: string) => r[k];

export function priceCheckStore(databaseUrl: string) {
  const q = neon(databaseUrl);

  const rowSupplier = (r: Record<string, unknown>): Supplier => ({
    id: Number(r.id), name: String(r.name), kind: String(r.kind),
    telegramChatId: (r.telegram_chat_id as string) ?? null,
    telegramUsername: (r.telegram_username as string) ?? null,
    phone: (r.phone as string) ?? null, contactPerson: (r.contact_person as string) ?? null,
    messenger: (r.messenger as string) ?? null, viber: (r.viber as string) ?? null,
    payTerms: (r.pay_terms as string) ?? null,
    items: (r.items as Supplier['items']) ?? [], notes: (r.notes as string) ?? null,
    active: Boolean(r.active), lastAskedAt: r.last_asked_at ? new Date(r.last_asked_at as string).toISOString() : null,
    inviteToken: (r.invite_token as string) ?? null,
  });
  const rowCheck = (r: Record<string, unknown>): PriceCheck => ({
    id: Number(r.id), supplierId: Number(r.supplier_id), supplierName: String(r.supplier_name ?? ''),
    itemKey: String(r.item_key), itemLabel: String(r.item_label), unit: r.unit as PriceUnit,
    askedAt: new Date(r.asked_at as string).toISOString(), askedText: String(r.asked_text),
    replyText: (r.reply_text as string) ?? null, replyAt: r.reply_at ? new Date(r.reply_at as string).toISOString() : null,
    parsedValue: r.parsed_value == null ? null : Number(r.parsed_value),
    parsedUnit: (r.parsed_unit as PriceUnit) ?? null,
    perSheet: r.per_sheet == null ? null : Number(r.per_sheet),
    confidence: r.confidence == null ? null : Number(r.confidence),
    parseNote: (r.parse_note as string) ?? null,
    proposedValue: r.proposed_value == null ? null : Number(r.proposed_value),
    currentValue: r.current_value == null ? null : Number(r.current_value),
    status: r.status as PriceCheck['status'],
    decidedBy: (r.decided_by as string) ?? null,
    decidedAt: r.decided_at ? new Date(r.decided_at as string).toISOString() : null,
  });

  return {
    async ensureSchema(): Promise<void> {
      await q`create table if not exists supplier (
        id bigserial primary key,
        name text not null, kind text not null default 'other',
        telegram_chat_id text unique, telegram_username text,
        phone text, contact_person text,
        items jsonb not null default '[]'::jsonb,
        notes text, active boolean not null default true,
        last_asked_at timestamptz,
        created_at timestamptz not null default now())`;
      await q`create table if not exists price_check (
        id bigserial primary key,
        supplier_id bigint not null references supplier (id) on delete cascade,
        item_key text not null, item_label text not null, unit text not null,
        asked_at timestamptz not null default now(), asked_text text not null,
        reply_text text, reply_at timestamptz,
        parsed_value numeric, parsed_unit text, per_sheet numeric, confidence numeric, parse_note text,
        proposed_value numeric, current_value numeric,
        status text not null default 'pending'
          check (status in ('pending','replied','proposed','approved','rejected','expired')),
        decided_by text, decided_at timestamptz)`;
      await q`create index if not exists price_check_supplier_status on price_check (supplier_id, status, asked_at desc)`;
      await q`alter table supplier add column if not exists invite_token text`;
      await q`alter table supplier add column if not exists messenger text`;
      await q`alter table supplier add column if not exists viber text`;
      await q`alter table supplier add column if not exists pay_terms text`;
      await q`alter table price_check add column if not exists reminded_at timestamptz`;
      await q`create unique index if not exists supplier_invite_token on supplier (invite_token)`;
      await q`create table if not exists unlinked_contact (
        chat_id text primary key, first_name text, username text,
        last_text text, last_at timestamptz not null default now())`;
    },

    // ---- suppliers ----
    async suppliers(): Promise<Supplier[]> {
      const rows = (await q`select * from supplier order by active desc, name`) as Record<string, unknown>[];
      return rows.map(rowSupplier);
    },
    async addSupplier(s: Omit<Supplier, 'id' | 'active' | 'lastAskedAt' | 'inviteToken' | 'payTerms'> & { payTerms?: string | null }): Promise<number> {
      const rows = (await q`insert into supplier (name, kind, telegram_chat_id, telegram_username, phone, messenger, viber, pay_terms, contact_person, items, notes)
        values (${s.name}, ${s.kind}, ${s.telegramChatId}, ${s.telegramUsername}, ${s.phone}, ${s.messenger}, ${s.viber}, ${s.payTerms ?? null}, ${s.contactPerson}, ${JSON.stringify(s.items)}::jsonb, ${s.notes})
        returning id`) as Record<string, unknown>[];
      return Number(rows[0].id);
    },
    async updateSupplier(id: number, patch: Partial<Omit<Supplier, 'id'>>): Promise<void> {
      // Only the columns the console edits. Explicit on purpose.
      if (patch.name !== undefined) await q`update supplier set name = ${patch.name} where id = ${id}`;
      if (patch.kind !== undefined) await q`update supplier set kind = ${patch.kind} where id = ${id}`;
      if (patch.telegramChatId !== undefined) await q`update supplier set telegram_chat_id = ${patch.telegramChatId} where id = ${id}`;
      if (patch.telegramUsername !== undefined) await q`update supplier set telegram_username = ${patch.telegramUsername} where id = ${id}`;
      if (patch.phone !== undefined) await q`update supplier set phone = ${patch.phone} where id = ${id}`;
      if (patch.messenger !== undefined) await q`update supplier set messenger = ${patch.messenger} where id = ${id}`;
      if (patch.viber !== undefined) await q`update supplier set viber = ${patch.viber} where id = ${id}`;
      if (patch.payTerms !== undefined) await q`update supplier set pay_terms = ${patch.payTerms} where id = ${id}`;
      if (patch.contactPerson !== undefined) await q`update supplier set contact_person = ${patch.contactPerson} where id = ${id}`;
      if (patch.items !== undefined) await q`update supplier set items = ${JSON.stringify(patch.items)}::jsonb where id = ${id}`;
      if (patch.notes !== undefined) await q`update supplier set notes = ${patch.notes} where id = ${id}`;
      if (patch.active !== undefined) await q`update supplier set active = ${patch.active} where id = ${id}`;
    },
    async supplierByChat(chatId: string): Promise<Supplier | null> {
      const rows = (await q`select * from supplier where telegram_chat_id = ${chatId} limit 1`) as Record<string, unknown>[];
      return rows[0] ? rowSupplier(rows[0]) : null;
    },

    // ---- invite links: t.me/<bot>?start=<token> ----
    /** The supplier's invite token, made on first use. reset=true makes a new
     *  one AND unlinks the current Telegram chat - for when the contact person
     *  changes; the old link stops working. */
    async invite(id: number, reset = false): Promise<string> {
      const cur = (await q`select invite_token from supplier where id = ${id}`) as Record<string, unknown>[];
      if (!cur[0]) throw new Error('no such supplier');
      if (cur[0].invite_token && !reset) return String(cur[0].invite_token);
      const token = newInviteToken();
      if (reset) await q`update supplier set invite_token = ${token}, telegram_chat_id = null, telegram_username = null where id = ${id}`;
      else await q`update supplier set invite_token = ${token} where id = ${id}`;
      return token;
    },
    async supplierByInvite(token: string): Promise<Supplier | null> {
      const rows = (await q`select * from supplier where invite_token = ${token} limit 1`) as Record<string, unknown>[];
      return rows[0] ? rowSupplier(rows[0]) : null;
    },
    /** The contact opened their invite: this chat now speaks for the supplier. */
    async linkChat(id: number, chatId: string, username: string | null): Promise<void> {
      await q`update supplier set telegram_chat_id = null where telegram_chat_id = ${chatId} and id <> ${id}`;
      await q`update supplier set telegram_chat_id = ${chatId}, telegram_username = ${username} where id = ${id}`;
      await q`delete from unlinked_contact where chat_id = ${chatId}`;
    },

    // ---- asking ----
    async createChecks(supplierId: number, items: { key: string; label: string; unit: PriceUnit; currentValue: number | null }[], askedText: string): Promise<number[]> {
      const ids: number[] = [];
      for (const it of items) {
        const rows = (await q`insert into price_check (supplier_id, item_key, item_label, unit, asked_text, current_value)
          values (${supplierId}, ${it.key}, ${it.label}, ${it.unit}, ${askedText}, ${it.currentValue}) returning id`) as Record<string, unknown>[];
        ids.push(Number(rows[0].id));
      }
      await q`update supplier set last_asked_at = now() where id = ${supplierId}`;
      return ids;
    },

    /** The open questions for one supplier, oldest first - a reply is matched
     *  to the oldest pending item unless the text names another. */
    async pendingFor(supplierId: number): Promise<PriceCheck[]> {
      const rows = (await q`select c.*, s.name as supplier_name from price_check c join supplier s on s.id = c.supplier_id
        where c.supplier_id = ${supplierId} and c.status = 'pending' order by c.asked_at asc`) as Record<string, unknown>[];
      return rows.map(rowCheck);
    },

    /** A reply lands: record it, and either propose (confident) or leave it
     *  'replied' for the founder to read. Never writes the rate book. */
    async recordReply(id: number, replyText: string, parsed: ParsedPrice, proposedValue: number | null): Promise<void> {
      const status = parsed.value != null && parsed.confidence >= 0.5 && proposedValue != null ? 'proposed' : 'replied';
      await q`update price_check set reply_text = ${replyText}, reply_at = now(),
        parsed_value = ${parsed.value}, parsed_unit = ${parsed.unit}, per_sheet = ${parsed.perSheet},
        confidence = ${parsed.confidence}, parse_note = ${parsed.note},
        proposed_value = ${proposedValue}, status = ${status}
        where id = ${id}`;
    },

    async decide(id: number, status: 'approved' | 'rejected', by: string, value?: number): Promise<PriceCheck | null> {
      const rows = (await q`update price_check set status = ${status}, decided_by = ${by}, decided_at = now(),
        proposed_value = coalesce(${value ?? null}, proposed_value)
        where id = ${id} returning *, (select name from supplier where id = price_check.supplier_id) as supplier_name`) as Record<string, unknown>[];
      return rows[0] ? rowCheck(rows[0]) : null;
    },

    // ---- follow-ups (the Worker's hourly cron) ----
    /** Open questions older than `hours` that have not been nudged yet. */
    async pendingOlderThan(hours: number): Promise<PriceCheck[]> {
      const rows = (await q`select c.*, s.name as supplier_name from price_check c join supplier s on s.id = c.supplier_id
        where c.status = 'pending' and c.reminded_at is null and c.asked_at < now() - (${hours}::int * interval '1 hour')
        order by c.supplier_id, c.id`) as Record<string, unknown>[];
      return rows.map(rowCheck);
    },
    async markReminded(ids: number[]): Promise<void> {
      if (ids.length) await q`update price_check set reminded_at = now() where id = any(${ids})`;
    },
    /** Nudged and still silent after `hours` more: give up on them. */
    async expireOlderThan(hours: number): Promise<PriceCheck[]> {
      const rows = (await q`update price_check c set status = 'expired'
        from supplier s where s.id = c.supplier_id and c.status = 'pending' and c.reminded_at is not null
          and c.reminded_at < now() - (${hours}::int * interval '1 hour')
        returning c.*, s.name as supplier_name`) as Record<string, unknown>[];
      return rows.map(rowCheck);
    },

    /** Latest price per supplier per item (approved or proposed), for the
     *  side-by-side list in the console. */
    async priceBoard(): Promise<{ itemKey: string; itemLabel: string; supplierId: number; supplierName: string; value: number; status: string; at: string }[]> {
      const rows = (await q`select distinct on (c.supplier_id, c.item_key) c.item_key, c.item_label, c.supplier_id, s.name as supplier_name,
          c.proposed_value, c.status, coalesce(c.decided_at, c.reply_at) as at
        from price_check c join supplier s on s.id = c.supplier_id
        where c.status in ('proposed','approved') and c.proposed_value is not null
        order by c.supplier_id, c.item_key, coalesce(c.decided_at, c.reply_at) desc`) as Record<string, unknown>[];
      return rows.map((r) => ({ itemKey: String(r.item_key), itemLabel: String(r.item_label), supplierId: Number(r.supplier_id), supplierName: String(r.supplier_name), value: Number(r.proposed_value), status: String(r.status), at: new Date(r.at as string).toISOString() }));
    },

    async checks(limit = 100): Promise<PriceCheck[]> {
      const rows = (await q`select c.*, s.name as supplier_name from price_check c join supplier s on s.id = c.supplier_id
        order by c.asked_at desc limit ${limit}`) as Record<string, unknown>[];
      return rows.map(rowCheck);
    },

    // ---- strangers who wrote to the bot ----
    async noteUnlinked(chatId: string, firstName: string | null, username: string | null, text: string | null): Promise<void> {
      await q`insert into unlinked_contact (chat_id, first_name, username, last_text, last_at)
        values (${chatId}, ${firstName}, ${username}, ${text}, now())
        on conflict (chat_id) do update set first_name = excluded.first_name, username = excluded.username,
          last_text = excluded.last_text, last_at = now()`;
    },
    async unlinked(): Promise<UnlinkedContact[]> {
      const rows = (await q`select * from unlinked_contact order by last_at desc limit 50`) as Record<string, unknown>[];
      return rows.map((r) => ({ chatId: String(cell(r, 'chat_id')), firstName: (r.first_name as string) ?? null, username: (r.username as string) ?? null, lastText: (r.last_text as string) ?? null, lastAt: new Date(r.last_at as string).toISOString() }));
    },
    async forgetUnlinked(chatId: string): Promise<void> { await q`delete from unlinked_contact where chat_id = ${chatId}`; },
  };
}

export type PriceCheckStore = ReturnType<typeof priceCheckStore>;
