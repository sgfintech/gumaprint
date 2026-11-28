import { describe, it, expect } from 'vitest';
import { handleMessage, newSession, parseInquiry, policyGaps, DEFAULT_POLICY } from '../src/frontDesk/index.js';
import { loadLibrary } from '../src/libraryFs.js';
import { DEFAULT_RATE_BOOK } from '../src/rateBook.js';

// Hermetic: never let the founder's live admin store move these numbers.
// The brain takes the library as an argument now (it runs at the edge),
// so the test supplies it rather than leaning on a disk read.
const O = { rates: DEFAULT_RATE_BOOK, library: loadLibrary() };

describe('parser: the founder\'s real inbox openers', () => {
  it('"Hi hm packaging?" - a greeting AND a price question with nothing else', () => {
    const p = parseInquiry('Hi hm packaging?');
    expect(p.intents).toContain('greeting');
    expect(p.primaryIntent).toBe('price');
    expect(p.product).toBe('packaging box');
    expect(p.quantity).toBeUndefined();
  });

  it('reads a whole job out of six characters of Taglish', () => {
    const p = parseInquiry('magkano po ang cake box 10x10x5, 1000pcs?');
    expect(p.primaryIntent).toBe('price');
    expect(p.product).toBe('cake box');
    expect([p.L, p.W, p.H]).toEqual([10, 10, 5]);
    expect(p.quantity).toBe(1000);     // NOT 10 - dims are consumed first
    expect(p.unit).toBe('in');
    expect(p.unitStated).toBe(false);  // assumed, and the reply says so
  });

  it('honours labelled dimensions in his own intake order', () => {
    const p = parseInquiry('L=4, W=4.2, H:5 inches');
    expect([p.L, p.W, p.H]).toEqual([4, 4.2, 5]);
    expect(p.unit).toBe('in');
    expect(p.unitStated).toBe(true);
  });

  it('reads cm when the client says cm', () => {
    const p = parseInquiry('box 12 x 8 x 20 cm, 500 pieces');
    expect(p.unit).toBe('cm');
    expect(p.unitStated).toBe(true);
    expect(p.quantity).toBe(500);
  });

  it('reads shorthand quantities: 5k, 2M', () => {
    expect(parseInquiry('perfume box 2x2x4, 5k').quantity).toBe(5000);
    expect(parseInquiry('need 2M pcs boxes 4x4x5').quantity).toBe(2_000_000);
  });

  it('picks up finishing and artwork mentions', () => {
    const p = parseInquiry('cosmetics box with gold foil and matte lamination, design attached');
    expect(p.product).toBe('cosmetics box');
    expect(p.finishes.goldStamping).toBe(true);
    expect(p.finishes.lamination).toBe(true);
    expect(p.hasArtwork).toBe(true);
  });

  it('separates MOQ, lead-time and sample questions from price', () => {
    expect(parseInquiry('please provide MOQ details').primaryIntent).toBe('moq');
    expect(parseInquiry('gaano katagal po gawin?').primaryIntent).toBe('leadtime');
    expect(parseInquiry('may sample po ba kayo ng box na may transparent front?').primaryIntent).toBe('sample');
  });
});

