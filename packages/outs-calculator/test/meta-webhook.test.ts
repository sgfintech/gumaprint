import { describe, it, expect } from 'vitest';
import { verifySubscription, verifySignature, parseWebhook } from '../src/meta/webhook.js';

const SECRET = 'app_secret_for_tests';

/** Sign a body the way Meta signs it, so the test proves the real path. */
async function sign(body: string, secret = SECRET): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return 'sha256=' + Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

describe('subscription handshake', () => {
  const tok = 'gp_fd_secret';
  const params = (o: Record<string, string>) => new URLSearchParams(o);

  it('echoes the challenge when the token matches', () => {
    expect(verifySubscription(
      params({ 'hub.mode': 'subscribe', 'hub.verify_token': tok, 'hub.challenge': '1158201444' }), tok,
    )).toBe('1158201444');
  });

  it('refuses a wrong token', () => {
    expect(verifySubscription(
      params({ 'hub.mode': 'subscribe', 'hub.verify_token': 'guess', 'hub.challenge': '123' }), tok,
    )).toBeNull();
  });

  it('refuses when our own token is unset - never open by default', () => {
    expect(verifySubscription(
      params({ 'hub.mode': 'subscribe', 'hub.verify_token': '', 'hub.challenge': '123' }), '',
    )).toBeNull();
  });
});

describe('X-Hub-Signature-256', () => {
  const body = JSON.stringify({ object: 'page', entry: [] });

  it('accepts a body Meta signed', async () => {
    expect(await verifySignature(body, await sign(body), SECRET)).toBe(true);
  });

  it('rejects a body that changed by one character', async () => {
    const header = await sign(body);
    expect(await verifySignature(body + ' ', header, SECRET)).toBe(false);
  });

  it('rejects a signature made with a different secret', async () => {
    expect(await verifySignature(body, await sign(body, 'wrong'), SECRET)).toBe(false);
  });

  it('rejects a missing header rather than waving it through', async () => {
    expect(await verifySignature(body, null, SECRET)).toBe(false);
  });

  it('rejects sha1, which Meta also sends for older apps', async () => {
    expect(await verifySignature(body, 'sha1=abcdef', SECRET)).toBe(false);
  });
});

describe('payload parsing', () => {
  const wrap = (messaging: unknown[]) => ({
    object: 'page', entry: [{ id: '109876', time: 1, messaging }],
  });

  it('reads a plain text inquiry', () => {
    const ev = parseWebhook(wrap([{
      sender: { id: 'PSID_1' }, recipient: { id: '109876' }, timestamp: 1700,
      message: { mid: 'm_1', text: 'magkano po ang cake box?' },
    }]));
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ psid: 'PSID_1', pageId: '109876', mid: 'm_1', kind: 'message' });
    expect(ev[0].text).toBe('magkano po ang cake box?');
  });

  it('IGNORES our own echoed messages - otherwise it answers itself forever', () => {
    expect(parseWebhook(wrap([{
      sender: { id: '109876' }, timestamp: 1700,
      message: { mid: 'm_2', text: "Here's your quotation", is_echo: true },
    }]))).toHaveLength(0);
  });

  it('ignores delivery and read receipts', () => {
    expect(parseWebhook(wrap([
      { sender: { id: 'PSID_1' }, delivery: { mids: ['m_1'], watermark: 1 } },
      { sender: { id: 'PSID_1' }, read: { watermark: 1 } },
    ]))).toHaveLength(0);
  });

  it('keeps a bare artwork attachment - the design often IS the spec', () => {
    const ev = parseWebhook(wrap([{
      sender: { id: 'PSID_2' }, timestamp: 1800,
      message: { mid: 'm_3', attachments: [{ type: 'image', payload: { url: 'https://cdn/label.png' } }] },
    }]));
    expect(ev).toHaveLength(1);
    expect(ev[0].attachments[0]).toEqual({ type: 'image', url: 'https://cdn/label.png' });
    expect(ev[0].text).toBe('');
  });

  it('reads button postbacks', () => {
    const ev = parseWebhook(wrap([{
      sender: { id: 'PSID_3' }, timestamp: 1900,
      postback: { mid: 'm_4', title: 'Get a quote', payload: 'START_QUOTE' },
    }]));
    expect(ev[0]).toMatchObject({ kind: 'postback', text: 'START_QUOTE' });
  });

  it('handles several people batched into one delivery', () => {
    const ev = parseWebhook({
      object: 'page',
      entry: [
        { id: '109876', messaging: [{ sender: { id: 'A' }, message: { mid: 'a', text: 'hi' } }] },
        { id: '109876', messaging: [{ sender: { id: 'B' }, message: { mid: 'b', text: 'hello' } }] },
      ],
    });
    expect(ev.map((e) => e.psid)).toEqual(['A', 'B']);
  });

  it('shrugs off junk instead of throwing inside the webhook', () => {
    expect(parseWebhook(null)).toEqual([]);
    expect(parseWebhook({ object: 'instagram', entry: [] })).toEqual([]);
    expect(parseWebhook({ object: 'page' })).toEqual([]);
    expect(parseWebhook({ object: 'page', entry: [{ id: '1', messaging: [{}] }] })).toEqual([]);
  });
});
