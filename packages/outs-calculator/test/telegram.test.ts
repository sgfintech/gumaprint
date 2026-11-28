// The founder's pager: request shape, splitting, and the message he reads.
// No network - fetch is injected.

import { describe, it, expect } from 'vitest';
import { sendTelegram, splitForTelegram, formatFlag, formatHeldReply, TELEGRAM_MAX } from '../src/telegram/notify.js';

function fakeFetch(status = 200, body: unknown = { ok: true, result: { message_id: 7 } }) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe('sendTelegram', () => {
  it('posts plain text to the bot sendMessage endpoint for the configured chat', async () => {
    const { f, calls } = fakeFetch();
    const r = await sendTelegram('GANG-UP NEEDED — draft #3', { botToken: '111:abc', chatId: '42', fetchImpl: f });
    expect(r.ok).toBe(true);
    expect(r.messageIds).toEqual([7]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.telegram.org/bot111:abc/sendMessage');
    expect(calls[0].body.chat_id).toBe('42');
    expect(calls[0].body.text).toBe('GANG-UP NEEDED — draft #3');
    // No parse_mode: a "<window>" in a spec line must survive.
    expect(calls[0].body.parse_mode).toBeUndefined();
  });

  it('reports Telegram\'s refusal instead of pretending it sent', async () => {
    const { f } = fakeFetch(401, { ok: false, description: 'Unauthorized' });
    const r = await sendTelegram('x', { botToken: 'bad', chatId: '42', fetchImpl: f });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Unauthorized');
  });

  it('splits a long briefing into numbered parts under the 4096 cap', async () => {
    const { f, calls } = fakeFetch();
    const long = Array.from({ length: 120 }, (_, i) => `       line ${i} ${'₱'.padEnd(40, '.')}`).join('\n');
    const parts = splitForTelegram(long);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(TELEGRAM_MAX);
    await sendTelegram(long, { botToken: 't', chatId: 'c', fetchImpl: f });
    expect(calls).toHaveLength(parts.length);
    expect(String(calls[0].body.text)).toMatch(/^\(1\/\d+\)\n/);
  });
});

describe('formatFlag', () => {
  it('fits a phone: what to do, the client line, the headline briefing - no cost audit, no quotation body', () => {
    const msg = formatFlag({
      kind: 'gangup', draftId: 12, psid: '555', incoming: 'cake box 10x10x5 2000 pcs',
      customerText: 'Narito po ang quotation...\n(very long quotation text)',
      ownerNote: [
        'SPEC   cake box 10x10x5 x 2000',
        'LAYOUT AUTO-ESTIMATE (not your gang-up) — blank 20x20, bed 15.5x21.5, 1 outs',
        'PAPER  700 large sheets (4/43x31 — 2x2), Foldcoate 20 sand [ASSUMED]',
        'COST   ₱60,000.00 total, ₱30.00 per pc  ->  quote ₱45.00 (x1.5)',
        '       paper              ₱20,000.00  700 x 28.57',
        '       offset             ₱10,000.00  4 colours',
        'BAND   IN-BAND vs 3 past job(s) (₱40.00–₱55.00) — size-class',
        'DESIGN not answered yet',
        'WHEN   asap',
        'STALE  paper Foldcoate 20 sand (~2023)',
      ].join('\n'),
      reason: 'UNVERIFIED tier',
    });
    const lines = msg.split('\n');
    expect(lines[0]).toBe('GANG-UP NEEDED — draft #12');
    expect(lines[1]).toBe('Client: cake box 10x10x5 2000 pcs');
    expect(msg).toContain('SPEC   cake box');
    expect(msg).toContain('COST   ₱60,000.00');
    expect(msg).toContain('BAND   IN-BAND');
    expect(msg).toContain('WHEN   asap');
    expect(msg).not.toContain('paper              ₱20,000.00');   // cost audit stays in the console
    expect(msg).not.toContain('STALE');
    expect(msg).not.toContain('very long quotation text');         // he edits the draft in the console
    expect(msg).toContain('Gang it up');
    expect(msg.length).toBeLessThan(600);
  });

  it('flags a human request with the one-line reply the bot gave, and no gang-up instruction', () => {
    const msg = formatFlag({ kind: 'human', draftId: 3, psid: '555', incoming: 'can i talk to a person', customerText: 'Sige po...' });
    expect(msg.startsWith('CLIENT WANTS A PERSON — draft #3')).toBe(true);
    expect(msg).toContain('Bot said: Sige po...');
    expect(msg).not.toContain('Gang it up');
  });

  it('sends the held quotation as its own second message, only for a gang-up', () => {
    const base = { draftId: 9, psid: '555', incoming: 'x', customerText: 'Narito po ang quotation...\n₱20.00 / pc' };
    const held = formatHeldReply({ ...base, kind: 'gangup' });
    expect(held).toMatch(/^HELD QUOTATION — draft #9/);
    expect(held).toContain('₱20.00 / pc');
    expect(formatHeldReply({ ...base, kind: 'human' })).toBeNull();
    expect(formatHeldReply({ ...base, kind: 'gangup', customerText: '  ' })).toBeNull();
  });
});
