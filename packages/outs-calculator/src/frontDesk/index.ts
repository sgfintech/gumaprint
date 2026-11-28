// The Front Desk: one call per inbound message.
//
//   const s = newSession('t_123', 'Maria');
//   const out = handleMessage(s, 'hi po, magkano ang cake box 10x10x5, 1000pcs?');
//   out.reply.sendPolicy  // 'hold'  -> lands in the approval queue
//   out.reply.customerText

import { newSession, absorb, record, parseInquiry, missingSlots, isQuotable, openFollowUps, carriesSpec, inHandoff, type FrontDeskSession } from './session.js';
import { compose, isTaglish, type FrontDeskReply, type ComposeOptions } from './reply.js';
import { DEFAULT_POLICY, policyGaps, type ShopPolicy, type SendPolicy } from './policy.js';
// policyStore.ts is NOT re-exported here: it reads and writes a file,
// and this barrel is what the Cloudflare Worker imports. Node callers
// (the admin server, the CLIs) import './policyStore.js' directly and
// pass the policy in. The Worker loads its policy from Neon instead.

export interface HandleResult {
  session: FrontDeskSession;
  parsed: ReturnType<typeof parseInquiry>;
  reply: FrontDeskReply;
}

export function handleMessage(
  session: FrontDeskSession,
  text: string,
  opts: ComposeOptions = {},
): HandleResult {
  const parsed = parseInquiry(text);
  record(session, 'client', text);
  absorb(session, parsed);
  // A bare answer to an open follow-up is that answer. "next month" after
  // "Kailan po ninyo kailangan?" is a deadline, not chatter; "wala pa"
  // after the design question means they need a layout.
  const open = openFollowUps(session);
  const t = text.trim();
  const bare = !carriesSpec(parsed) && parsed.primaryIntent === 'other' && t.length <= 40;
  if (bare) {
    let usedAsDesign = false;
    if (open.includes('design') && session.slots.needsDesign == null) {
      if (/^(wala|wala pa|none|no|need|kailangan|gawa|pagawa|ipagawa)\b/i.test(t)) {
        session.slots.needsDesign = true; session.slots.hasArtwork = false; usedAsDesign = true;
      } else if (/^(meron|mayroon|yes|oo|opo|may design|have|i have)\b/i.test(t)) {
        session.slots.hasArtwork = true; session.slots.needsDesign = false; usedAsDesign = true;
      }
    }
    const timeish = /\d|week|month|day|araw|linggo|buwan|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miyerkules|huwebes|biyernes|sabado|bukas|tomorrow|christmas|pasko|soon|agad/i;
    if (!usedAsDesign && !session.slots.neededBy && session.asked.includes('deadline') && timeish.test(t)) {
      session.slots.neededBy = t.replace(/\s*po\s*[.!]?$/i, '');
    }
  }
  // Language is sticky per thread. Taglish anywhere makes the thread
  // Taglish; a message with no Filipino markers never flips it back.
  if (isTaglish(text)) session.language = 'tl';
  else if (!session.language) session.language = 'en';
  const reply = compose(session, parsed, opts);
  if (reply.needsHuman) session.handoffAt = new Date().toISOString();
  if (reply.customerText) record(session, 'shop', reply.customerText);
  session.greeted = true;
  for (const m of missingSlots(session)) if (!session.asked.includes(m)) session.asked.push(m);
  // Follow-ups that went out in this reply are asked once, never nagged.
  for (const f of reply.askedFollowUps ?? []) if (!session.asked.includes(f)) session.asked.push(f);
  return { session, parsed, reply };
}

export {
  newSession, absorb, record, parseInquiry, missingSlots, isQuotable, inHandoff,
  compose, isTaglish, DEFAULT_POLICY, policyGaps,
};
export type { FrontDeskSession, FrontDeskReply, ComposeOptions, ShopPolicy, SendPolicy };
