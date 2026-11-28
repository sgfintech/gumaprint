// Purchase orders in Neon. Same rules as the price-check store: the
// connection string comes in, no filesystem, runs in the Worker (supplier
// replies land there) and in the admin console (the founder orders there).
//
// Every change is also an event, so a PO reads as a timeline:
//   sent -> "ok po, bukas 2pm" -> paid (ref 1234) -> delivered.

import { neon } from '@neondatabase/serverless';
import type { PoLine, PoStatus, PayTerms, PoIntent } from './po.js';
import { poTotal } from './po.js';

export interface PurchaseOrder {
  id: number;
  supplierId: number;
  supplierName: string;
  lines: PoLine[];
  deliverTo: string;
  neededBy: string | null;
  payTerms: PayTerms;
  jobRef: string | null;
  notes: string | null;
  total: number | null;
  status: PoStatus;
  sentText: string | null;
  createdAt: string;
  sentAt: string | null;
  confirmedAt: string | null;
  eta: string | null;
  paidAt: string | null;
  paidRef: string | null;
  deliveredAt: string | null;
  supplierSaysDeliveredAt: string | null;
  remindedAt: string | null;
}

export interface PoEvent {
  id: number;
  poId: number;
  at: string;
  who: 'supplier' | 'founder' | 'bot';
  kind: string;          // sent | reply | confirmed | declined | paid | delivered | cancelled | message | reminder
  text: string;
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const OPEN: PoStatus[] = ['sent', 'confirmed', 'paid'];

export function purchaseStore(databaseUrl: string) {
  const q = neon(databaseUrl);

  const rowPo = (r: Record<string, unknown>): PurchaseOrder => ({
    id: Number(r.id), supplierId: Number(r.supplier_id), supplierName: String(r.supplier_name ?? ''),
    lines: (r.lines as PoLine[]) ?? [], deliverTo: String(r.deliver_to ?? ''), neededBy: (r.needed_by as string) ?? null,
    payTerms: (r.pay_terms as PayTerms) ?? 'advance', jobRef: (r.job_ref as string) ?? null, notes: (r.notes as string) ?? null,
    total: r.total == null ? null : Number(r.total), status: r.status as PoStatus, sentText: (r.sent_text as string) ?? null,
    createdAt: iso(r.created_at) as string, sentAt: iso(r.sent_at), confirmedAt: iso(r.confirmed_at), eta: (r.eta as string) ?? null,
    paidAt: iso(r.paid_at), paidRef: (r.paid_ref as string) ?? null, deliveredAt: iso(r.delivered_at),
    supplierSaysDeliveredAt: iso(r.supplier_says_delivered_at), remindedAt: iso(r.reminded_at),
  });

  const store = {
    async ensureSchema(): Promise<void> {
      await q`create table if not exists purchase_order (
        id bigserial primary key,
        supplier_id bigint not null references supplier (id),
        lines jsonb not null default '[]'::jsonb,
        deliver_to text not null default '', needed_by text, pay_terms text not null default 'advance',
        job_ref text, notes text, total numeric,
        status text not null default 'draft'
          check (status in ('draft','sent','confirmed','declined','paid','delivered','closed','cancelled')),
        sent_text text, created_at timestamptz not null default now(),
        sent_at timestamptz, confirmed_at timestamptz, eta text,
        paid_at timestamptz, paid_ref text, delivered_at timestamptz,
        supplier_says_delivered_at timestamptz, reminded_at timestamptz)`;
      await q`create table if not exists po_event (
        id bigserial primary key,
        po_id bigint not null references purchase_order (id) on delete cascade,
        at timestamptz not null default now(), who text not null, kind text not null, text text not null)`;
      await q`create index if not exists po_event_po on po_event (po_id, at)`;
      await q`alter table supplier add column if not exists pay_terms text`;
    },

    async create(p: { supplierId: number; lines: PoLine[]; deliverTo: string; neededBy: string | null; payTerms: PayTerms; jobRef: string | null; notes: string | null }): Promise<number> {
      const rows = (await q`insert into purchase_order (supplier_id, lines, deliver_to, needed_by, pay_terms, job_ref, notes, total)
        values (${p.supplierId}, ${JSON.stringify(p.lines)}::jsonb, ${p.deliverTo}, ${p.neededBy}, ${p.payTerms}, ${p.jobRef}, ${p.notes}, ${poTotal(p.lines)})
        returning id`) as Record<string, unknown>[];
      return Number(rows[0].id);
    },

    async get(id: number): Promise<PurchaseOrder | null> {
      const rows = (await q`select o.*, s.name as supplier_name from purchase_order o join supplier s on s.id = o.supplier_id where o.id = ${id}`) as Record<string, unknown>[];
      return rows[0] ? rowPo(rows[0]) : null;
    },

    async list(limit = 100): Promise<PurchaseOrder[]> {
      const rows = (await q`select o.*, s.name as supplier_name from purchase_order o join supplier s on s.id = o.supplier_id
        order by o.id desc limit ${limit}`) as Record<string, unknown>[];
      return rows.map(rowPo);
    },

    /** Orders still waiting on the supplier (not delivered, not cancelled), newest first. */
    async openFor(supplierId: number): Promise<PurchaseOrder[]> {
      const rows = (await q`select o.*, s.name as supplier_name from purchase_order o join supplier s on s.id = o.supplier_id
        where o.supplier_id = ${supplierId} and o.status = any(${OPEN}) order by o.id desc`) as Record<string, unknown>[];
      return rows.map(rowPo);
    },

    async events(poIds: number[]): Promise<PoEvent[]> {
      if (!poIds.length) return [];
      const rows = (await q`select * from po_event where po_id = any(${poIds}) order by at asc`) as Record<string, unknown>[];
      return rows.map((r) => ({ id: Number(r.id), poId: Number(r.po_id), at: iso(r.at) as string, who: r.who as PoEvent['who'], kind: String(r.kind), text: String(r.text) }));
    },

    async event(poId: number, who: PoEvent['who'], kind: string, text: string): Promise<void> {
      await q`insert into po_event (po_id, who, kind, text) values (${poId}, ${who}, ${kind}, ${text})`;
    },

    async markSent(id: number, text: string): Promise<void> {
      await q`update purchase_order set status = 'sent', sent_text = ${text}, sent_at = now() where id = ${id}`;
      await store.event(id, 'bot', 'sent', text);
    },

    /** What a supplier's reply does to the order. Only the unambiguous ones
     *  move the status; everything is kept as an event. */
    async applyReply(id: number, text: string, intent: PoIntent, eta: string | null): Promise<void> {
      await store.event(id, 'supplier', 'reply', text);
      if (intent === 'confirm') await q`update purchase_order set status = case when status = 'sent' then 'confirmed' else status end,
          confirmed_at = coalesce(confirmed_at, now()), eta = coalesce(${eta}, eta) where id = ${id}`;
      if (intent === 'decline') await q`update purchase_order set status = 'declined' where id = ${id} and status in ('sent','confirmed')`;
      if (intent === 'delivered') await q`update purchase_order set supplier_says_delivered_at = now() where id = ${id}`;
    },

    /** Founder actions from the console. */
    async setStatus(id: number, action: 'confirmed' | 'paid' | 'delivered' | 'cancelled' | 'reopen', by: string, ref?: string | null): Promise<PurchaseOrder | null> {
      if (action === 'confirmed') await q`update purchase_order set status = case when status = 'sent' then 'confirmed' else status end, confirmed_at = coalesce(confirmed_at, now()) where id = ${id}`;
      if (action === 'paid') await q`update purchase_order set paid_at = now(), paid_ref = ${ref ?? null},
          status = case when delivered_at is not null then 'closed' else 'paid' end where id = ${id}`;
      if (action === 'delivered') await q`update purchase_order set delivered_at = now(),
          status = case when paid_at is not null then 'closed' else 'delivered' end where id = ${id}`;
      if (action === 'cancelled') await q`update purchase_order set status = 'cancelled' where id = ${id}`;
      if (action === 'reopen') await q`update purchase_order set status = case when confirmed_at is not null then 'confirmed' else 'sent' end where id = ${id}`;
      await store.event(id, 'founder', action, `${action}${ref ? ' - ref ' + ref : ''} (${by})`);
      return store.get(id);
    },

    /** Sent but not confirmed and not yet nudged, older than `hours`. */
    async unconfirmedOlderThan(hours: number): Promise<PurchaseOrder[]> {
      const rows = (await q`select o.*, s.name as supplier_name from purchase_order o join supplier s on s.id = o.supplier_id
        where o.status = 'sent' and o.reminded_at is null and o.sent_at < now() - (${hours}::int * interval '1 hour')`) as Record<string, unknown>[];
      return rows.map(rowPo);
    },
    async markReminded(id: number): Promise<void> {
      await q`update purchase_order set reminded_at = now() where id = ${id}`;
      await store.event(id, 'bot', 'reminder', 'reminder sent to the supplier');
    },
  };
  return store;
}

export type PurchaseStore = ReturnType<typeof purchaseStore>;
