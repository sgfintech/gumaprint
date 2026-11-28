// Supplier invite links: https://t.me/<bot>?start=<token>. Telegram delivers
// the token to the bot as "/start <token>" when the person presses START.
// No Neon import here, so tests and the Worker can use it freely.

/** 1-64 chars of A-Z a-z 0-9 _ - (Telegram's rule for a start payload).
 *  Random, so a supplier's link cannot be guessed from their id. */
export function newInviteToken(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return 's_' + Array.from(b, (x) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'[x & 63]).join('');
}

export const TELEGRAM_INSTALL = 'https://telegram.org/dl';
