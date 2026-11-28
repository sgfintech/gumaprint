// Price Intelligence, text path: reading supplier replies and routing a
// Telegram update. No Telegram, no Neon - the store is a fake.

import { describe, it, expect } from 'vitest';
import { parseSupplierReply, composeAsk, proposedForKey, SHEETS_PER_REAM } from '../src/priceCheck/parse.js';
import { handleTelegramInbound } from '../src/priceCheck/inbound.js';
import type { PriceCheckStore, PriceCheck, Supplier } from '../src/priceCheck/store.js';
import { newInviteToken } from '../src/priceCheck/invite.js';

describe('parseSupplierReply', () => {
  it('reads "1,250 per ream" and normalises to per sheet', () => {
    const p = parseSupplierReply('1,250 per ream po', 'ream');
    expect(p.value).toBe(1250); expect(p.unit).toBe('ream');
    expect(p.perSheet).toBeCloseTo(1250 / SHEETS_PER_REAM, 3);
    expect(p.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it('Foldcoat sells per piece: "25 per pc po" asked per sheet is per sheet, high confidence', () => {
    const p = parseSupplierReply('25 per pc po', 'sheet');
    expect(p.value).toBe(25); expect(p.unit).toBe('pc'); expect(p.perSheet).toBe(25);
    expect(proposedForKey('paper:Foldcoate 18 sand', 'sheet', p)).toBe(25);
  });
  it('reads a peso sign and a slash unit: "₱25.50/sheet"', () => {
    const p = parseSupplierReply('₱25.50/sheet', 'ream');
    expect(p.value).toBe(25.5); expect(p.unit).toBe('sheet'); expect(p.perSheet).toBe(25.5);
    expect(p.confidence).toBeCloseTo(0.7, 1); // replied in a different unit than asked
  });
  it('assumes the unit we asked for when the reply is a bare number', () => {
    const p = parseSupplierReply('1300', 'ream');
    expect(p.unit).toBe('ream'); expect(p.perSheet).toBeCloseTo(2.6, 3);
    expect(p.note).toMatch(/assumed ream/);
  });
  it('a "sheet" price of 1,250 is really a ream, and says so', () => {
    const p = parseSupplierReply('1250 per sheet', 'ream');
    expect(p.unit).toBe('ream'); expect(p.confidence).toBeLessThanOrEqual(0.5);
  });
  it('a price list with several numbers is low confidence, not a guess', () => {
    const p = parseSupplierReply('FC18 1250, FC20 1400, Carrier 18 1500', 'ream');
    expect(p.confidence).toBeLessThanOrEqual(0.4);
  });
  it('no number -> nothing proposed', () => {
    const p = parseSupplierReply('call me po', 'ream');
    expect(p.value).toBeNull(); expect(p.confidence).toBe(0);
  });
  it('the question says what it is and lists the items with units', () => {
    const t = composeAsk('Ate Joy', [{ label: 'Foldcoate 18 sand 43x31', unit: 'sheet' }, { label: 'CTP plate', unit: 'plate' }]);
    expect(t).toMatch(/assistant ng GumaPrint/);
    expect(t).toMatch(/1\. Foldcoate 18 sand 43x31 — per sheet \(per pc\)/);
    expect(t).toMatch(/2\. CTP plate — per plate/);
  });
  it('paper proposals are per large sheet; process proposals keep their unit', () => {
    expect(proposedForKey('paper:Foldcoate 18 sand', 'ream', parseSupplierReply('1250 per ream', 'ream'))).toBeCloseTo(2.5, 3);
    expect(proposedForKey('ctpPerPlate', 'plate', parseSupplierReply('350 per plate', 'plate'))).toBe(350);
    expect(proposedForKey('ctpPerPlate', 'plate', parseSupplierReply('25 per sheet', 'plate'))).toBeNull();
  });
});

function fakeStore(sup: Supplier | null, pending: PriceCheck[], invited: Supplier | null = null) {
  const calls: Record<string, unknown[]> = { recordReply: [], noteUnlinked: [], linkChat: [] };
  const store = {
    supplierByChat: async () => sup,
    supplierByInvite: async (t: string) => (invited && invited.inviteToken === t ? invited : null),
    linkChat: async (...a: unknown[]) => { calls.linkChat.push(a); },
    pendingFor: async () => pending,
    recordReply: async (...a: unknown[]) => { calls.recordReply.push(a); },
    noteUnlinked: async (...a: unknown[]) => { calls.noteUnlinked.push(a); },
  } as unknown as PriceCheckStore;
  return { store, calls };
}
const SUP: Supplier = { id: 7, name: 'Lucky Paper', kind: 'paper', telegramChatId: '999', telegramUsername: null, phone: null, messenger: null, viber: null, payTerms: null, contactPerson: 'Ate Joy', items: [], notes: null, active: true, lastAskedAt: null, inviteToken: 's_lucky123' };
const CHECK: PriceCheck = { id: 3, supplierId: 7, supplierName: 'Lucky Paper', itemKey: 'paper:Foldcoate 18 sand', itemLabel: 'Foldcoate 18 sand 43x31', unit: 'ream', askedAt: '2026-09-26T00:00:00Z', askedText: '?', replyText: null, replyAt: null, parsedValue: null, parsedUnit: null, perSheet: null, confidence: null, parseNote: null, proposedValue: null, currentValue: 20, status: 'pending', decidedBy: null, decidedAt: null };
const upd = (chatId: number, text: string) => ({ message: { text, chat: { id: chatId, type: 'private', first_name: 'Joy', username: 'joy' } } });

describe('handleTelegramInbound', () => {
  it('a known supplier answering an open question -> recorded, founder paged with old vs new', async () => {
    const { store, calls } = fakeStore(SUP, [CHECK]);
    const r = await handleTelegramInbound(upd(999, '1,250 per ream po'), store, '111');
    expect(r.kind).toBe('reply'); expect(r.checkId).toBe(3);
    expect(calls.recordReply).toHaveLength(1);
    expect(r.pageText).toMatch(/PRICE REPLY — Lucky Paper/);
    expect(r.pageText).toMatch(/₱2\.50 \(rate book: ₱20\.00\)/);
    expect(r.replyText).toMatch(/salamat/i);
  });
  it('the founder\'s own chat is not treated as a supplier', async () => {
    const { store, calls } = fakeStore(SUP, [CHECK]);
    const r = await handleTelegramInbound(upd(111, 'hi'), store, '111');
    expect(r.kind).toBe('founder'); expect(calls.recordReply).toHaveLength(0);
  });
  it('a stranger is remembered for linking and answered politely, never asked anything', async () => {
    const { store, calls } = fakeStore(null, []);
    const r = await handleTelegramInbound(upd(555, 'hello, this is Ben from Mega Press'), store, '111');
    expect(r.kind).toBe('unlinked'); expect(calls.noteUnlinked).toHaveLength(1);
    expect(r.replyText).toMatch(/GumaPrint/); expect(r.pageText).toBeUndefined();
  });
  it('a supplier writing with no open question -> founder sees the message, nothing recorded', async () => {
    const { store, calls } = fakeStore(SUP, []);
    const r = await handleTelegramInbound(upd(999, 'closed po bukas'), store, '111');
    expect(r.kind).toBe('no-question'); expect(calls.recordReply).toHaveLength(0);
    expect(r.pageText).toMatch(/SUPPLIER MESSAGE/);
  });
  it('a group chat or a non-text update is ignored', async () => {
    const { store } = fakeStore(SUP, [CHECK]);
    expect((await handleTelegramInbound({ message: { chat: { id: 1, type: 'group' }, text: 'x' } }, store, '111')).kind).toBe('ignored');
    expect((await handleTelegramInbound({ message: { chat: { id: 999, type: 'private' } } }, store, '111')).kind).toBe('ignored');
  });
});

describe('supplier invite links (/start <token>)', () => {
  const NEW: Supplier = { ...SUP, telegramChatId: null };
  it('tokens are Telegram-legal, random and not the supplier id', () => {
    const a = newInviteToken(), b = newInviteToken();
    expect(a).toMatch(/^s_[A-Za-z0-9_-]{12}$/); expect(a).not.toBe(b);
  });
  it('an unlinked supplier opening their link is linked; both sides are told', async () => {
    const { store, calls } = fakeStore(null, [], NEW);
    const r = await handleTelegramInbound(upd(999, '/start s_lucky123'), store, '111');
    expect(r.kind).toBe('linked');
    expect(calls.linkChat).toEqual([[7, '999', 'joy']]);
    expect(r.replyText).toMatch(/Naka-connect na po ang Lucky Paper/);
    expect(r.pageText).toMatch(/SUPPLIER LINKED — Lucky Paper/);
    expect(calls.noteUnlinked).toHaveLength(0);
  });
  it('the same person opening it again is fine', async () => {
    const { store } = fakeStore(SUP, [], SUP);
    expect((await handleTelegramInbound(upd(999, '/start s_lucky123'), store, '111')).kind).toBe('linked');
  });
  it('someone else opening an already-used link changes nothing and pages the founder', async () => {
    const { store, calls } = fakeStore(null, [], SUP);
    const r = await handleTelegramInbound(upd(555, '/start s_lucky123'), store, '111');
    expect(r.kind).toBe('invite-taken'); expect(calls.linkChat).toHaveLength(0);
    expect(r.pageText).toMatch(/INVITE ALREADY USED/);
  });
  it('an unknown or replaced link is refused politely', async () => {
    const { store, calls } = fakeStore(null, [], NEW);
    const r = await handleTelegramInbound(upd(555, '/start s_old999'), store, '111');
    expect(r.kind).toBe('invite-bad'); expect(calls.linkChat).toHaveLength(0);
  });
  it('a linked supplier pressing START again is not read as a price', async () => {
    const { store, calls } = fakeStore(SUP, [CHECK]);
    const r = await handleTelegramInbound(upd(999, '/start'), store, '111');
    expect(r.kind).toBe('command'); expect(calls.recordReply).toHaveLength(0);
  });
  it('the founder testing a link is still the founder', async () => {
    const { store, calls } = fakeStore(null, [], NEW);
    expect((await handleTelegramInbound(upd(111, '/start s_lucky123'), store, '111')).kind).toBe('founder');
    expect(calls.linkChat).toHaveLength(0);
  });
});