describe('the safety rail: what may be sent without the founder', () => {
  it('NEVER auto-sends a firm price - but the client is never left in silence either', () => {
    const s = newSession('t1');
    const r = handleMessage(s, 'magkano ang cake box 10x10x5, 1000pcs?', O);
    expect(r.reply.quote).toBeDefined();
    // the instant part carries no number and goes out immediately
    expect(r.reply.sendPolicy).toBe('auto');
    expect(r.reply.customerText).not.toMatch(/₱/);
    expect(r.reply.customerText).toMatch(/10 x 10 x 5/);
    // the price rides behind it and waits for the founder
    expect(r.reply.addendum?.sendPolicy).toBe('hold');
    expect(r.reply.addendum?.text).toMatch(/₱/);
  });

  it('auto-sends intake questions - the part that actually stops the bleeding', () => {
    const s = newSession('t2');
    const r = handleMessage(s, 'Hi, I need boxes for my soap', O);
    expect(r.reply.quote).toBeUndefined();
    expect(r.reply.sendPolicy).toBe('auto');
    expect(r.reply.customerText).not.toMatch(/₱/);
    // the history band exists, but it rides in a separate held message so
    // the instant reply is never stuck behind an approval
    expect(r.reply.addendum?.sendPolicy).toBe('review');
    expect(r.reply.addendum?.text).toMatch(/₱/);
  });

  it('refuses to invent an MOQ it was never given', () => {
    const s = newSession('t3');
    // A real opener from his inbox asks BOTH: MOQ and a quotation. It
    // goes down the price lane, but the MOQ ask must still be honoured
    // and must not be answered with an invented number.
    const r = handleMessage(s, 'please provide MOQ details and quotation for this design', O);
    expect(r.reply.sendPolicy).toBe('auto');
    expect(r.reply.needsFounderInput).toContain('MOQ for box');
    expect(r.reply.customerText).toMatch(/minimum order/i);
    // it promises to confirm; it does not STATE a minimum it never had
    expect(r.reply.customerText).toMatch(/confirm the minimum order/i);
    expect(r.reply.customerText).not.toMatch(/minimum order (is|here is)/i);

    // asked on its own, it takes the dedicated MOQ lane
    const only = handleMessage(newSession('t3b'), 'MOQ po?', O);
    expect(only.parsed.primaryIntent).toBe('moq');
    expect(only.reply.needsFounderInput).toContain('MOQ for box');
  });

  it('refuses to invent a lead time, but states one once it is set', () => {
    // With the lead time blanked out, the assistant defers rather than guesses
    const blank = { ...O, policy: { ...DEFAULT_POLICY, leadTimeDaysMin: null, leadTimeDaysMax: null } };
    const bare = handleMessage(newSession('t4'), 'how long po ang gawa?', blank);
    expect(bare.reply.needsFounderInput).toContain('production lead time (working days)');

    const set = handleMessage(newSession('t5'), 'how long po ang gawa?', {
      ...O, policy: { ...DEFAULT_POLICY, leadTimeDaysMin: 7, leadTimeDaysMax: 14 },
    });
    expect(set.reply.customerText).toContain('7');
    expect(set.reply.customerText).toContain('14');
    expect(set.reply.sendPolicy).toBe('auto');
  });

  it('lists exactly what the founder still has to tell it', () => {
    const gaps = policyGaps();
    expect(gaps).toContain('MOQ for box');
    // Lead time is on file since 2026-09-25 (his printed 2-3 weeks -> 10-15
    // working days), so it is no longer a gap.
    expect(gaps).not.toContain('production lead time (working days)');
  });
});

