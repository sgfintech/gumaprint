// A Telegram update arrives at the Worker. Three kinds of sender:
//   the founder        -> ignored here (commands come later)
//   a known supplier   -> a price reply: match to their oldest open question,
//                         parse, propose, page the founder
//   "/start <token>"   -> a supplier's invite link: link this chat to them
//   an order answer    -> "ok po bukas" / "wala pong stock" on an open PO
//   anyone else        -> remembered as an unlinked contact for the console,
//                         answered politely, never asked anything
//
// Pure function over the store + a sender, so the Worker test can prove the
// routing without Telegram or Neon.

import { parseSupplierReply, proposedForKey, type PriceUnit } from './parse.js';
import { matchReply } from './multi.js';
import type { PriceCheckStore } from './store.js';
import { readPoReply, looksLikeOrderTalk, poNumber, type PoIntent } from '../purchase/po.js';
import type { PurchaseStore } from '../purchase/store.js';

export interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    text?: string;
    from?: { id: number; first_name?: string; username?: string };
    chat: { id: number; type: string; first_name?: string; username?: string };
  };
}

export interface InboundResult {
  kind: 'ignored' | 'founder' | 'reply' | 'unlinked' | 'no-question' | 'linked' | 'invite-bad' | 'invite-taken' | 'command' | 'po-reply';
  checkId?: number;
  checkIds?: number[];
  poId?: number;
  pageText?: string;     // what to send to the founder's Telegram, if anything
  replyText?: string;    // what to send back to the sender, if anything
}

