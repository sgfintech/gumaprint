// Turning the founder's tap into a message the client actually receives.
//
// The approval queue used to end at a database status: he tapped Approve,
// the row said 'approved', and nothing was ever sent. The reply he had
// approved sat in Neon while the client waited - the exact silence PP-001
// exists to kill, moved one step later. This module is the missing end of
// that workflow.
//
// It takes the store and the sender as arguments so it can be tested for
// real (a fake store, a fake Graph) without Neon or Meta. The rules:
//
//   1. Claim first, atomically. The UPDATE only succeeds while the draft is
//      still 'pending', so a double-click (or two tabs) sends once and the
//      second attempt is told the draft is already decided.
//   2. Send before recording success. If Meta refuses, the draft goes back
//      to 'pending' with the refusal appended to its reason - never silently
//      marked as sent.
//   3. A task is not a message. The handover drafts (take over this thread)
//      carry an internal note, not customer text; approving one would send
//      the shop's own notes to the client. They are refused here.

import { OUTSIDE_WINDOW, type SendResult } from '../meta/send.js';

/** The part of a draft this workflow needs. `DraftRow` satisfies it. */
export interface DraftForApproval {
  id: number;
  psid: string;
  sendPolicy: 'review' | 'hold';
  kind: 'send' | 'task';
  customerText: string;
}

export interface ApprovalStore {
  /** pending -> approved, atomically. null when it is no longer pending. */
  claimDraft(id: number, by: string, text?: string | null): Promise<DraftForApproval | null>;
  releaseDraft(id: number, why: string): Promise<void>;
  markDraftSent(id: number): Promise<void>;
  recordMessage(
    psid: string,
    direction: 'out',
    text: string,
    opts?: { sendPolicy?: 'review' | 'hold'; mid?: string; raw?: unknown },
  ): Promise<unknown>;
}

export type ApprovalStatus = 'sent' | 'not-pending' | 'task' | 'empty' | 'failed';

export interface ApprovalResult {
  ok: boolean;
  id: number;
  status: ApprovalStatus;
  /** Meta's message id, when it went out. */
  mid?: string;
  /** Why it did not go out, phrased for the founder. */
  error?: string;
  /** Outside Meta's 24-hour window: not retryable, needs a human. */
  outsideWindow?: boolean;
}

const WINDOW_CLOSED =
  'the 24-hour window is closed - reply from the Page inbox, or with an approved message tag';

/**
 * Send one approved draft to its client.
 *
 * `text` is the founder's edit, if he made one; the stored draft text is
 * used otherwise. On success the draft becomes 'sent', the outbound message
 * is written to the thread so the Live page shows what the client received,
 * and Meta's mid is kept next to it.
 */
export async function approveDraft(
  opts: {
    id: number;
    by: string;
    text?: string | null;
    store: ApprovalStore;
    send: (psid: string, text: string) => Promise<SendResult>;
  },
): Promise<ApprovalResult> {
  const { id, by, store } = opts;

  const draft = await store.claimDraft(id, by, opts.text);
  if (!draft) {
    return {
      ok: false, id, status: 'not-pending',
      error: 'this draft is no longer pending - it was already decided, sent, or superseded by a newer reply',
    };
  }

  if (draft.kind === 'task') {
    // A task's text is the founder's own note ("take over this thread"), not
    // customer copy. Approving it must never turn it into a message.
    await store.releaseDraft(id, 'this is a task, not a message - it has nothing to send');
    return { ok: false, id, status: 'task', error: 'this draft is a task, not a message; mark it done instead' };
  }

  const body = draft.customerText.trim();
  if (!body) {
    await store.releaseDraft(id, 'the draft text is empty - add the reply, then approve');
    return { ok: false, id, status: 'empty', error: 'the draft text is empty' };
  }

  const sent = await opts.send(draft.psid, body);
  if (!sent.ok) {
    const outside = OUTSIDE_WINDOW(sent);
    const why = outside ? WINDOW_CLOSED : `send failed: ${sent.error?.message ?? 'Meta refused the message'}`;
    await store.releaseDraft(id, why);
    return { ok: false, id, status: 'failed', error: why, outsideWindow: outside };
  }

  await store.markDraftSent(id);
  await store.recordMessage(draft.psid, 'out', body, {
    sendPolicy: draft.sendPolicy,
    mid: sent.mids[0],
    raw: { approvedBy: by, draftId: id },
  });
  return { ok: true, id, status: 'sent', mid: sent.mids[0] };
}