describe('slot filling: one intake, not twenty questions', () => {
  it('accumulates the spec across three short messages, then quotes', () => {
    const s = newSession('t6', 'Maria Santos');

    const a = handleMessage(s, 'hi po, pa quote naman ng cake box', O);
    expect(a.reply.quote).toBeUndefined();
    expect(a.reply.customerText.toLowerCase()).toContain('sukat');

    const b = handleMessage(s, '10 x 10 x 5 inches', O);
    expect(b.reply.quote).toBeUndefined();
    expect(b.session.slots.L).toBe(10);

    const c = handleMessage(s, '1000 pcs', O);
    expect(c.reply.quote).toBeDefined();
    expect(c.session.slots.quantity).toBe(1000);
    expect(c.reply.sendPolicy).toBe('auto');
    expect(c.reply.customerText).not.toMatch(/₱/);
    expect(c.reply.addendum?.sendPolicy).toBe('hold');
    expect(c.reply.addendum?.text).toMatch(/₱/);
  });

  it('keeps the language the thread opened in (first live conversation, 2026-09-25)', () => {
    const s = newSession('t6b');
    const a = handleMessage(s, 'hi po, magkano ang cake box?', O);
    expect(a.reply.customerText).toMatch(/Salamat/);
    // a bare spec has no Filipino markers - it must NOT flip the thread to English
    const b = handleMessage(s, 'L: 6 W: 4 H: 2.5 inches', O);
    expect(s.language).toBe('tl');
    expect(b.reply.customerText).toMatch(/Nakuha ko na po/);
    expect(b.reply.customerText).not.toMatch(/thanks for your message/i);
    const c = handleMessage(s, '2000 pcs', O);
    expect(c.reply.customerText).toMatch(/Kumpleto na po/);
    expect(c.reply.addendum?.text).toMatch(/Narito po ang quotation/);
  });

  it('echoes the construction the shop builds for THAT family - a clamshell is not lid-and-base (live, 2026-09-26)', () => {
    const s = newSession('t6c');
    const r = handleMessage(s, 'clamshell box 6.3x6.2x2.25 2000 pcs', O);
    expect(r.reply.customerText).toMatch(/clamshell/);
    expect(r.reply.customerText).not.toMatch(/lid-and-base/);
    const c = handleMessage(newSession('t6d'), 'cake box 10x10x5 1000 pcs', O);
    expect(c.reply.customerText).toMatch(/lid-and-base/);
    const p = handleMessage(newSession('t6e'), 'perfume box 3x3x8 5000 pcs', O);
    expect(p.reply.customerText).not.toMatch(/lid-and-base|clamshell/);
  });

  it('"ok po im waiting" after a quote holds the line and queues nothing new', () => {
    const s = newSession('t6d');
    const a = handleMessage(s, 'magkano po ang cake box 10x10x5, 1000pcs?', O);
    expect(a.reply.addendum?.sendPolicy).toBe('hold');
    expect(s.quoted).toBe(true);
    const b = handleMessage(s, 'ok po im waiting', O);
    expect(b.reply.sendPolicy).toBe('auto');
    expect(b.reply.addendum).toBeUndefined();      // no second draft
    expect(b.reply.quote).toBeUndefined();
    expect(b.reply.customerText).toMatch(/Hinihintay ko lang po/);
    expect(b.reply.customerText).not.toMatch(/Kumpleto na po/);
    // a revision IS new information and gets quoted again
    const c = handleMessage(s, '2000 pcs na lang po', O);
    expect(c.reply.quote).toBeDefined();
    expect(c.session.slots.quantity).toBe(2000);
    expect(c.reply.addendum?.sendPolicy).toBe('hold');
  });

  it('greets once, then stops re-introducing itself', () => {
    const s = newSession('t6c');
    const a = handleMessage(s, 'I need boxes for my soap', O);
    expect(a.reply.customerText).toMatch(/^Hi — thanks for your message/);
    const b = handleMessage(s, '3 x 3 x 1 inches', O);
    expect(b.reply.customerText).toMatch(/^Thanks!/);
    expect(b.reply.customerText).not.toMatch(/thanks for your message/);
  });

  it('a later message never erases a slot already given', () => {
    const s = newSession('t7');
    handleMessage(s, 'cake box 10x10x5, 1000pcs', O);
    handleMessage(s, 'salamat po', O);
    expect(s.slots.L).toBe(10);
    expect(s.slots.quantity).toBe(1000);
  });
});