const PESO = (n: number) => '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function handleTelegramInbound(
  update: TelegramUpdate,
  store: PriceCheckStore,
  founderChatId: string | null,
  po?: Pick<PurchaseStore, 'openFor' | 'applyReply'>,
): Promise<InboundResult> {
  const m = update.message;
  if (!m || !m.text || m.chat.type !== 'private') return { kind: 'ignored' };
  const chatId = String(m.chat.id);
  if (founderChatId && chatId === founderChatId) return { kind: 'founder' };

  // An invite link: t.me/<bot>?start=<token> arrives as "/start <token>".
  const start = m.text.trim().match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{1,64}))?\s*$/);
  if (start && start[1]) {
    const who = [m.chat.first_name ?? m.from?.first_name, (m.chat.username ?? m.from?.username) ? '@' + (m.chat.username ?? m.from?.username) : null].filter(Boolean).join(' ') || 'someone';
    const inv = await store.supplierByInvite(start[1]);
    if (!inv) {
      return { kind: 'invite-bad', replyText: 'Salamat po! Hindi na po gumagana ang link na ito. Pakisabi po sa GumaPrint para mapadalhan kayo ng bago.' };
    }
    if (inv.telegramChatId && inv.telegramChatId !== chatId) {
      return {
        kind: 'invite-taken',
        replyText: 'Salamat po! Naka-connect na po ang link na ito sa ibang Telegram account. Pakisabi po sa GumaPrint para mapadalhan kayo ng bago.',
        pageText: `INVITE ALREADY USED — ${inv.name}
${who} opened ${inv.name}'s invite, but it is linked to another Telegram account. Nothing changed.
If the contact person changed: console → Price checks → ${inv.name} → New link.`,
      };
    }
    await store.linkChat(inv.id, chatId, m.chat.username ?? m.from?.username ?? null);
    const hi = inv.contactPerson ? ` ${inv.contactPerson}` : '';
    return {
      kind: 'linked',
      replyText: `Salamat po${hi}! Naka-connect na po ang ${inv.name} sa GumaPrint. Dito po kami magtatanong ng presyo at magpapadala ng order — sagot lang po kayo dito, halimbawa: "25 per pc".`,
      pageText: `SUPPLIER LINKED — ${inv.name}
${who} opened the invite on Telegram. You can ask them prices from the console now.`,
    };
  }

  const supplier = await store.supplierByChat(chatId);
  if (!supplier) {
    await store.noteUnlinked(chatId, m.chat.first_name ?? m.from?.first_name ?? null, m.chat.username ?? m.from?.username ?? null, m.text);
    return {
      kind: 'unlinked',
      replyText: 'Salamat po! Ito po ang assistant ng GumaPrint. Ipapasa ko po ang message ninyo sa may-ari.',
    };
  }

  // Bot commands ("/start" pressed again, "/help") are not prices.
  if (m.text.trim().startsWith('/')) return { kind: 'command' };

  const pending = await store.pendingFor(supplier.id);
  const openPos = po ? await po.openFor(supplier.id) : [];
  const matches = pending.length
    ? matchReply(m.text, pending.map((c) => ({ id: c.id, label: c.itemLabel, unit: c.unit as PriceUnit })))
    : [];

  // An order conversation: they named the PO, or it reads like order talk,
  // or there is no price question it could be answering.
  const poNamed = m.text.match(/\bpo\s*#\s*0*(\d+)/i);
  // "ok po, bukas" on an open order is about the order even if a number
  // sneaks in - unless that number came with a clear price unit.
  const orderIntent = openPos.length ? readPoReply(m.text).intent : 'info';
  const clearPrice = matches.some((x) => x.parsed.confidence >= 0.7);
  if (po && openPos.length && (poNamed || looksLikeOrderTalk(m.text) || !matches.length || (orderIntent !== 'info' && !clearPrice))) {
    const order = openPos.find((o) => poNamed && o.id === Number(poNamed[1])) ?? openPos[0];
    const r = readPoReply(m.text);
    await po.applyReply(order.id, m.text, r.intent, r.eta);
    const effect: Record<PoIntent, string> = {
      confirm: `→ marked CONFIRMED${r.eta ? ` (delivery: ${r.eta})` : ''}`,
      decline: '→ NOT AVAILABLE — order from another supplier',
      delivered: '→ supplier says DELIVERED — check with the operator, then mark delivered in the console',
      info: '→ no status change',
    };
    const reply: Record<PoIntent, string> = {
      confirm: `Salamat po! Noted na po ang confirmation para sa ${poNumber(order.id)}.`,
      decline: 'Salamat po sa abiso!',
      delivered: 'Salamat po! Iko-confirm lang po namin sa tumanggap.',
      info: 'Salamat po! Naipasa ko na po sa GumaPrint.',
    };
    const money = r.amount != null ? `\nmentioned ${PESO(r.amount)}${order.total != null ? ` (order total ${PESO(order.total)})` : ''}` : '';
    return {
      kind: 'po-reply', poId: order.id,
      replyText: reply[r.intent],
      pageText: `ORDER REPLY — ${supplier.name} · ${poNumber(order.id)}\nthey wrote: "${m.text}"\n${effect[r.intent]}${money}`,
    };
  }

  if (!pending.length) {
    return { kind: 'no-question', pageText: `SUPPLIER MESSAGE — ${supplier.name}\n${m.text}\n(no open price question or order; nothing recorded)` };
  }

  // A price reply. Several items can be answered in one message.
  if (!matches.length) {
    // Nothing readable: keep the words on the oldest question for the founder.
    const check = pending[0];
    const parsed = parseSupplierReply(m.text, check.unit as PriceUnit);
    await store.recordReply(check.id, m.text, parsed, null);
    return {
      kind: 'reply', checkId: check.id, checkIds: [check.id],
      replyText: 'Maraming salamat po! Na-record ko na po.',
      pageText: `PRICE REPLY — ${supplier.name}\nthey wrote: "${m.text}"\nCould not read a price for ${check.itemLabel} — see the console.`,
    };
  }

  const lines: string[] = [];
  for (const x of matches) {
    const check = pending.find((c) => c.id === x.id)!;
    const proposed = proposedForKey(check.itemKey, check.unit as PriceUnit, x.parsed);
    await store.recordReply(check.id, x.segment, x.parsed, proposed);
    const was = check.currentValue != null ? PESO(check.currentValue) : 'not on file';
    const now = proposed != null ? PESO(proposed) : '?';
    lines.push(`${check.itemLabel}: ${now} (rate book: ${was}) · ${Math.round(x.parsed.confidence * 100)}%${x.how === 'order' ? ' · matched by order' : ''}`);
  }
  const waiting = pending.filter((c) => !matches.some((x) => x.id === c.id));
  const pageText = [
    `PRICE REPLY — ${supplier.name}`,
    ...lines,
    `they wrote: "${m.text}"`,
    ...(waiting.length ? [`still waiting: ${waiting.map((c) => c.itemLabel).join(', ')}`] : []),
    'Approve or reject in the console → Price checks.',
  ].join('\n');

  return {
    kind: 'reply', checkId: matches[0].id, checkIds: matches.map((x) => x.id), pageText,
    replyText: waiting.length
      ? `Maraming salamat po! Na-record ko na po. Pahingi na lang po ng presyo para sa: ${waiting.map((c) => c.itemLabel).join(', ')}.`
      : 'Maraming salamat po! Na-record ko na po.',
  };
}
