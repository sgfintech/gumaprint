// Front Desk policy - what the assistant is ALLOWED to say without the
// founder, and the shop facts it is allowed to state.
//
// The hard rule: the Front Desk never invents a business policy. If a
// value below is null, the assistant does not guess it - it acknowledges
// the question, promises a fast answer, and flags the thread for the
// founder. A wrong MOQ or lead time quoted at chat speed is worse than
// the silence PP-001 is trying to fix.

export type SendPolicy =
  | 'auto'    // no numbers, no commitments - safe to send instantly
  | 'review'  // indicative history band - held unless the founder opts in
  | 'hold';   // a firm price or a commitment - ALWAYS needs his tap

export interface ShopPolicy {
  shopName: string;
  /** Minimum order quantity, by product class. null = not yet confirmed. */
  moq: Record<string, number | null>;
  /** Production lead time in working days once artwork + 50% DP are in. */
  leadTimeDaysMin: number | null;
  leadTimeDaysMax: number | null;
  /** Down payment to start production, as a fraction. */
  downPaymentPct: number | null;
  /** How long a quote is honoured. */
  quoteValidDays: number;
  /** Send the historical indicative band without waiting for approval. */
  autoSendIndicative: boolean;
  /** Hours the page promises to be attended (for the "outside hours" line). */
  hoursText: string | null;
}

/** Seeded from what the founder has actually said. Everything he has NOT
 *  yet stated is null on purpose - see the hard rule above.
 *  Lead time band is from his own jobber-lifecycle narration:
 *  prepress + CTP, offset 1-3 days, polishing/lamination, stamping,
 *  diecut, gluing 2-3 days, QA, delivery. He should confirm or correct it. */
export const DEFAULT_POLICY: ShopPolicy = {
  shopName: 'GumaPrint',
  moq: {
    box: null,      // FOUNDER INPUT NEEDED
    sticker: null,  // FOUNDER INPUT NEEDED
    flyer: null,    // FOUNDER INPUT NEEDED
  },
  // His printed quotation terms (every D2C quotation, 2022-23): "Lead time:
  // 2-3 weeks upon the approval of the final artwork and mock up."
  leadTimeDaysMin: 10,
  leadTimeDaysMax: 15,
  downPaymentPct: 0.5,    // stated: "50% DP to start, 50% on completion"
  quoteValidDays: 7,
  autoSendIndicative: false,
  hoursText: null,        // FOUNDER INPUT NEEDED (page said 9am-9pm)
};

/** Everything the founder still has to fill in before the Front Desk can
 *  answer those questions itself. Surfaced in the admin UI. */
export function policyGaps(p: ShopPolicy = DEFAULT_POLICY): string[] {
  const gaps: string[] = [];
  for (const [k, v] of Object.entries(p.moq)) if (v == null) gaps.push(`MOQ for ${k}`);
  if (p.leadTimeDaysMin == null || p.leadTimeDaysMax == null) gaps.push('production lead time (working days)');
  if (p.hoursText == null) gaps.push('attended hours to state on the page');
  return gaps;
}
