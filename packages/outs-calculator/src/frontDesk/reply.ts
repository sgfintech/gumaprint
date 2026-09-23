// Reply composer. Two audiences per inbound message:
//   customerText - what the client sees
//   ownerNote    - what the founder sees in the approval queue
//
// Send policy is the safety rail (see policy.ts):
//   auto   - no numbers, no commitments. Sent instantly. This alone kills
//            most of PP-001: the lead stops dying in silence.
//   review - an indicative band from the 121-job history.
//   hold   - a firm engine quote. Never auto-sent while the engine is
//            UNVERIFIED under docs/ENGINE-VALIDATION-PLAN.md.

import { type FrontDeskSession, missingSlots, isQuotable } from './session.js';
import type { ParsedInquiry } from './parse.js';
import { DEFAULT_POLICY, type ShopPolicy, type SendPolicy } from './policy.js';
import { quoteJob, type QuoteResult } from '../quote.js';
import { findSimilar, anomalyCheck, jobPricePerPc, type Library } from '../library.js';
import type { RateBook } from '../rateBook.js';

export interface FrontDeskReply {
  customerText: string;
  sendPolicy: SendPolicy;
  reason: string;             // why it is auto / review / hold
  ownerNote?: string;         // the approval-queue briefing
  /** A second, optional message that carries numbers. Split off on
   *  purpose: the intake reply must go out INSTANTLY (that is the whole
   *  point of PP-001) and must never be held hostage by a price the
   *  founder has not approved. */
  addendum?: { text: string; sendPolicy: SendPolicy; reason: string };
  quote?: QuoteResult;
  needsFounderInput?: string[]; // policy gaps this message ran into
}

const PESO = (n: number) => '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PESO0 = (n: number) => '₱' + n.toLocaleString('en-PH', { maximumFractionDigits: 0 });

/** Filipino / Taglish markers - reply in the language the client opened in. */
const TL = /\b(po|opo|magkano|mgkano|presyo|ilan|meron|pwede|salamat|kayo|ninyo|niyo|ba|yung|ang|ng|sana|kailangan|gusto|kahon|sukat|pabili|pahingi)\b/;
export const isTaglish = (text: string): boolean => TL.test(text.toLowerCase());

const ASK_LABELS: Record<string, { en: string; tl: string }> = {
  product: { en: 'What are we making — box, sticker, flyer, or something else?',
             tl: 'Anong klaseng print po — box, sticker, flyer, o iba?' },
  size:    { en: 'Size, L x W x H (e.g. 4 x 4.2 x 5 inches)',
             tl: 'Sukat po, L x W x H (hal. 4 x 4.2 x 5 inches)' },
  quantity:{ en: 'How many pieces (e.g. 1,000 pcs)',
             tl: 'Ilang piraso po (hal. 1,000 pcs)' },
};

function greet(s: FrontDeskSession, tl: boolean): string {
  const name = s.clientName ? ` ${s.clientName.split(' ')[0]}` : '';
  return tl ? `Hi${name}! Salamat sa message.` : `Hi${name} — thanks for your message.`;
}

/** The indicative band from real jobs, phrased as history, not as a quote. */
function indicativeBand(lib: Library, keyword: string, qty?: number): string | null {
  const sims = findSimilar(lib, keyword, qty, 12);
  const prices = sims.map(jobPricePerPc).filter((p): p is number => p != null);
  if (prices.length < 3) return null;
  return `${PESO(Math.min(...prices))}–${PESO(Math.max(...prices))}`;
}

export interface ComposeOptions {
  policy?: ShopPolicy;
  rates?: RateBook;
  library?: Library;
}

