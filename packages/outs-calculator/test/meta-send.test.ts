import { describe, it, expect } from 'vitest';
import { sendText, splitForMessenger, OUTSIDE_WINDOW } from '../src/meta/send.js';

/** A fetch stub that records what we would have sent to Meta. */
function stub(responses: { ok: boolean; body: unknown }[]) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  let i = 0;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body)) });
    const r = responses[Math.min(i++, responses.length - 1)];
    return { ok: r.ok, json: async () => r.body } as unknown as Response;
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const OK = { ok: true, body: { message_id: 'mid.1', recipient_id: 'PSID' } };
const O = (fetchImpl: typeof fetch, tag?: string) =>
  ({ pageAccessToken: 'TOKEN', graphVersion: 'v23.0', fetchImpl, tag });

describe('sendText', () => {
  it('posts the shape Meta expects, as a RESPONSE inside the window', async () => {
    const s = stub([OK]);
    const r = await sendText('PSID_1', 'Salamat po!', O(s.fetchImpl));
    expect(r.ok).toBe(true);
    expect(r.mids).toEqual(['mid.1']);
    expect(s.calls[0].url).toContain('/v23.0/me/messages');
    expect(s.calls[0].body).toEqual({
      recipient: { id: 'PSID_1' },
      message: { text: 'Salamat po!' },
      messaging_type: 'RESPONSE',
    });
  });

  it('never puts the page token in the body', async () => {
    const s = stub([OK]);
    await sendText('PSID_1', 'hi', O(s.fetchImpl));
    expect(JSON.stringify(s.calls[0].body)).not.toContain('TOKEN');
  });

  it('switches to MESSAGE_TAG when a tag is supplied', async () => {
    const s = stub([OK]);
    await sendText('PSID_1', 'Your boxes are ready', O(s.fetchImpl, 'POST_PURCHASE_UPDATE'));
    expect(s.calls[0].body.messaging_type).toBe('MESSAGE_TAG');
    expect(s.calls[0].body.tag).toBe('POST_PURCHASE_UPDATE');
  });

  it('surfaces Meta refusal instead of pretending it sent', async () => {
    const s = stub([{ ok: false, body: { error: { message: 'outside window', code: 10, error_subcode: 2018278, type: 'OAuthException' } } }]);
    const r = await sendText('PSID_1', 'hello?', O(s.fetchImpl));
    expect(r.ok).toBe(false);
    expect(r.error?.code).toBe(10);
    expect(OUTSIDE_WINDOW(r)).toBe(true);
  });

  it('returns a failure rather than throwing when the network dies', async () => {
    const fetchImpl = (async () => { throw new Error('ECONNRESET'); }) as unknown as typeof fetch;
    const r = await sendText('PSID_1', 'hi', O(fetchImpl));
    expect(r.ok).toBe(false);
    expect(r.error?.message).toBe('ECONNRESET');
  });

  it('stops after the part that failed, reporting what did go out', async () => {
    const long = ('para one.\n\n' + 'x'.repeat(1900) + '\n\npara two.').padEnd(2400, '!');
    const s = stub([OK, { ok: false, body: { error: { message: 'boom', code: 1 } } }]);
    const r = await sendText('PSID_1', long, O(s.fetchImpl));
    expect(r.ok).toBe(false);
    expect(r.mids).toHaveLength(1);       // the first part did send
    expect(s.calls).toHaveLength(2);
  });
});

describe('splitForMessenger', () => {
  it('leaves a normal reply alone', () => {
    expect(splitForMessenger('short')).toEqual(['short']);
  });

  it('splits a long quotation on the paragraph break', () => {
    const a = 'Here is your quotation:'.padEnd(1200, '.');
    const b = 'Delivery included. Valid 7 days.'.padEnd(1200, '.');
    const parts = splitForMessenger(a + '\n\n' + b);
    expect(parts).toHaveLength(2);
    expect(parts[0]).toBe(a);
    expect(parts[1]).toBe(b);
  });

  it('never cuts mid-word', () => {
    const text = Array.from({ length: 400 }, () => 'piraso').join(' ');
    for (const p of splitForMessenger(text)) {
      expect(p.startsWith('piraso')).toBe(true);
      expect(p.endsWith('piraso')).toBe(true);
    }
  });

  it('keeps every part inside Meta 2000-character ceiling', () => {
    const text = 'x'.repeat(7000);
    const parts = splitForMessenger(text);
    expect(parts.length).toBeGreaterThan(3);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(2000);
    expect(parts.join('')).toHaveLength(7000);
  });
});
