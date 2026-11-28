// The founder's pager.
//
// Decision 2026-09-26: the gang-up stays his for now. Everything else in
// the quote cycle runs on its own, but the moment a quotation needs his
// personal gang-up - or a client asks for a person - he is told, on the
// phone he actually carries, not in a console he has to remember to open.
// Telegram is the channel he named.
//
// `fetch` only, injectable, same discipline as meta/send.ts: runs in the
// Worker and in Node, tests prove the request shape without the network.
//
// Telegram caps a message at 4096 characters. A quotation briefing with
// cost lines can pass that, so we split on paragraph boundaries and send
// the parts in order, numbered so the phone shows them in sequence.

export interface TelegramOptions {
  botToken: string;
  chatId: string;
  fetchImpl?: typeof fetch;
}

export interface TelegramResult {
  ok: boolean;
  messageIds: number[];
  error?: string;
}

export const TELEGRAM_MAX = 4096;

/** Split on blank lines, then on newlines, then hard - never past the cap. */
export function splitForTelegram(text: string, max = TELEGRAM_MAX): string[] {
  const t = text.trim();
  if (t.length <= max) return t ? [t] : [];
  const out: string[] = [];
  let buf = '';
  const push = () => { if (buf.trim()) out.push(buf.trim()); buf = ''; };
  for (const para of t.split(/\n{2,}/)) {
    if ((buf + '\n\n' + para).length <= max) { buf = buf ? buf + '\n\n' + para : para; continue; }
    push();
    if (para.length <= max) { buf = para; continue; }
    for (const line of para.split('\n')) {
      if ((buf + '\n' + line).length <= max) { buf = buf ? buf + '\n' + line : line; continue; }
      push();
      let rest = line;
      while (rest.length > max) { out.push(rest.slice(0, max)); rest = rest.slice(max); }
      buf = rest;
    }
  }
  push();
  return out;
}

export async function sendTelegram(text: string, opts: TelegramOptions): Promise<TelegramResult> {
  const f = opts.fetchImpl ?? fetch;
  const parts = splitForTelegram(text);
  const ids: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const body = parts.length > 1 ? `(${i + 1}/${parts.length})\n${parts[i]}` : parts[i];
    let res: Response;
    try {
      res = await f(`https://api.telegram.org/bot${opts.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // Plain text on purpose: a quotation line like "12x6x6 <window>" must
        // never be swallowed by HTML/Markdown parsing.
        body: JSON.stringify({ chat_id: opts.chatId, text: body, disable_web_page_preview: true }),
      });
    } catch (e) {
      return { ok: false, messageIds: ids, error: e instanceof Error ? e.message : String(e) };
    }
    let json: { ok?: boolean; result?: { message_id?: number }; description?: string } = {};
    try { json = (await res.json()) as typeof json; } catch { /* non-JSON error body */ }
    if (!res.ok || !json.ok) return { ok: false, messageIds: ids, error: json.description ?? `HTTP ${res.status}` };
    if (json.result?.message_id != null) ids.push(json.result.message_id);
  }
  return { ok: true, messageIds: ids };
}

export type FlagKind = 'gangup' | 'human' | 'review';

export interface FlagInput {
  kind: FlagKind;
  draftId: number | null;
  psid: string;
  /** What the client actually wrote, most recent message. */
  incoming: string;
  /** The reply the Front Desk wants to send (held) - or already sent. */
  customerText: string;
  /** The brain's briefing for the queue - SPEC / LAYOUT / PAPER / COST lines. */
  ownerNote?: string | null;
  reason?: string | null;
}

const HEAD: Record<FlagKind, string> = {
  gangup: 'GANG-UP NEEDED',
  human:  'CLIENT WANTS A PERSON',
  review: 'NEEDS YOUR TAP',
};

/** The message he reads on the phone. Short on purpose: the first live
 *  pager (2026-09-26) forwarded the whole console briefing plus the held
 *  quotation and he called it "quite long". A phone needs the decision -
 *  what the client wants, what the engine thinks it costs, whether we have
 *  priced this before - not the per-process cost audit. That stays in the
 *  console, where he approves. */
export function formatFlag(f: FlagInput): string {
  const lines = [
    `${HEAD[f.kind]}${f.draftId != null ? ` — draft #${f.draftId}` : ''}`,
    `Client: ${f.incoming.trim()}`,
  ];
  const brief = phoneBrief(f.ownerNote);
  if (brief.length) lines.push('', ...brief);
  // The held reply is the quotation itself - long, and he edits it in the
  // console anyway. A human-request reply is one line and worth seeing.
  if (f.kind === 'human' && f.customerText.trim()) lines.push('', `Bot said: ${f.customerText.trim()}`);
  if (f.kind === 'gangup') lines.push('', 'Gang it up → approve/edit in the console. The held quotation follows as its own message.');
  return lines.join('\n');
}

/** The held quotation, as its own message - so the glance above stays
 *  short and the founder still has the text he calibrates against (his
 *  ask, 2026-09-26: "I will calibrate the figures in the held reply").
 *  Null when there is nothing worth a second message. */
export function formatHeldReply(f: FlagInput): string | null {
  if (f.kind !== 'gangup' || !f.customerText.trim()) return null;
  return `HELD QUOTATION${f.draftId != null ? ` — draft #${f.draftId}` : ''} (not sent to the client)\n\n${f.customerText.trim()}`;
}

/** Keep the headline lines of the console briefing, drop the cost audit
 *  (indented per-process lines) and the STALE rate list. */
export function phoneBrief(ownerNote?: string | null): string[] {
  if (!ownerNote) return [];
  const keep = /^(SPEC|LAYOUT|PAPER|COST|BAND|WARN|WINDOW|DESIGN|WHEN|REPEAT|MOQ|ENGINE ERROR)\b/;
  return ownerNote.split('\n').map((l) => l.trimEnd()).filter((l) => keep.test(l));
}
