// The Front Desk: one call per inbound message.
//
//   const s = newSession('t_123', 'Maria');
//   const out = handleMessage(s, 'hi po, magkano ang cake box 10x10x5, 1000pcs?');
//   out.reply.sendPolicy  // 'hold'  -> lands in the approval queue
//   out.reply.customerText

import { newSession, absorb, record, parseInquiry, missingSlots, isQuotable, type FrontDeskSession } from './session.js';
import { compose, isTaglish, type FrontDeskReply, type ComposeOptions } from './reply.js';
import { DEFAULT_POLICY, policyGaps, type ShopPolicy, type SendPolicy } from './policy.js';
import { loadPolicy, savePolicy, patchPolicy, POLICY_PATH } from './policyStore.js';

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
  const reply = compose(session, parsed, opts);
  record(session, 'shop', reply.customerText);
  for (const m of missingSlots(session)) if (!session.asked.includes(m)) session.asked.push(m);
  return { session, parsed, reply };
}

export {
  newSession, absorb, record, parseInquiry, missingSlots, isQuotable,
  compose, isTaglish, DEFAULT_POLICY, policyGaps,
  loadPolicy, savePolicy, patchPolicy, POLICY_PATH,
};
export type { FrontDeskSession, FrontDeskReply, ComposeOptions, ShopPolicy, SendPolicy };