describe('the reply itself', () => {
  const s = newSession('t8', 'Maria Santos');
  const r = handleMessage(s, 'magkano po ang cake box 10x10x5, 1000pcs?', O);

  it('answers Taglish in Taglish and greets by first name', () => {
    expect(r.reply.customerText).toContain('Hi Maria');
    expect(r.reply.customerText).toContain('po');
  });

  it('answers English in English', () => {
    const e = handleMessage(newSession('t9'), 'How much for 1000 pcs cake box 10x10x5?', O);
    expect(e.reply.customerText).not.toMatch(/\bpo\b/);
    expect(e.reply.addendum?.text).toContain('per piece');
  });

  it('states the payment terms the founder actually uses', () => {
    expect(r.reply.addendum?.text).toContain('50%');
  });

  it('briefs the founder with cost lines, the history band and stale rates', () => {
    const note = r.reply.ownerNote!;
    expect(note).toContain('SPEC');
    expect(note).toContain('PAPER');
    expect(note).toContain('Paper');            // a cost line
    expect(note).toContain('BAND');
    expect(note).toContain('STALE');            // Foldcoate 18 is a 2023 rate
    expect(note).toContain('AUTO-ESTIMATE');    // layout was not his gang-up
  });

  it('flags the assumed stock rather than pretending the client chose it', () => {
    // a cake box carries weight: the founder's standard is FC 20, not 18
    expect(r.reply.addendum?.text).toContain('Foldcoate 20 sand');
    expect(r.reply.addendum?.text).toContain('mungkahi namin');
    expect(r.reply.ownerNote).toContain('[ASSUMED]');
  });

  it('states his printed terms: delivery not included, +/-10% overrun, lead time after artwork', () => {
    const t = r.reply.addendum!.text;
    expect(t).toMatch(/Hindi pa po kasama ang delivery/);
    expect(t).toMatch(/±10%/);
    expect(t).toMatch(/10–15 working days/);
    expect(r.reply.quote!.lines.map((l) => l.name)).not.toContain('Delivery (LALAMOVE)');
  });

  it('a repeat customer with existing boxes is not charged a new blade', () => {
    const rep = handleMessage(newSession('t8b'), 'magkano po ang cake box 10x10x5, 1000pcs? same as before, may existing boxes ako', O);
    expect(rep.reply.quote!.lines.map((l) => l.name)).not.toContain('Blade (new die)');
  });

  it('offers print-and-finish upgrades AFTER the base price, never before', () => {
    const t = r.reply.addendum!.text;
    expect(t.indexOf('kada piraso')).toBeLessThan(t.indexOf('spot UV'));
    expect(r.reply.customerText).not.toMatch(/spot UV|matte|foil/);
  });
});

