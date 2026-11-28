// npm run pager:setup
//
// Connects the founder's Telegram to the Front Desk in one sitting. It does
// every step itself and says, in plain words, what to do on the phone and
// what went wrong if something did. Nothing here is typed into chat, and the
// token never touches a file that outlives this run.
//
//   1. asks for the bot token (hidden as you type)
//   2. asks Telegram what the bot is called
//   3. tells you to open it on your phone and press START, then waits
//   4. reads your chat id from the message you sent
//   5. sends "pager connected" to your phone as proof
//   6. uploads TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID to the Worker

import { createInterface } from 'node:readline';
import { writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const say = (s) => console.log(s);
const fail = (s) => { console.log('\n' + s + '\n'); process.exit(1); };

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Echo stars instead of the token so a screenshot never leaks it.
      const write = rl._writeToOutput;
      rl._writeToOutput = function (s) { write.call(rl, /\r?\n/.test(s) ? s : (s.startsWith(question) ? s : '*')); };
    }
    rl.question(question, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
  });
}

async function tg(token, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = {};
  try { json = await res.json(); } catch { /* fall through */ }
  return json;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

say('\nGumaPrint Front Desk - Telegram pager setup\n');
say('Where the token is: Telegram > @BotFather > /mybots > your bot > API Token.');
const token = await ask('Paste the bot token and press Enter: ', { hidden: true });
if (!/^\d+:[\w-]{30,}$/.test(token)) fail('That does not look like a bot token (it is digits, a colon, then ~35 letters). Copy it again from BotFather.');

const me = await tg(token, 'getMe');
if (!me.ok) fail(`Telegram rejected the token (${me.description ?? 'no reason given'}). Copy it again from BotFather > /mybots > your bot > API Token.`);
const username = me.result.username;
say(`\nYour bot is @${username}.`);

// A leftover webhook would make getUpdates refuse to answer.
const wh = await tg(token, 'getWebhookInfo');
if (wh.ok && wh.result?.url) { await tg(token, 'deleteWebhook'); say('(cleared an old webhook on the bot)'); }

say('\nON YOUR PHONE, NOW:');
say(`  1. open this link:  https://t.me/${username}`);
say('  2. press START');
say('  3. send it the word:  hi');
say('\nWaiting for that message (up to 5 minutes)...');

let chat = null;
let offset = 0;
const deadline = Date.now() + 5 * 60 * 1000;
while (Date.now() < deadline && !chat) {
  const u = await tg(token, 'getUpdates', { offset, timeout: 20 });
  if (!u.ok) fail(`Telegram refused getUpdates: ${u.description ?? 'unknown'}.`);
  for (const upd of u.result ?? []) {
    offset = upd.update_id + 1;
    const c = upd.message?.chat ?? upd.my_chat_member?.chat;
    if (c && c.type === 'private') chat = c;
  }
  if (!chat) await sleep(1500);
}
if (!chat) fail(`Nothing arrived. Make sure you opened https://t.me/${username} from the Telegram account you want paged, pressed START and sent "hi" - then run  npm run pager:setup  again.`);

say(`\nGot it: chat id ${chat.id} (${chat.first_name ?? ''} ${chat.username ? '@' + chat.username : ''})`);

const test = await tg(token, 'sendMessage', { chat_id: String(chat.id), text: 'GumaPrint Front Desk: pager connected. You will be paged here whenever a quotation needs your gang-up.' });
if (!test.ok) fail(`Telegram would not deliver the test message: ${test.description ?? 'unknown'}.`);
say('Test message sent - check your phone.');

say('\nUploading TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to the Worker...');
const f = `.tg-${Date.now()}.json`; // in the worker folder: a relative name needs no quoting on Windows
writeFileSync(f, JSON.stringify({ TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: String(chat.id) }), 'ascii');
try {
  // Windows needs cmd.exe to run npx (a .cmd shim); spelled out explicitly so
  // Node does not warn about shell:true, and the only argument is our own file.
  const r = process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/c', `npx wrangler secret bulk ${f}`], { stdio: 'inherit' })
    : spawnSync('npx', ['wrangler', 'secret', 'bulk', f], { stdio: 'inherit' });
  if (r.status !== 0) fail('wrangler could not upload the secrets - see the lines above. Run  npx wrangler login  if it asked you to log in, then  npm run pager:setup  again.');
} finally {
  try { unlinkSync(f); } catch { /* already gone */ }
}

say('\nDONE. The Worker now pages you on Telegram.');
say('Prove it: from the customer account, message the page  "clamshell box 6.3x6.2x2.25 4000 pcs"');
say('and your phone should get  GANG-UP NEEDED - draft #...  a few seconds after the intake reply.');
say('\nClose this window when you are finished (it held the token while it ran).\n');
