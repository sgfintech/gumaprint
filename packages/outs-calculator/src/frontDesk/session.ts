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
}

export const newSession = (threadId: string, clientName?: string): FrontDeskSession => ({
  threadId, clientName,
  slots: { unitAssumed: false, finishes: {}, hasArtwork: false },
  turns: [], asked: [], openedAt: new Date().toISOString(),
});

/** Merge one parsed message into the session. Later messages win, but a
 *  new message never ERASES a slot the client already gave. */
export function absorb(s: FrontDeskSession, p: ParsedInquiry): FrontDeskSession {
  const sl = s.slots;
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
  if (p.hasArtwork) sl.hasArtwork = true;
  return s;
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
