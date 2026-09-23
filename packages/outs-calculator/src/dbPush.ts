// npm run db:push  -  create the Neon tables and seed the rate book from
// the local store (or the engine defaults). Safe to re-run: existing keys
// are skipped unless you pass "force".
import { ENV_FILES } from './env.js';   // loads ../../.env.local
import { existsSync } from 'node:fs';
import { loadStore, seedStore } from './rateStore.js';
import { hasNeon, pushToNeon } from './neonStore.js';

if (!hasNeon()) {
  console.error('DATABASE_URL is not set.');
  console.error(ENV_FILES.length ? `Env files read: ${ENV_FILES.join(', ')} - none of them define DATABASE_URL.`
                                 : 'No .env / .env.local found here, one level up, or two levels up.');
  process.exit(1);
}
console.log(`env loaded from: ${ENV_FILES.join(', ') || '(shell only)'}`);
const path = process.env.GUMAPRINT_RATES ?? 'data/rates.json';
const store = existsSync(path) ? loadStore(path) : seedStore();
const force = process.argv.includes('force');
const n = await pushToNeon(store, process.argv.find((a) => a.startsWith('by='))?.slice(3) ?? 'migration', force);
console.log(`Neon rate book ready. ${n} rate${n === 1 ? '' : 's'} written${force ? ' (forced)' : ''}.`);

// The Front Desk tables come up in the same command. The Worker that
// answers Messenger creates them on a cold start too, but doing it here
// means the founder can see the console's inbox before Meta is live.
const { frontDeskStore } = await import('./frontDeskStore.js');
await frontDeskStore(process.env.DATABASE_URL as string).ensureSchema();
console.log('Neon Front Desk ready. Tables: fd_thread, fd_message, fd_draft, shop_policy.');
console.log('Start the admin with:  npm run admin');
