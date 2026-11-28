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

import { type FrontDeskSession, missingSlots, isQuotable, carriesSpec, standardMaterial, openFollowUps, inHandoff } from './session.js';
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
  /** Second-tier questions this reply put to the client (so they are
   *  marked asked and never repeated). */
  askedFollowUps?: string[];
  /** The client asked for a person. The Worker flags the thread for the
   *  founder and the bot goes quiet on it. */
  needsHuman?: boolean;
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

/** The founder's second-tier intake, in his words. Numbered on after the
 *  price asks; none of them holds up the number. */
const FOLLOW_UP: Record<string, { en: string; tl: string }> = {
  window:   { en: 'With window or without? (If you don\'t say, I\'ll quote the standard, no window.)',
              tl: 'May window po ba o wala? (Kung wala pong sagot, standard na walang window ang iku-quote ko.)' },
  design:   { en: 'Do you already have a design, or do you need one made?',
              tl: 'May design na po ba kayo, o kailangan pa po gawin?' },
  deadline: { en: 'When do you need them?',
              tl: 'Kailan po ninyo kailangan?' },
  material: { en: 'Since you have existing boxes - any preference on the board (e.g. Foldcoate 20)? Otherwise I\'ll use our standard.',
              tl: 'Dahil may existing boxes na po kayo - may gusto po ba kayong kapal ng board (hal. Foldcoate 20)? Kung wala, standard namin ang gagamitin.' },
};

function styleLine(s: FrontDeskSession, tl: boolean): string {
  const product = s.slots.product ?? '';
  if (!product.includes('box')) return '';
  // The construction we echo must be the one his shop actually builds for
  // that family. Cake and pastry boxes are lid-and-base (founder, 2026-09-25);
  // a clamshell is its own thing - one blank, hinge on the long side, front
  // lock (founder, 2026-09-26). Everything else is the tuck-end default and
  // we do not claim a construction the client never mentioned.
  const win = s.slots.window === true ? (tl ? 'may window' : 'with window')
    : s.slots.window === false ? (tl ? 'walang window' : 'no window')
    : (tl ? 'walang window (standard)' : 'no window (standard)');
  if (/clamshell/.test(product)) return tl ? `clamshell (hinge sa long side, front lock), ${win}` : `clamshell (long-side hinge, front lock), ${win}`;
  if (/cake|pastry/.test(product)) return `lid-and-base, ${win}`;
  return win;
}

