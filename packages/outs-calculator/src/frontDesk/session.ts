// Conversation state. PP-001's root cause #2 was "no structured intake":
// the spec had to be extracted by manual back-and-forth. So the Front
// Desk fills slots ACROSS turns and asks for everything still missing in
// ONE message, never one question at a time.

import { parseInquiry, type ParsedInquiry, type Intent, type Unit } from './parse.js';

export interface Slots {
  product?: string;
  L?: number; W?: number; H?: number;
  unit?: Unit;
  unitAssumed: boolean;
  quantity?: number;
  material?: string;
  finishes: { lamination?: boolean; goldStamping?: boolean; emboss?: boolean; gluing?: boolean };
  hasArtwork: boolean;
  // ---- second tier (founder's intake rules, 2026-09-25) ----
  window?: boolean;        // undefined = not answered -> standard (no window) is quoted
  needsDesign?: boolean;   // true = they need a layout; false = they have one
  existingBoxes?: boolean; // repeat customer with boxes in hand
  neededBy?: string;       // verbatim deadline
}

export interface Turn { from: 'client' | 'shop'; text: string; at: string }

export interface FrontDeskSession {
  threadId: string;
  clientName?: string;
  slots: Slots;
  turns: Turn[];
  /** Slot names we have already asked for, so we do not nag twice. */
  asked: string[];
  openedAt: string;
  /** The language the thread is answered in. Decided on the first message
   *  and STICKY: a bare "6x4x2.5 inches" in a Taglish thread must not flip
   *  the reply to English (it did, on the first live conversation). It can
   *  only move en -> tl, never back. */
  language?: 'en' | 'tl';
  /** True once we have replied at least once. The greeting is for the
   *  first reply only; follow-ups open with a short thanks instead. */
  greeted?: boolean;
  /** Set when a quotation has been produced for the CURRENT slots. A
   *  follow-up that adds nothing ("ok po im waiting") must not re-run
   *  the engine and queue a second identical draft; a message that
   *  changes a slot clears it so the revision is quoted afresh. */
  quoted?: boolean;
  /** Set when the client asked for a person. For 24 hours after, the bot
   *  says nothing on that thread unless a new spec arrives - a human is
   *  meant to be talking. */
  handoffAt?: string;
}

export const HANDOFF_QUIET_MS = 24 * 60 * 60 * 1000;
export const inHandoff = (s: FrontDeskSession, now = Date.now()): boolean =>
  !!s.handoffAt && now - new Date(s.handoffAt).getTime() < HANDOFF_QUIET_MS;

export const newSession = (threadId: string, clientName?: string): FrontDeskSession => ({
  threadId, clientName,
  slots: { unitAssumed: false, finishes: {}, hasArtwork: false },
  turns: [], asked: [], openedAt: new Date().toISOString(),
});

/** Merge one parsed message into the session. Later messages win, but a
 *  new message never ERASES a slot the client already gave. */
/** True when a parsed message carries any spec at all - the test for
 *  "is this a revision or just chatter?" once a quote is out. */
export function carriesSpec(p: ParsedInquiry): boolean {
  return !!(p.product || p.L != null || p.W != null || p.H != null || p.quantity != null
    || p.material || p.finishes.lamination || p.finishes.goldStamping || p.finishes.emboss
    || p.finishes.gluing || p.window != null);
}

export function absorb(s: FrontDeskSession, p: ParsedInquiry): FrontDeskSession {
  const sl = s.slots;
  if (s.quoted && carriesSpec(p)) s.quoted = false;   // a revision: quote it again
  if (p.product) sl.product = p.product;
  if (p.L != null) sl.L = p.L;
  if (p.W != null) sl.W = p.W;
  if (p.H != null) sl.H = p.H;
  if (p.unit) { sl.unit = p.unit; sl.unitAssumed = !p.unitStated; }
  if (p.quantity != null) sl.quantity = p.quantity;
  if (p.material) sl.material = p.material;
  for (const k of ['lamination', 'goldStamping', 'emboss', 'gluing'] as const) {
    if (p.finishes[k]) sl.finishes[k] = true;
  }
  if (p.hasArtwork) { sl.hasArtwork = true; sl.needsDesign = false; }
  if (p.needsDesign) { sl.needsDesign = true; sl.hasArtwork = false; }
  if (p.window != null) sl.window = p.window;
  if (p.existingBoxes) sl.existingBoxes = true;
  if (p.neededBy) sl.neededBy = p.neededBy;
  return s;
}

/** The founder's standard stock: cake boxes carry weight and get FC 20;
 *  everything else stays on FC 18. A stated material always wins. */
export function standardMaterial(s: FrontDeskSession): string {
  if (s.slots.material) return s.slots.material;
  return (s.slots.product ?? '').includes('cake') ? 'Foldcoate 20 sand' : 'Foldcoate 18 sand';
}

/** Second-tier questions still unanswered. None of them blocks the price;
 *  they ride along with the intake asks or with the acknowledgement. */
export function openFollowUps(
  s: FrontDeskSession,
  opts: { insist?: boolean } = {},
): ('window' | 'design' | 'deadline' | 'material')[] {
  const out: ('window' | 'design' | 'deadline' | 'material')[] = [];
  const isBox = (s.slots.product ?? '').includes('box');
  // Design and deadline are the two the founder ALWAYS asks. With `insist`
  // (the acknowledgement, i.e. the moment the price is being worked out)
  // they are put once more even if the intake already asked and the client
  // skipped them. Window and material are never insisted on: unanswered,
  // the standard applies and the quote says so.
  const again = (k: string) => opts.insist || !s.asked.includes(k);
  if (isBox && s.slots.window == null && !s.asked.includes('window')) out.push('window');
  if (s.slots.needsDesign == null && !s.slots.hasArtwork && again('design')) out.push('design');
  if (!s.slots.neededBy && again('deadline')) out.push('deadline');
  // Material preference is asked ONLY of a repeat customer with boxes in hand.
  if (s.slots.existingBoxes && !s.slots.material && !s.asked.includes('material')) out.push('material');
  return out;
}

/** Slots still needed before the engine can price a carton. */
export function missingSlots(s: FrontDeskSession): string[] {
  const m: string[] = [];
  const sl = s.slots;
  if (!sl.product) m.push('product');
  if (sl.L == null || sl.W == null || sl.H == null) m.push('size');
  if (sl.quantity == null) m.push('quantity');
  return m;
}

export const isQuotable = (s: FrontDeskSession): boolean => missingSlots(s).length === 0;

export function record(s: FrontDeskSession, from: Turn['from'], text: string): FrontDeskSession {
  s.turns.push({ from, text, at: new Date().toISOString() });
  return s;
}

export { parseInquiry };
export type { ParsedInquiry, Intent, Unit };
