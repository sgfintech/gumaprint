// npm run telegram:webhook
//
// Points the GumaPrint bot at the Worker so supplier replies reach it:
//   https://frontdesk.guma.one/telegram   (secret header checked by the Worker)
// Run once after `npm run pager:setup`. Re-run if you ever run pager:setup
// again (that script clears the webhook to read updates directly).

import { createInterface } from 'node:readline';
import { randomBytes } from 'node:crypto';
import { writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const say = (s) => console.log(s);
const fail = (s) => { console.log('\n' + s + '\n'); process.exit(1); };
function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) { const write = rl._writeToOutput; rl._writeToOutput = function (s) { write.call(rl, /\r?\n/.test(s) ? s : (s.startsWith(question) ? s : '*')); }; }
    rl.question(question, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
  });
}
async function tg(token, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  try { return await res.json(); } catch { return { ok: false, description: `HTTP ${res.status}` }; }
}

const URL = process.argv[2] || 'https://frontdesk.guma.one/telegram';
say('\nGumaPrint - Telegram webhook setup (supplier price replies)\n');
const token = await ask('Paste the bot token and press Enter: ', { hidden: true });
const me = await tg(token, 'getMe');
if (!me.ok) fail(`Telegram rejected the token (${me.description ?? 'no reason'}).`);
say(`Bot: @${me.result.username}`);

const secret = randomBytes(24).toString('hex');
say('\nUploading TELEGRAM_WEBHOOK_SECRET to the Worker...');
const f = `.tgwh-${Date.now()}.json`; // in the worker folder: a relative name needs no quoting on Windows
writeFileSync(f, JSON.stringify({ TELEGRAM_WEBHOOK_SECRET: secret }), 'ascii');
try {
  const r = process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/c', `npx wrangler secret bulk ${f}`], { stdio: 'inherit' })
    : spawnSync('npx', ['wrangler', 'secret', 'bulk', f], { stdio: 'inherit' });
  if (r.status !== 0) fail('wrangler could not upload the secret - see above.');
} finally { try { unlinkSync(f); } catch { /* gone */ } }

say(`\nPointing the bot at ${URL} ...`);
const w = await tg(token, 'setWebhook', { url: URL, secret_token: secret, allowed_updates: ['message'], drop_pending_updates: false });
if (!w.ok) fail(`setWebhook failed: ${w.description ?? 'unknown'}`);
const info = await tg(token, 'getWebhookInfo');
say(`Webhook: ${info.result?.url}  (pending updates: ${info.result?.pending_update_count ?? 0})`);
say('\nDONE. Supplier replies now reach the Worker. Open the console -> Price checks.');
say('Note: the pager keeps working; only receiving changed. Close this window when done.\n');