function greet(s: FrontDeskSession, tl: boolean): string {
  // "Hi — thanks for your message" on the third reply reads like a bot
  // that forgot the first two. Greet once; after that, a short thanks.
  if (s.greeted) return tl ? 'Salamat po!' : 'Thanks!';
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
  // The thread's language wins over the single message's. Only a session
  // that has never been through handleMessage falls back to sniffing.
  const tl = s.language ? s.language === 'tl' : isTaglish(p.raw);
  // The library is passed in, not read from disk - this module runs at
  // the edge. Without it the history band is simply unavailable and the
  // reply falls back to engine-only, which is the safe direction.
  const lib = opts.library ?? null;
  const gaps: string[] = [];

  // ---------- "can I talk to a person?" ----------
  // The one message a script must never answer with more script. Say a
  // human is coming, flag the founder, and step aside.
  if (p.primaryIntent === 'human') {
    return {
      customerText: tl
        ? `Sige po. Ipapasa ko po kayo sa aming team — tao po ang sasagot sa inyo dito sa chat sa lalong madaling panahon. Salamat po sa pasensya.`
        : `Of course. I'm passing you to our team — a real person will reply to you here in this chat as soon as possible. Thanks for your patience.`,
      sendPolicy: 'auto',
      reason: 'client asked for a human — bot hands over and goes quiet on this thread',
      ownerNote: 'CLIENT ASKED FOR A HUMAN. Take over this thread; the Front Desk will stay quiet on it for 24 hours unless a new spec arrives.',
      needsHuman: true,
    };
  }

  // ---------- a human has the thread: stay out of the way ----------
  if (inHandoff(s) && !carriesSpec(p)) {
    return {
      customerText: '',
      sendPolicy: 'auto',
      reason: 'thread is with a human (client asked for one) — nothing sent',
      ownerNote: 'Client wrote again on a thread you took over.',
    };
  }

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
          ? `${greet(s, tl)} Depende po sa dami at sa finishing ang tagal. Ico-confirm ko sa production at sasabihin ko agad sa inyo.${s.slots.quantity == null ? ' Ilan po ang kailangan ninyo at kailan ninyo gustong matanggap?' : ''}`
          : `${greet(s, tl)} Turnaround depends on quantity and finishing. Let me confirm with production and get right back to you.${s.slots.quantity == null ? ' How many pieces do you need, and when do you need them?' : ''}`,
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

  // ---------- already quoted, nothing new: the waiting lane ----------
  // "ok po im waiting" after the acknowledgement must not re-run the
  // engine, repeat the acknowledgement and queue a second identical draft
  // (it did all three on the first live conversation). One short line,
  // no numbers, and the founder's queue is left exactly as it was.
  if (s.quoted && !carriesSpec(p)
      && !['moq', 'leadtime', 'sample'].includes(p.primaryIntent)) {
    // Second-tier answers that arrive after the quote ("need design po",
    // "sa Oct 5") are absorbed already; say so, so they know it landed.
    const noted: string[] = [];
    if (p.needsDesign) noted.push(tl ? 'kailangan ng design' : 'you need a design made');
    else if (p.hasArtwork) noted.push(tl ? 'may design na kayo' : 'you have the design');
    if (p.neededBy) noted.push(tl ? `kailangan sa ${p.neededBy}` : `needed by ${p.neededBy}`);
    const notedLine = noted.length ? (tl ? `Noted po: ${noted.join(', ')}. ` : `Noted: ${noted.join(', ')}. `) : '';
    return {
      customerText: notedLine + (tl
        ? `Sige po. Hinihintay ko lang po ang final na presyo mula sa production at ipapadala ko agad dito.`
        : `Will do. I'm just waiting on the final price from production and I'll send it here the moment I have it.`),
      sendPolicy: 'auto',
      reason: 'client is waiting on a quote already in your queue - held the line, queued nothing new',
      ownerNote: 'Client is waiting on the pending quotation. Nothing new to price.',
    };
  }

  // ---------- the price path ----------
  const missing = missingSlots(s);

  if (!isQuotable(s)) {
    const asks = missing.map((m) => ASK_LABELS[m]).filter(Boolean);
    // The founder's second tier rides in the SAME message, numbered on,
    // so the client answers everything in one go. Nothing here blocks
    // the price; unanswered ones get the standard.
    const follow = openFollowUps(s);
    const all = asks.concat(follow.map((f) => FOLLOW_UP[f]));
    const lines = all.map((a, i) => `${i + 1}) ${tl ? a.tl : a.en}`).join('\n');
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
      askedFollowUps: follow,
    };
  }

  // ---------- full spec: run the real engine ----------
  // Cake boxes get FC 20 (the founder's standard for a box that carries
  // weight); a stated material always wins. First-timers are never asked.
  const material = standardMaterial(s);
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
      // Repeat customer with boxes in hand: the die is on file (review R6).
      newDie: !s.slots.existingBoxes,
      // Construction follows the family (founder 2026-09-26): a clamshell
      // is one hinged blank, ~16x20 for a 6x6x2.5, 2 outs on 43x31 - not
      // a tuck-end carton.
      style: /clamshell/.test(s.slots.product ?? '') ? 'clamshell' : 'style-a',
      // His printed terms: delivery is quoted separately. The engine's
      // default keeps the Lalamove line for the golden case; the Front
      // Desk quote must match the words it sends.
      delivery: false,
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
  const style = styleLine(s, tl);
  const specLine = `${s.slots.product}, ${s.slots.L} x ${s.slots.W} x ${s.slots.H} ${s.slots.unit ?? 'in'}, ${s.slots.quantity!.toLocaleString()} pcs${style ? `, ${style}` : ''}`;
  const incl = ['4-color offset', 'plastic lamination', 'die-cut', 'glued']
    .concat(s.slots.finishes.goldStamping ? ['gold stamping'] : [])
    .concat(s.slots.finishes.emboss ? ['embossing'] : [])
    .join(', ');

  // The instant part: the client hears back within seconds that the spec
  // is complete and a price is coming. This goes out on 'auto'. The price
  // itself rides in the addendum on 'hold' - before this split, a complete
  // opener produced NOTHING the client could see until the founder tapped
  // approve, which is PP-001 reintroduced on the commonest message there is.
  // Anything from the second tier still unanswered is asked NOW, while the
  // price is being worked out - design and deadline above all (the founder
  // always asks both), and material only for a repeat customer.
  const follow = openFollowUps(s, { insist: true });
  const followLines = follow.length
    ? '\n\n' + (tl ? 'Habang kinukuwenta, pakisagot na rin po:' : 'While I work that out, could you also tell me:') + '\n'
      + follow.map((f, i) => `${i + 1}) ${tl ? FOLLOW_UP[f].tl : FOLLOW_UP[f].en}`).join('\n')
    : '';
  const ack = tl
    ? `${greet(s, tl)} Kumpleto na po ang details: ${specLine}. Kinukuwenta ko na po ang eksaktong presyo at ipapadala ko dito sa chat.${followLines}`
    : `${greet(s, tl)} I have everything I need: ${specLine}. Working out your exact price now — I'll send it here in this chat.${followLines}`;

  // Print-and-finish options come AFTER the base price, per the founder:
  // a client sees the standard number first, then what the upgrades are.
  const options = tl
    ? `\n\nStandard po ito: 4-color print, gloss lamination. Kung gusto ninyo ng matte, spot UV, foil o emboss, sabihin lang po at i-aadjust ko ang presyo.`
    : `\n\nThat's the standard: 4-color print, gloss lamination. If you'd like matte, spot UV, foil or embossing, just say so and I'll adjust the price.`;
  // A window is premium (extra process + plastic window material). There is
  // no window rate in the rate book yet, so the number above is the base;
  // the founder adds the window before approving. Honest on both sides.
  const windowNote = s.slots.window === true
    ? (tl ? `\n\nMay window po ang box na ito — premium po ito at isasama ko ang window sa final na presyo.`
          : `\n\nThis box has a window — that's a premium option and I'll include it in the final price.`)
    : '';

  // Terms are his printed ones (every D2C quotation): delivery NOT
  // included, +/-10% over/underrun, 7-day validity, 50/50, lead time from
  // approval of final artwork and mock-up.
  const lead = pol.leadTimeDaysMin != null && pol.leadTimeDaysMax != null
    ? (tl ? ` Gawa: ${pol.leadTimeDaysMin}–${pol.leadTimeDaysMax} working days mula sa approval ng final artwork at mock-up.`
          : ` Lead time: ${pol.leadTimeDaysMin}–${pol.leadTimeDaysMax} working days from approval of final artwork and mock-up.`)
    : '';
  const quotationText = tl
    ? `Narito po ang quotation:\n\n${specLine}\n${material}${materialAssumed ? ' (mungkahi namin)' : ''} — ${incl}\n\n   ${PESO(q.quotePerPc)} kada piraso\n   ${PESO0(total)} kabuuan\n\nHindi pa po kasama ang delivery. Valid ${pol.quoteValidDays} araw. ${Math.round(dp * 100)}% DP para magsimula, ${Math.round((1 - dp) * 100)}% bago i-release. ±10% over/underrun po ang normal sa production.${lead}${windowNote}${options}\n\nGusto niyo po bang ituloy?`
    : `Here's your quotation:\n\n${specLine}\n${material}${materialAssumed ? ' (our suggestion)' : ''} — ${incl}\n\n   ${PESO(q.quotePerPc)} per piece\n   ${PESO0(total)} total\n\nDelivery not included. Valid ${pol.quoteValidDays} days. ${Math.round(dp * 100)}% down payment to start, ${Math.round((1 - dp) * 100)}% before release. ±10% over/underrun is normal in production.${lead}${windowNote}${options}\n\nWould you like to proceed?`;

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
  if (s.slots.window === true) noteLines.push('WINDOW requested — NO window rate in the rate book. Add the window lamination + process before approving; the number above is the base.');
  noteLines.push(`DESIGN ${s.slots.hasArtwork ? 'client has artwork' : s.slots.needsDesign ? 'NEEDS A LAYOUT (quote design separately)' : 'not answered yet'}`);
  noteLines.push(`WHEN   ${s.slots.neededBy ?? 'not answered yet'}`);
  if (s.slots.existingBoxes) noteLines.push('REPEAT client has existing boxes' + (s.slots.material ? ` — wants ${s.slots.material}` : ' — material preference asked'));
  if (q.staleRateWarnings.length) noteLines.push(`STALE  ${q.staleRateWarnings.join('; ')}`);
  if (q.mode === 'auto-estimate') noteLines.push('WARN   layout was estimated, not ganged by you — check the outs before sending.');

  s.quoted = true;
  return {
    customerText: ack,
    sendPolicy: 'auto',
    reason: 'spec complete — acknowledged instantly; the price itself waits in the addendum',
    ownerNote: noteLines.join('\n'),
    quote: q,
    askedFollowUps: follow,
    addendum: {
      text: quotationText,
      sendPolicy: 'hold',
      reason: 'firm price — always waits for your approval while the engine is unverified',
    },
  };
}
