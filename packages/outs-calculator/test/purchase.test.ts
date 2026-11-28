// Material orders and multi-item price replies. No Telegram, no Neon.

import { describe, it, expect } from 'vitest';
import { matchReply, itemPattern, segments } from '../src/priceCheck/multi.js';
import { composeOrder, readPoReply, poTotal, looksLikeOrderTalk, composeOrderReminder } from '../src/purchase/po.js';
import { composeReminder } from '../src/priceCheck/parse.js';
import { handleTelegramInbound } from '../src/priceCheck/inbound.js';
import type { PriceCheckStore, PriceCheck, Supplier } from '../src/priceCheck/store.js';
import type { PurchaseOrder } from '../src/purchase/store.js';

const ASKED = [
  { id: 1, label: 'Foldcoate 18 sand 43x31', unit: 'sheet' as const },
  { id: 2, label: 'Foldcoate 20 sand 43x31', unit: 'sheet' as const },
  { id: 3, label: 'Carrier 18 43x31', unit: 'sheet' as const },
];

describe('several prices in one reply', () => {
  it('finds items by trade shorthand, never confusing 18 with 20', () => {
    expect(itemPattern('Foldcoate 18 sand 43x31').test('FC18 25')).toBe(true);
    expect(itemPattern('Foldcoate 18 sand 43x31').test('FC20 28')).toBe(false);
    expect(itemPattern('Carrier 18 43x31').test('carrier 18 24.50')).toBe(true);
  });
  it('"FC18 25, FC20 28, carrier 18 24.50" -> three prices, by name', () => {
    const m = matchReply('FC18 25, FC20 28, carrier 18 24.50', ASKED);
    expect(m.map((x) => [x.id, x.parsed.value, x.how])).toEqual([[1, 25, 'named'], [2, 28, 'named'], [3, 24.5, 'named']]);
  });
  it('the thickness and the sheet size are not read as the price', () => {
    const m = matchReply('Foldcoate 18 43x31 - 25 per pc\nFoldcoate 20 43x31 - 28 per pc', ASKED);
    expect(m.map((x) => x.parsed.value)).toEqual([25, 28]);
  });
  it('numbered answers follow the question numbers', () => {
    const m = matchReply('1. 25 2. 28 3. 24.50', ASKED);
    expect(m.map((x) => [x.id, x.parsed.value, x.how])).toEqual([[1, 25, 'numbered'], [2, 28, 'numbered'], [3, 24.5, 'numbered']]);
  });
  it('bare numbers in order are read in order, but never trusted highly', () => {
    const m = matchReply('25\n28\n24.50', ASKED);
    expect(m.map((x) => x.parsed.value)).toEqual([25, 28, 24.5]);
    expect(Math.max(...m.map((x) => x.parsed.confidence))).toBeLessThanOrEqual(0.6);
  });
  it('"1,250" stays one number', () => {
    expect(segments('1,250 per ream, 1,400 per ream')).toEqual(['1,250 per ream', '1,400 per ream']);
  });
  it('a partial answer prices what it names and leaves the rest', () => {
    const m = matchReply('FC20 28 po', ASKED);
    expect(m).toHaveLength(1); expect(m[0].id).toBe(2);
  });
  it('one question open: the whole reply is about it', () => {
    const m = matchReply('25 per pc po', [ASKED[0]]);
    expect(m[0].parsed.value).toBe(25); expect(m[0].how).toBe('single');
  });
  it('the nudge lists what is still open', () => {
    expect(composeReminder('Ate Joy', ['FC18', 'FC20'])).toMatch(/Paalala lang po[\s\S]*1\. FC18[\s\S]*2\. FC20/);
  });
});

