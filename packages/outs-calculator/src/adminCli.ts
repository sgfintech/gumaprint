// GumaPrint admin console (terminal). The founder's weekly/monthly
// cost-setting routine:
//
//   npm run rates                       show the rate book + what's due
//   npm run rates -- due                only what needs reconfirming
//   npm run rates -- set gluingPerPc 0.7 --by Sam --why "gluer raised"
//   npm run rates -- paper "Foldcoate 18 sand" 26.5 --by Sam
//   npm run rates -- remove paper:"Carrier 20" --by Sam
//   npm run rates -- audit              who changed what, when, why
//
// Everything writes to data/rates.json, which every quote then uses.

import { loadStore, saveStore, setRate, setPaper, removeRate, reviewDue, seedStore } from './rateStore.js';
import { existsSync } from 'node:fs';

const STORE = process.env.GUMAPRINT_RATES ?? 'data/rates.json';
const argv = process.argv.slice(2);
const cmd = argv[0] ?? 'list';
const flag = (n: string) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const by = flag('by') ?? 'admin';
const why = flag('why');
const peso = (n: number) => 'P' + n.toLocaleString('en-PH', { maximumFractionDigits: 4 });

if (!existsSync(STORE)) { saveStore(STORE, seedStore()); console.log(`Seeded ${STORE} from the engine defaults.\n`); }
const store = loadStore(STORE);

function printRates() {
  const papers = Object.entries(store.rates).filter(([k]) => k.startsWith('paper:'));
  const others = Object.entries(store.rates).filter(([k]) => !k.startsWith('paper:'));
  console.log('=========== GUMAPRINT RATE BOOK ===========');
  console.log(`  file: ${STORE}   updated: ${store.updatedAt.slice(0, 16).replace('T', ' ')}`);
  console.log('\n-- PAPER (per kind / thickness) --------------------');
  for (const [k, r] of papers)
    console.log(`  ${k.slice(6).padEnd(24)} ${peso(r.value).padStart(10)}   ${r.cadence.padEnd(9)} confirmed ${r.confirmedAt}`);
  console.log('\n-- PROCESS & POLICY --------------------------------');
  for (const [k, r] of others)
    console.log(`  ${k.padEnd(30)} ${peso(r.value).padStart(10)}   ${(r.unit ?? '').padEnd(34)} ${r.cadence} · ${r.confirmedAt}`);
}

function printDue() {
  const due = reviewDue(store);
  const overdue = due.filter((d) => d.dueInDays <= 0);
  console.log('\n-- REVIEW STATUS -----------------------------------');
  if (overdue.length === 0) console.log('  Everything is within its review window.');
  for (const d of overdue)
    console.log(`  ! OVERDUE  ${d.key.padEnd(30)} ${peso(d.value).padStart(10)}   ${d.cadence}, last confirmed ${d.ageDays}d ago`);
  const soon = due.filter((d) => d.dueInDays > 0 && d.dueInDays <= 3);
  for (const d of soon)
    console.log(`    due in ${d.dueInDays}d  ${d.key}`);
}

switch (cmd) {
  case 'list': printRates(); printDue(); break;
  case 'due': printDue(); break;
  case 'set': {
    const key = argv[1]; const value = Number(argv[2]);
    if (!key || Number.isNaN(value)) { console.error('usage: set <key> <value> --by <name> [--why "..."]'); process.exit(1); }
    const before = store.rates[key]?.value;
    saveStore(STORE, setRate(store, key, value, by, why));
    console.log(`${key}: ${before === undefined ? '(new)' : peso(before)} -> ${peso(value)}   by ${by}${why ? ` — ${why}` : ''}`);
    break;
  }
  case 'paper': {
    const name = argv[1]; const value = Number(argv[2]);
    if (!name || Number.isNaN(value)) { console.error('usage: paper "<kind + thickness>" <price per large sheet> --by <name>'); process.exit(1); }
    const before = store.rates[`paper:${name}`]?.value;
    saveStore(STORE, setPaper(store, name, value, by, why));
    console.log(`paper "${name}": ${before === undefined ? '(new stock)' : peso(before)} -> ${peso(value)}   by ${by}`);
    break;
  }
  case 'remove': {
    const key = argv[1];
    saveStore(STORE, removeRate(store, key, by));
    console.log(`removed ${key}`);
    break;
  }
  case 'audit': {
    console.log('-- AUDIT TRAIL (newest last) -----------------------');
    for (const a of store.audit)
      console.log(`  ${a.at.slice(0, 16).replace('T', ' ')}  ${a.by.padEnd(8)} ${a.key.padEnd(28)} ${a.from ?? '(new)'} -> ${a.to}${a.reason ? `   [${a.reason}]` : ''}`);
    if (store.audit.length === 0) console.log('  (no changes recorded yet)');
    break;
  }
  default:
    console.log('commands: list | due | set <key> <value> | paper "<name>" <price> | remove <key> | audit');
}