export function compose(
  s: FrontDeskSession,
  p: ParsedInquiry,
  opts: ComposeOptions = {},
): FrontDeskReply {
  const pol = opts.policy ?? DEFAULT_POLICY;
  const tl = isTaglish(p.raw);
  // The library is passed in, not read from disk - this module runs at
  // the edge. Without it the history band is simply unavailable and the
  // reply falls back to engine-only, which is the safe direction.
  const lib = opts.library ?? null;
  const gaps: string[] = [];

  // ---------- questions we must NOT answer from thin air ----------
  if (p.primaryIntent === 'moq') {
    const key = (s.slots.product ?? '').includes('sticker') ? 'sticker'
      : (s.slots.product ?? '').includes('flyer') ? 'flyer' : 'box';
    const moq = pol.moq[key];
    if (moq == null) {
      gaps.push(`MOQ for ${key}`);
      return {
        customerText: tl
          ? `${greet(s, tl)} Ico-confirm ko lang po ang minimum order para sa ganitong item at babalikan ko kayo agad. Habang naghihintay — anong sukat (L x W x H) at ilan po ang kailangan ninyo?`
          : `${greet(s, tl)} Let me confirm the minimum order for this item and come right back to you. In the meantime — what size (L x W x H) and how many pieces do you need?`,
        sendPolicy: 'auto',
        reason: 'MOQ is not set in the shop policy; the assistant asked instead of guessing',
        ownerNote: `MOQ asked for "${key}" and we have none on file. Set it in the console so the Front Desk can answer this itself.`,
        needsFounderInput: gaps,
      };
    }
    return {
      customerText: tl
        ? `${greet(s, tl)} Ang minimum order po para dito ay ${moq.toLocaleString()} pcs. Ano pong sukat (L x W x H) at ilan ang balak ninyo?`
        : `${greet(s, tl)} Minimum order for this is ${moq.toLocaleString()} pcs. What size (L x W x H) and quantity are you looking at?`,
      sendPolicy: 'auto',
      reason: 'stated MOQ comes from the shop policy the founder set',
    };
  }

  if (p.primaryIntent === 'leadtime') {
    if (pol.leadTimeDaysMin == null || pol.leadTimeDaysMax == null) {
      gaps.push('production lead time (working days)');
      return {
        customerText: tl
          ? `${greet(s, tl)} Depende po sa dami at sa finishing ang tagal. Ico-confirm ko sa production at sasabihin ko agad sa inyo. Ilan po ang kailangan ninyo at kailan ninyo gustong matanggap?`
          : `${greet(s, tl)} Turnaround depends on quantity and finishing. Let me confirm with production and get right back to you. How many pieces do you need, and when do you need them?`,
        sendPolicy: 'auto',
        reason: 'lead time is not set in the shop policy; the assistant did not invent one',
        ownerNote: 'Client asked lead time and we have no band on file. Set it in the console.',
        needsFounderInput: gaps,
      };
    }
    return {
      customerText: tl
        ? `${greet(s, tl)} Karaniwan po ${pol.leadTimeDaysMin}–${pol.leadTimeDaysMax} working days mula sa approved artwork at ${Math.round((pol.downPaymentPct ?? 0.5) * 100)}% DP. Ilan po ang kailangan ninyo?`
        : `${greet(s, tl)} Usually ${pol.leadTimeDaysMin}–${pol.leadTimeDaysMax} working days from approved artwork and ${Math.round((pol.downPaymentPct ?? 0.5) * 100)}% down payment. How many pieces do you need?`,
      sendPolicy: 'auto',
      reason: 'stated lead time comes from the shop policy the founder set',
    };
  }

  if (p.primaryIntent === 'sample') {
    return {
      customerText: tl
        ? `${greet(s, tl)} Opo, makakapagpakita po kami ng sample ng ganyang packaging. Para po matulungan ko kayo nang tama — anong laman ng box, anong sukat (L x W x H), at ilan po ang kailangan?`
        : `${greet(s, tl)} Yes — we can show you samples of that kind of packaging. So I point you at the right one: what goes inside, what size (L x W x H), and how many pieces do you need?`,
      sendPolicy: 'auto',
      reason: 'sample handling: no price, no commitment',
      ownerNote: 'Sample request — needs a photo from your shelf or a past job. Worth a personal reply.',
    };
  }

  // ---------- the price path ----------
  const missing = missingSlots(s);

  if (!isQuotable(s)) {
    const asks = missing.map((m) => ASK_LABELS[m]).filter(Boolean);
    const lines = asks.map((a, i) => `${i + 1}) ${tl ? a.tl : a.en}`).join('\n');
    const known: string[] = [];
    if (s.slots.product) known.push(s.slots.product);
    if (s.slots.L != null && s.slots.W != null && s.slots.H != null) {
      known.push(`${s.slots.L} x ${s.slots.W} x ${s.slots.H} ${s.slots.unit ?? 'in'}`);
    }
    if (s.slots.quantity != null) known.push(`${s.slots.quantity.toLocaleString()} pcs`);

    const head = greet(s, tl);
    const gotIt = known.length
      ? (tl ? `\n\nNakuha ko na po: ${known.join(', ')}.` : `\n\nGot so far: ${known.join(', ')}.`)
      : '';
    const body = tl
      ? `${gotIt}\n\nPara po makapag-quote agad ako, ito na lang ang kailangan ko:\n${lines}\n\nPag na-send niyo po yan, may presyo na kayo in minutes.`
      : `${gotIt}\n\nSo I can price it right away, I just need:\n${lines}\n\nSend those over and you'll have a price in minutes.`;

    // Secondary asks riding along with the price question. Acknowledge
    // them without a number when we do not have one on file.
    let side = '';
    if (p.intents.includes('moq')) {
      const key = (s.slots.product ?? '').includes('sticker') ? 'sticker'
        : (s.slots.product ?? '').includes('flyer') ? 'flyer' : 'box';
      const moq = pol.moq[key];
      if (moq == null) {
        gaps.push(`MOQ for ${key}`);
        side += tl ? `\n\nIco-confirm ko rin po ang minimum order at isasama ko sa quotation.`
                   : `\n\nI'll confirm the minimum order and include it with the quotation.`;
      } else {
        side += tl ? `\n\nAng minimum order po dito ay ${moq.toLocaleString()} pcs.`
                   : `\n\nMinimum order here is ${moq.toLocaleString()} pcs.`;
      }
    }
    if (p.intents.includes('leadtime')) {
      if (pol.leadTimeDaysMin == null || pol.leadTimeDaysMax == null) {
        gaps.push('production lead time (working days)');
        side += tl ? `\n\nIsasama ko rin po ang eksaktong schedule ng gawa.`
                   : `\n\nI'll include the exact production schedule as well.`;
      } else {
        side += tl ? `\n\nKaraniwan po ${pol.leadTimeDaysMin}–${pol.leadTimeDaysMax} working days ang gawa.`
                   : `\n\nProduction usually runs ${pol.leadTimeDaysMin}–${pol.leadTimeDaysMax} working days.`;
      }
    }

    // The band is a NUMBER, so it never rides on the instant reply unless
    // the founder has explicitly turned that on.
    let addendum: FrontDeskReply['addendum'];
    let bandText = '';
    if (lib && s.slots.product) {
      const band = indicativeBand(lib, s.slots.product, s.slots.quantity);
      if (band) {
        bandText = tl
          ? `Para po sa idea habang hinihintay ang eksaktong presyo: ang mga naging ${s.slots.product} namin ay nasa ${band} kada piraso, depende sa sukat at dami.`
          : `For reference while we work out the exact price: past ${s.slots.product} jobs of ours ran ${band} per piece, depending on size and quantity.`;
        if (!pol.autoSendIndicative) {
          addendum = { text: bandText, sendPolicy: 'review',
            reason: 'indicative band from past jobs — held until you turn on auto-send for bands' };
        }
      }
    }
    const inlineBand = pol.autoSendIndicative && bandText ? `\n\n(${bandText})` : '';

    return {
      customerText: head + body + side + inlineBand,
      sendPolicy: 'auto',
      reason: 'intake questions only — no firm price, safe to send instantly',
      ownerNote: `Intake in progress. Have: ${known.join(', ') || 'nothing yet'}. Missing: ${missing.join(', ')}.`
        + (gaps.length ? `\nNEEDS YOU: ${gaps.join('; ')}` : ''),
      addendum,
      needsFounderInput: gaps.length ? gaps : undefined,
    };
  }

  // ---------- full spec: run the real engine ----------
  const material = s.slots.material ?? 'Foldcoate 18 sand';
  const materialAssumed = !s.slots.material;
  let q: QuoteResult;
  try {
    q = quoteJob({
      spec: { L: s.slots.L!, W: s.slots.W!, H: s.slots.H!, unit: s.slots.unit ?? 'in' },
      quantity: s.slots.quantity!,
      material,
      goldStamping: s.slots.finishes.goldStamping,
      emboss: s.slots.finishes.emboss,
      gluing: s.slots.finishes.gluing ?? true,
      newDie: true,
      rates: opts.rates,
    });
  } catch (e) {
    return {
      customerText: tl
        ? `${greet(s, tl)} Nakuha ko na po ang details. Ipapa-check ko lang sa production ang sukat na ito at ibabalik ko agad ang presyo.`
        : `${greet(s, tl)} I have your details. Let me run this size past production and come back with the price shortly.`,
      sendPolicy: 'auto',
      reason: 'the engine could not lay this spec out; handed to the founder rather than guessing',
      ownerNote: `ENGINE ERROR on ${s.slots.L}x${s.slots.W}x${s.slots.H}: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  const total = q.quotePerPc * s.slots.quantity!;
  const dp = pol.downPaymentPct ?? 0.5;
  const specLine = `${s.slots.product}, ${s.slots.L} x ${s.slots.W} x ${s.slots.H} ${s.slots.unit ?? 'in'}, ${s.slots.quantity!.toLocaleString()} pcs`;
  const incl = ['4-color offset', 'plastic lamination', 'die-cut', 'glued']
    .concat(s.slots.finishes.goldStamping ? ['gold stamping'] : [])
    .concat(s.slots.finishes.emboss ? ['embossing'] : [])
    .join(', ');

  const customerText = tl
    ? `${greet(s, tl)} Narito po ang quotation:\n\n${specLine}\n${material}${materialAssumed ? ' (mungkahi namin)' : ''} — ${incl}\n\n   ${PESO(q.quotePerPc)} kada piraso\n   ${PESO0(total)} kabuuan\n\nKasama na po ang delivery. Valid ${pol.quoteValidDays} araw. ${Math.round(dp * 100)}% DP para magsimula, ${Math.round((1 - dp) * 100)}% pagkatapos.\n\nGusto niyo po bang ituloy?`
    : `${greet(s, tl)} Here's your quotation:\n\n${specLine}\n${material}${materialAssumed ? ' (our suggestion)' : ''} — ${incl}\n\n   ${PESO(q.quotePerPc)} per piece\n   ${PESO0(total)} total\n\nDelivery included. Valid ${pol.quoteValidDays} days. ${Math.round(dp * 100)}% down payment to start, ${Math.round((1 - dp) * 100)}% on completion.\n\nWould you like to proceed?`;

  // ---- the founder's briefing ----
  let band = null;
  const sizeStr = `${s.slots.L}x${s.slots.W}x${s.slots.H}`;
  try { if (lib) band = anomalyCheck(lib, s.slots.product ?? 'box', s.slots.quantity!, q.quotePerPc, sizeStr); } catch { /* optional */ }
  const noteLines = [
    `SPEC   ${specLine}`,
    `LAYOUT ${q.mode === 'auto-estimate' ? 'AUTO-ESTIMATE (not your gang-up)' : 'faithful'} — blank ${q.blank.widthIn.toFixed(2)}x${q.blank.heightIn.toFixed(2)}, bed ${q.bed.width}x${q.bed.length}, ${q.upsPerRunning} outs`,
    `PAPER  ${q.largeSheetsToBuy} large sheets (${q.runningsPerLarge}/43x31 — ${q.bedPattern}), ${material}${materialAssumed ? ' [ASSUMED]' : ''}`,
    `COST   ${PESO(q.totalCost)} total, ${PESO(q.unitCost)} per pc  ->  quote ${PESO(q.quotePerPc)} (x${1 + 0.5})`,
    ...q.lines.map((l) => `       ${l.name.padEnd(18)} ${PESO(l.amount).padStart(12)}  ${l.detail}`),
  ];
  if (band && band.verdict !== 'no-data') {
    noteLines.push(`BAND   ${band.verdict.toUpperCase()} vs ${band.comparables} past job(s) (${PESO(band.minPricePerPc)}–${PESO(band.maxPricePerPc)}) — ${band.note ?? band.basis}`);
    if (band.verdict !== 'in-band' && band.basis === 'exact-size') {
      noteLines.push('WARN   you have priced THIS EXACT SIZE before and the engine disagrees. Do not send without checking.');
    }
  }
  if (q.staleRateWarnings.length) noteLines.push(`STALE  ${q.staleRateWarnings.join('; ')}`);
  if (q.mode === 'auto-estimate') noteLines.push('WARN   layout was estimated, not ganged by you — check the outs before sending.');

  return {
    customerText,
    sendPolicy: 'hold',
    reason: 'firm price — always waits for your approval while the engine is unverified',
    ownerNote: noteLines.join('\n'),
    quote: q,
  };
}
