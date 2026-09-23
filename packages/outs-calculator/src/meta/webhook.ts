// The Meta Messenger webhook, as pure functions.
//
// Nothing here touches the network, the database or a clock it does not
// own, so the whole contract with Meta is testable without Meta - which
// matters, because the alternative is discovering a signature bug in
// production against a client's real inquiry.
//
// Web Crypto, not node:crypto: this runs in a Cloudflare Worker.
// Node 18+ exposes the same globalThis.crypto.subtle, so the tests and
// the edge exercise identical code.
//
// Reference: developers.facebook.com/documentation/business-messaging/
//            messenger-platform/webhooks

export interface MetaEvent {
  /** Page-scoped user id - the only stable identifier Meta gives us. */
  psid: string;
  pageId: string;
  /** Meta's message id. The dedupe key: Meta retries what it thinks failed. */
  mid?: string;
  text: string;
  /** Attachment urls (artwork, a photo of a box they like). */
  attachments: { type: string; url?: string }[];
  at: number;
  kind: 'message' | 'postback';
}

/** GET /webhook - Meta's subscription handshake.
 *  Returns the challenge to echo, or null to refuse with 403. */
export function verifySubscription(
  params: URLSearchParams,
  verifyToken: string,
): string | null {
  const mode = params.get('hub.mode');
  const token = params.get('hub.verify_token');
  const challenge = params.get('hub.challenge');
  if (mode === 'subscribe' && token && verifyToken && token === verifyToken && challenge) {
    return challenge;
  }
  return null;
}

const hex = (buf: ArrayBuffer): string =>
  Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

/** Length-independent, value-independent comparison. A plain === leaks
 *  how many leading bytes matched through timing, which is exactly the
 *  oracle a forger wants. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Validate X-Hub-Signature-256 over the RAW request body.
 *
 *  It must be the raw bytes, not a re-serialised object: JSON.stringify
 *  of a parsed body will not reproduce Meta's byte order or spacing, and
 *  every signature would fail. Read the text once, verify it, then parse.
 */
export async function verifySignature(
  rawBody: string,
  header: string | null,
  appSecret: string,
): Promise<boolean> {
  if (!header || !appSecret) return false;
  const [algo, sent] = header.split('=');
  if (algo !== 'sha256' || !sent) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  return timingSafeEqual(hex(mac), sent.toLowerCase());
}

/** Pull the events worth answering out of a webhook payload.
 *
 *  Deliberately dropped:
 *   - echoes (`is_echo`) - our own outgoing messages coming back. Left in,
 *     the Front Desk would answer itself in a loop.
 *   - delivery and read receipts - no content, nothing to reply to.
 *   - reactions - a thumbs-up is not an inquiry.
 *  Kept: text messages, attachments (artwork often IS the spec), and
 *  postbacks from buttons we send.
 */
export function parseWebhook(body: unknown): MetaEvent[] {
  const out: MetaEvent[] = [];
  const b = body as { object?: string; entry?: unknown[] };
  if (!b || b.object !== 'page' || !Array.isArray(b.entry)) return out;

  for (const entryRaw of b.entry) {
    const entry = entryRaw as { id?: string; messaging?: unknown[] };
    const pageId = String(entry.id ?? '');
    for (const evRaw of entry.messaging ?? []) {
      const ev = evRaw as {
        sender?: { id?: string };
        timestamp?: number;
        message?: {
          mid?: string; text?: string; is_echo?: boolean;
          attachments?: { type?: string; payload?: { url?: string } }[];
        };
        postback?: { mid?: string; title?: string; payload?: string };
      };
      const psid = ev.sender?.id;
      if (!psid) continue;
      const at = Number(ev.timestamp ?? Date.now());

      if (ev.message && !ev.message.is_echo) {
        const attachments = (ev.message.attachments ?? []).map((a) => ({
          type: String(a.type ?? 'unknown'),
          url: a.payload?.url,
        }));
        const text = String(ev.message.text ?? '');
        // An attachment with no caption is still an event: "here's my
        // design, how much?" often arrives as a bare image.
        if (text || attachments.length) {
          out.push({ psid, pageId, mid: ev.message.mid, text, attachments, at, kind: 'message' });
        }
      } else if (ev.postback) {
        out.push({
          psid, pageId, mid: ev.postback.mid,
          text: String(ev.postback.payload ?? ev.postback.title ?? ''),
          attachments: [], at, kind: 'postback',
        });
      }
    }
  }
  return out;
}
