// The end of the approval workflow: the founder's tap must actually reach
// the client, exactly once, and a failure must leave the draft sendable.
//
// These use a fake store (the real one is Postgres) and a fake Graph call,
// so the rules are pinned without Neon or Meta - the same discipline the
// rest of the Front Desk tests use.

import { describe, it, expect, vi } from 'vitest';
import { approveDraft, type ApprovalStore, type DraftForApproval } from '../src/frontDesk/approve.js';
import type { SendResult } from '../src/meta/send.js';

const DRAFT: DraftForApproval = {
  id: 7, psid: 'PSID_CLIENT', sendPolicy: 'hold', kind: 'send',
  customerText: 'Here is your quotation: ₱12.00 per piece.',
};

function makeStore(initial: DraftForApproval = DRAFT) {
  let draft = initial;
  let status: 'pending' | 'approved' | 'sent' = 'pending';
  const log = {
    claims: 0,
    releases: [] as string[],
    markedSent: 0,
    messages: [] as { psid: string; text: string; mid?: string; sendPolicy?: string }[],
  };
  const store: ApprovalStore = {
    async claimDraft(id, _by, text) {
      // Mirrors the real UPDATE: only a still-pending draft can be claimed,
      // so two taps cannot both win.
      if (id !== draft.id || status !== 'pending') return null;
      status = 'approved';
      log.claims++;
      if (text?.trim()) draft = { ...draft, customerText: text.trim() };
      return { ...draft };
    },
    async releaseDraft(_id, why) {
      log.releases.push(why);
      if (status === 'approved') status = 'pending';   // real SQL is guarded the same way
    },
    async markDraftSent() {
      log.markedSent++;
      status = 'sent';
    },
    async recordMessage(psid, _direction, text, opts) {
      log.messages.push({ psid, text, mid: opts?.mid, sendPolicy: opts?.sendPolicy });
    },
  };
  return { store, log, status: () => status, draft: () => draft };
}

const okSend = (mid = 'm_1') =>
  vi.fn(async (): Promise<SendResult> => ({ ok: true, mids: [mid] }));

describe('approving a held reply', () => {
  it('sends it to the client, then records it and marks the draft sent', async () => {
    const { store, log, status } = makeStore();
    const send = okSend('mid_42');

    const r = await approveDraft({ id: 7, by: 'founder', store, send });

    expect(r).toMatchObject({ ok: true, status: 'sent', mid: 'mid_42' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('PSID_CLIENT', DRAFT.customerText);
    expect(status()).toBe('sent');
    expect(log.markedSent).toBe(1);
    // The transcript the founder reads must show what the client received.
    expect(log.messages).toEqual([{
      psid: 'PSID_CLIENT', text: DRAFT.customerText, mid: 'mid_42', sendPolicy: 'hold',
    }]);
  });

  it('sends ONCE when Approve is tapped twice (the old dead end could not do this)', async () => {
    const { store, log } = makeStore();
    const send = okSend();

    const first = await approveDraft({ id: 7, by: 'founder', store, send });
    const second = await approveDraft({ id: 7, by: 'founder', store, send });

    expect(first.ok).toBe(true);
    expect(second).toMatchObject({ ok: false, status: 'not-pending' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(log.claims).toBe(1);
  });

  it('an edited text is what goes out, and it replaces the draft text', async () => {
    const { store, log, draft } = makeStore();
    const send = okSend();

    await approveDraft({ id: 7, by: 'founder', text: '  Here is your quotation: ₱11.50 per piece.  ', store, send });

    expect(send).toHaveBeenCalledWith('PSID_CLIENT', 'Here is your quotation: ₱11.50 per piece.');
    expect(draft().customerText).toBe('Here is your quotation: ₱11.50 per piece.');
    expect(log.messages[0].text).toBe('Here is your quotation: ₱11.50 per piece.');
  });

  it('a refused send goes BACK to pending with the reason - never silently lost', async () => {
    const { store, log, status } = makeStore();
    const send = vi.fn(async (): Promise<SendResult> => ({
      ok: false, mids: [], error: { message: 'Page token expired', code: 190 },
    }));

    const r = await approveDraft({ id: 7, by: 'founder', store, send });

    expect(r).toMatchObject({ ok: false, status: 'failed' });
    expect(r.error).toContain('Page token expired');
    expect(status()).toBe('pending');          // still actionable after fixing the cause
    expect(log.markedSent).toBe(0);
    expect(log.messages).toHaveLength(0);      // nothing recorded as sent
    expect(log.releases[0]).toContain('Page token expired');
  });

  it('names the 24-hour window instead of a generic failure', async () => {
    const { store, log } = makeStore();
    const send = vi.fn(async (): Promise<SendResult> => ({
      ok: false, mids: [], error: { message: 'outside window', code: 10, subcode: 2018278 },
    }));

    const r = await approveDraft({ id: 7, by: 'founder', store, send });

    expect(r).toMatchObject({ ok: false, status: 'failed', outsideWindow: true });
    expect(r.error).toMatch(/24-hour window/);
    expect(log.releases[0]).toMatch(/24-hour window/);
  });

  it('refuses an empty draft rather than sending a blank message', async () => {
    const { store, log } = makeStore({ ...DRAFT, customerText: '   ' });
    const send = okSend();

    const r = await approveDraft({ id: 7, by: 'founder', store, send });

    expect(r).toMatchObject({ ok: false, status: 'empty' });
    expect(send).not.toHaveBeenCalled();
    expect(log.releases[0]).toMatch(/empty/);
  });

  it('refuses a task - the internal note must never be sent to the client', async () => {
    const { store, log } = makeStore({
      id: 9, psid: 'PSID_CLIENT', sendPolicy: 'review', kind: 'task',
      customerText: 'CLIENT ASKED FOR A HUMAN. Take over this thread.',
    });
    const send = okSend();

    const r = await approveDraft({ id: 9, by: 'founder', store, send });

    expect(r).toMatchObject({ ok: false, status: 'task' });
    expect(send).not.toHaveBeenCalled();
    expect(log.messages).toHaveLength(0);
    // It goes back to the queue as a task, still visible in the console.
    expect(log.releases[0]).toMatch(/task/);
  });
});