describe('the founder\'s second-tier intake (2026-09-25)', () => {
  it('asks window, design and deadline alongside the price asks, in one message', () => {
    const s = newSession('u1');
    const r = handleMessage(s, 'hi po, magkano ang cake box?', O);
    const t = r.reply.customerText;
    expect(t).toMatch(/Sukat po/);
    expect(t).toMatch(/window/);
    expect(t).toMatch(/design/);
    expect(t).toMatch(/Kailan po/);
    // asked once - the next intake reply must not repeat them
    expect(s.asked).toEqual(expect.arrayContaining(['window', 'design', 'deadline']));
    const r2 = handleMessage(s, '10x10x5 po', O);
    expect(r2.reply.customerText).not.toMatch(/window/);
    expect(r2.reply.customerText).not.toMatch(/Kailan po/);
    // ...except design and deadline, which the founder always asks: the
    // acknowledgement puts them once more if they were skipped
    const r3 = handleMessage(s, '1000 pcs', O);
    expect(r3.reply.customerText).toMatch(/Kumpleto na po/);
    expect(r3.reply.customerText).toMatch(/design/);
    expect(r3.reply.customerText).toMatch(/Kailan po/);
    expect(r3.reply.customerText).not.toMatch(/window po ba/);   // standard applies, not re-asked
  });

  it('reads "walang window" as NO window, and "may window" as with', () => {
    expect(parseInquiry('cake box walang window po').window).toBe(false);
    expect(parseInquiry('with window po').window).toBe(true);
    expect(parseInquiry('cake box 10x10x5').window).toBeUndefined();
  });

  it('quotes the standard (no window) when unanswered, and says so', () => {
    const r = handleMessage(newSession('u2'), 'magkano po ang cake box 10x10x5, 1000pcs?', O);
    expect(r.reply.customerText).toMatch(/walang window \(standard\)/);
    expect(r.reply.ownerNote).not.toContain('WINDOW requested');
  });

  it('treats a window as premium and tells the founder there is no rate for it yet', () => {
    const r = handleMessage(newSession('u3'), 'magkano po ang cake box 10x10x5 with window, 1000pcs?', O);
    expect(r.reply.customerText).toMatch(/may window/);
    expect(r.reply.addendum?.text).toMatch(/premium/);
    expect(r.reply.ownerNote).toContain('WINDOW requested');
  });

  it('"need design" means they have none; "attached design" means they do', () => {
    expect(parseInquiry('need design po').needsDesign).toBe(true);
    expect(parseInquiry('need design po').hasArtwork).toBe(false);
    expect(parseInquiry('attached po ang design').hasArtwork).toBe(true);
    expect(parseInquiry('attached po ang design').needsDesign).toBeUndefined();
  });

  it('keeps the deadline verbatim for the founder and never for the engine', () => {
    expect(parseInquiry('need it by Oct 5 po').neededBy).toBe('Oct 5 po');
    expect(parseInquiry('rush po').neededBy).toBe('ASAP');
    expect(parseInquiry('cake box 10x10x5').neededBy).toBeUndefined();
  });

  it('asks material only of a repeat customer with existing boxes', () => {
    const first = handleMessage(newSession('u4'), 'magkano po ang cake box?', O);
    expect(first.reply.customerText).not.toMatch(/Foldcoate/);
    const repeat = handleMessage(newSession('u5'), 'magkano po ang cake box, same as before, may existing boxes ako', O);
    expect(repeat.reply.customerText).toMatch(/Foldcoate 20/);
  });

  it('"next month" after "Kailan po ninyo kailangan?" IS the deadline (live, 2026-09-25)', () => {
    const s = newSession('u7');
    handleMessage(s, 'magkano po ang cake box 10x10x5, 1000pcs?', O);   // ack asks the deadline
    expect(s.asked).toContain('deadline');
    const r = handleMessage(s, 'next month', O);
    expect(s.slots.neededBy).toBe('next month');
    expect(r.reply.customerText).toMatch(/Noted po: kailangan sa next month/);
    // but chatter is never mistaken for a date
    const s2 = newSession('u7b');
    handleMessage(s2, 'magkano po ang cake box 10x10x5, 1000pcs?', O);
    handleMessage(s2, 'ok po im waiting', O);
    expect(s2.slots.neededBy).toBeUndefined();
  });

  it('"ilang days po ang process?" is a lead-time question, answered without inventing a number', () => {
    const s = newSession('u8');
    handleMessage(s, 'magkano po ang cake box 10x10x5, 1000pcs?', O);
    const r = handleMessage(s, 'or ilang days po ang process?', O);
    expect(r.parsed.primaryIntent).toBe('leadtime');
    // his printed terms: 2-3 weeks from approved artwork -> 10-15 working days
    expect(r.reply.customerText).toMatch(/10–15 working days/);
    expect(r.reply.sendPolicy).toBe('auto');
  });

  it('"can i speak to a human" hands over and the bot goes quiet on the thread', () => {
    const s = newSession('u9');
    handleMessage(s, 'magkano po ang cake box 10x10x5, 1000pcs?', O);
    const r = handleMessage(s, 'can i speak to human agent pls?', O);
    expect(r.reply.needsHuman).toBe(true);
    expect(r.reply.customerText).toMatch(/real person|tao po/);
    expect(s.handoffAt).toBeDefined();
    // the next message gets NO bot reply...
    const q = handleMessage(s, 'hello??', O);
    expect(q.reply.customerText).toBe('');
    // ...unless it carries a new spec, which is worth a quote regardless
    const rq = handleMessage(s, '2000 pcs na lang', O);
    expect(rq.reply.quote).toBeDefined();
  });

  it('a second-tier answer after the quote is noted, not re-quoted', () => {
    const s = newSession('u6');
    handleMessage(s, 'magkano po ang cake box 10x10x5, 1000pcs?', O);
    const r = handleMessage(s, 'need design po, kailangan ko sa Friday', O);
    expect(r.reply.quote).toBeUndefined();
    expect(r.reply.addendum).toBeUndefined();
    expect(r.reply.customerText).toMatch(/Noted po/);
    expect(s.slots.needsDesign).toBe(true);
    expect(s.slots.neededBy).toMatch(/Friday/);
  });
});
