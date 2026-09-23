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
  it('NEVER auto-sends a firm price', () => {
    const s = newSession('t1');
    const r = handleMessage(s, 'magkano ang cake box 10x10x5, 1000pcs?', O);
    expect(r.reply.quote).toBeDefined();
    expect(r.reply.sendPolicy).toBe('hold');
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
    const bare = handleMessage(newSession('t4'), 'how long po ang gawa?', O);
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
    expect(gaps).toContain('production lead time (working days)');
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
    expect(c.reply.customerText).toMatch(/₱/);
    expect(c.reply.sendPolicy).toBe('hold');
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
    expect(e.reply.customerText).toContain('per piece');
  });

  it('states the payment terms the founder actually uses', () => {
    expect(r.reply.customerText).toContain('50%');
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
    expect(r.reply.customerText).toContain('Foldcoate 18 sand');
    expect(r.reply.ownerNote).toContain('[ASSUMED]');
  });
});
