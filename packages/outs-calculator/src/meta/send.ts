// Sending to Messenger, via the Graph Send API.
//
// `fetch` and nothing else, so this runs unchanged in a Cloudflare Worker
// and in Node 18+. The fetch implementation is injectable so the tests can
// prove the request shape without touching the network.
//
// Two rules of Meta's that shape the whole design:
//
//  1. THE 24-HOUR WINDOW. Inside 24 hours of the client's last message you
//     may send anything (`messaging_type: 'RESPONSE'`). Outside it, only a
//     message with an approved tag goes through. This is the strongest
//     argument for the instant `auto` reply: every answer we send resets
//     nothing, but every message THEY send reopens the window, and a fast
//     reply is what keeps a conversation alive long enough to quote it.
//
//  2. 2000 CHARACTERS per message. A full quotation with cost lines runs
//     past that, and Meta rejects the whole call rather than truncating -
//     so we split on paragraph boundaries before sending.

export interface SendResult {
  ok: boolean;
  /** Meta's message id per part sent. */
  mids: string[];
  /** Meta's error, verbatim, when it refused. */
  error?: { message: string; code?: number; subcode?: number; type?: string };
}

export interface SendOptions {
  pageAccessToken: string;
  /** Graph API version, e.g. 'v23.0'. Passed in rather than hardcoded:
   *  Meta retires versions on a schedule and a stale constant buried in
   *  source is how an integration dies quietly two years later. */
  graphVersion: string;
  /** Outside the 24-hour window, Meta needs an approved tag. Without one
   *  the send is refused - which is correct: it is Meta's anti-spam rule,
   *  not an error to route around. */
  tag?: string;
  fetchImpl?: typeof fetch;
}

const LIMIT = 2000;

/** Split a long message on paragraph, then line, then hard boundaries.
 *  Never mid-word: a quotation cut through "₱53.00" reads as a typo. */
export function splitForMessenger(text: string, limit = LIMIT): string[] {
  if (text.length <= limit) return [text];
  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    let cut = window.lastIndexOf('\n\n');
    if (cut < limit * 0.5) cut = window.lastIndexOf('\n');
    if (cut < limit * 0.5) cut = window.lastIndexOf(' ');
    if (cut <= 0) cut = limit;               // one unbroken blob: hard cut
    parts.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

async function post(
  url: string,
  body: unknown,
  f: typeof fetch,
): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  const res = await f(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json: Record<string, unknown> = {};
  try { json = (await res.json()) as Record<string, unknown>; } catch { /* empty body */ }
  return { ok: res.ok, json };
}

/** The three dots. Costs one call and makes a bot that is about to answer
 *  in 400ms feel like a person who is typing, rather than a machine that
 *  replied impossibly fast. */
export async function sendTyping(psid: string, o: SendOptions): Promise<void> {
  const f = o.fetchImpl ?? fetch;
  const url = `https://graph.facebook.com/${o.graphVersion}/me/messages?access_token=${encodeURIComponent(o.pageAccessToken)}`;
  try {
    await post(url, { recipient: { id: psid }, sender_action: 'typing_on' }, f);
  } catch { /* cosmetic - never fail a reply over the typing indicator */ }
}

export async function sendText(
  psid: string,
  text: string,
  o: SendOptions,
): Promise<SendResult> {
  const f = o.fetchImpl ?? fetch;
  const url = `https://graph.facebook.com/${o.graphVersion}/me/messages?access_token=${encodeURIComponent(o.pageAccessToken)}`;
  const mids: string[] = [];

  for (const part of splitForMessenger(text)) {
    const body: Record<string, unknown> = {
      recipient: { id: psid },
      message: { text: part },
      messaging_type: o.tag ? 'MESSAGE_TAG' : 'RESPONSE',
    };
    if (o.tag) body.tag = o.tag;

    let r: { ok: boolean; json: Record<string, unknown> };
    try {
      r = await post(url, body, f);
    } catch (e) {
      return { ok: false, mids, error: { message: e instanceof Error ? e.message : String(e) } };
    }
    if (!r.ok) {
      const err = (r.json.error ?? {}) as Record<string, unknown>;
      return {
        ok: false, mids,
        error: {
          message: String(err.message ?? 'send failed'),
          code: err.code as number | undefined,
          subcode: err.error_subcode as number | undefined,
          type: err.type as string | undefined,
        },
      };
    }
    if (r.json.message_id) mids.push(String(r.json.message_id));
  }
  return { ok: true, mids };
}

/** Meta's signal for "the 24-hour window has closed". Worth naming: the
 *  reply is not broken, the conversation simply went cold, and the right
 *  response is to queue it for the founder rather than retry forever.
 *
 *  Only the SUBCODE identifies it. Code 10 on its own is Meta's generic
 *  "application does not have permission" and covers a dozen unrelated
 *  refusals; matching on it swallowed a permission failure as a cold
 *  conversation on the first live message (2026-09-25). */
export const OUTSIDE_WINDOW = (r: SendResult): boolean =>
  r.error?.subcode === 2018278;
