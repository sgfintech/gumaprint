// The shop policy the founder edits in the console (MOQ, lead time,
// hours, terms). Kept beside the rate book: same idea, same discipline -
// the Front Desk may only state what he has actually set.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DEFAULT_POLICY, type ShopPolicy } from './policy.js';

export const POLICY_PATH = process.env.GUMAPRINT_POLICY ?? 'data/policy.json';

export function loadPolicy(path = POLICY_PATH): ShopPolicy {
  if (!existsSync(path)) return { ...DEFAULT_POLICY, moq: { ...DEFAULT_POLICY.moq } };
  const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<ShopPolicy>;
  return { ...DEFAULT_POLICY, ...raw, moq: { ...DEFAULT_POLICY.moq, ...(raw.moq ?? {}) } };
}

export function savePolicy(p: ShopPolicy, path = POLICY_PATH): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(p, null, 2));
}

/** Patch a few fields and persist. Values are validated loosely: a null
 *  clears a setting back to "not confirmed" rather than storing a zero. */
export function patchPolicy(patch: Record<string, unknown>, path = POLICY_PATH): ShopPolicy {
  const cur = loadPolicy(path);
  const next: ShopPolicy = { ...cur, moq: { ...cur.moq } };
  for (const [k, v] of Object.entries(patch)) {
    if (k.startsWith('moq.')) {
      const key = k.slice(4);
      next.moq[key] = v === null || v === '' ? null : Number(v);
    } else if (k === 'leadTimeDaysMin' || k === 'leadTimeDaysMax' || k === 'quoteValidDays') {
      (next as unknown as Record<string, unknown>)[k] = v === null || v === '' ? null : Number(v);
    } else if (k === 'downPaymentPct') {
      next.downPaymentPct = v === null || v === '' ? null : Number(v);
    } else if (k === 'autoSendIndicative') {
      next.autoSendIndicative = !!v;
    } else if (k === 'hoursText' || k === 'shopName') {
      (next as unknown as Record<string, unknown>)[k] = v === null || v === '' ? null : String(v);
    }
  }
  savePolicy(next, path);
  return next;
}