describe('material orders', () => {
  const lines = [
    { category: 'paper' as const, label: 'Foldcoate 18 sand', size: '43x31', qty: 2100, unit: 'pcs', unitPrice: 25 },
    { category: 'pvc' as const, label: 'PVC 0.3mm clear', size: '20x30', qty: 200, unit: 'pcs', unitPrice: 18.5 },
  ];
  it('the order says what, how many, where, when, how it is paid - in Taglish', () => {
    const t = composeOrder({ id: 3, contact: 'Ate Joy', lines, deliverTo: 'Mang Ben Printing, Sampaloc', neededBy: '2026-10-02', payTerms: 'advance' });
    expect(t).toMatch(/ORDER po — PO #0003/);
    expect(t).toMatch(/1\. Foldcoate 18 sand 43x31 — 2,100 pcs @ ₱25\.00 = ₱52,500\.00/);
    expect(t).toMatch(/2\. PVC 0\.3mm clear 20x30 — 200 pcs/);
    expect(t).toMatch(/Total: ₱56,200\.00/);
    expect(t).toMatch(/Deliver po sa: Mang Ben Printing/);
    expect(t).toMatch(/Kailangan po: .*Oct.*2/);
    expect(t).toMatch(/advance po \(GCash \/ bank\)/);
  });
  it('no total when a price is missing', () => {
    expect(poTotal([{ ...lines[0], unitPrice: null }])).toBeNull();
  });
  it('reads the supplier: confirm with a time, no stock, delivered, a total', () => {
    expect(readPoReply('ok po, bukas 2pm deliver')).toMatchObject({ intent: 'confirm', eta: expect.stringMatching(/bukas/) });
    expect(readPoReply('wala pong stock ng FC18 ngayon').intent).toBe('decline');
    expect(readPoReply('delivered na po kay Mang Ben').intent).toBe('delivered');
    expect(readPoReply('Total po 56,200. GCash 0917...').amount).toBe(56200);
  });
  it('"25 po" is a price, not order talk; "PO #3" is order talk', () => {
    expect(looksLikeOrderTalk('25 po')).toBe(false);
    expect(looksLikeOrderTalk('PO #3 ok na po')).toBe(true);
  });
  it('the order nudge names the PO', () => {
    expect(composeOrderReminder('Ate Joy', 7)).toMatch(/PO #0007/);
  });
});

// ---- routing a supplier's message between price questions and orders ----
const SUP: Supplier = { id: 7, name: 'Lucky Paper', kind: 'paper', telegramChatId: '999', telegramUsername: null, phone: null, messenger: null, viber: null, payTerms: 'advance', contactPerson: 'Ate Joy', items: [], notes: null, active: true, lastAskedAt: null, inviteToken: null };
const check = (id: number, label: string): PriceCheck => ({ id, supplierId: 7, supplierName: 'Lucky Paper', itemKey: 'paper:' + label, itemLabel: label + ' 43x31', unit: 'sheet', askedAt: '2026-09-26T00:00:00Z', askedText: '?', replyText: null, replyAt: null, parsedValue: null, parsedUnit: null, perSheet: null, confidence: null, parseNote: null, proposedValue: null, currentValue: 20, status: 'pending', decidedBy: null, decidedAt: null });
const ORDER = { id: 3, supplierId: 7, total: 56200 } as PurchaseOrder;
function stores(pending: PriceCheck[], open: PurchaseOrder[]) {
  const recorded: unknown[] = []; const poReplies: unknown[] = [];
  const pc = { supplierByChat: async () => SUP, pendingFor: async () => pending, recordReply: async (...a: unknown[]) => { recorded.push(a); }, noteUnlinked: async () => {} } as unknown as PriceCheckStore;
  const po = { openFor: async () => open, applyReply: async (...a: unknown[]) => { poReplies.push(a); } };
  return { pc, po, recorded, poReplies };
}
const msg = (text: string) => ({ message: { text, chat: { id: 999, type: 'private' } } });

describe('supplier message routing', () => {
  it('a three-price reply records three proposals and pages them together', async () => {
    const s = stores([check(1, 'Foldcoate 18 sand'), check(2, 'Foldcoate 20 sand')], []);
    const r = await handleTelegramInbound(msg('FC18 25, FC20 28'), s.pc, '111', s.po);
    expect(r.kind).toBe('reply'); expect(r.checkIds).toEqual([1, 2]);
    expect(s.recorded).toHaveLength(2);
    expect(r.pageText).toMatch(/Foldcoate 18 sand 43x31: ₱25\.00[\s\S]*Foldcoate 20 sand 43x31: ₱28\.00/);
  });
  it('a partial reply asks for the rest', async () => {
    const s = stores([check(1, 'Foldcoate 18 sand'), check(2, 'Foldcoate 20 sand')], []);
    const r = await handleTelegramInbound(msg('FC18 25 po'), s.pc, '111', s.po);
    expect(r.replyText).toMatch(/Pahingi na lang po ng presyo para sa: Foldcoate 20 sand/);
  });
  it('"ok po bukas" with an open order confirms the order, not a price', async () => {
    const s = stores([check(1, 'Foldcoate 18 sand')], [ORDER]);
    const r = await handleTelegramInbound(msg('ok po bukas 2pm'), s.pc, '111', s.po);
    expect(r.kind).toBe('po-reply'); expect(r.poId).toBe(3);
    expect(s.poReplies[0]).toEqual([3, 'ok po bukas 2pm', 'confirm', expect.stringMatching(/bukas/)]);
    expect(r.pageText).toMatch(/ORDER REPLY — Lucky Paper · PO #0003[\s\S]*CONFIRMED/);
    expect(s.recorded).toHaveLength(0);
  });
  it('"wala pong stock" declines the order and tells the founder to buy elsewhere', async () => {
    const s = stores([], [ORDER]);
    const r = await handleTelegramInbound(msg('wala pong stock'), s.pc, '111', s.po);
    expect(r.pageText).toMatch(/NOT AVAILABLE/);
  });
  it('a price while an order is open still goes to the price question', async () => {
    const s = stores([check(1, 'Foldcoate 18 sand')], [ORDER]);
    const r = await handleTelegramInbound(msg('25 per pc po'), s.pc, '111', s.po);
    expect(r.kind).toBe('reply'); expect(s.poReplies).toHaveLength(0);
  });
});
