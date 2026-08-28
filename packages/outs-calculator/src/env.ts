// Zero-dependency .env loader.
//
// The founder's `neon init` wrote DATABASE_URL into the REPO ROOT
// (D:\All Apps\GumaPrint\.env.local), but the engine runs from
// packages/outs-calculator. So look for env files here and in the two
// directories above, nearest-first, and never overwrite a variable that
// is already set in the shell.
//
// Import this ONCE, before anything reads process.env.DATABASE_URL.

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FILES = ['.env', '.env.local'];
const DIRS = ['.', '..', '../..'];

function parse(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).replace(/^export\s+/, '').trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

/** Load env files; returns the paths actually read (nearest dir first). */
export function loadEnv(cwd = process.cwd()): string[] {
  const read: string[] = [];
  for (const d of DIRS) {
    for (const f of FILES) {
      const p = resolve(cwd, d, f);
      if (!existsSync(p)) continue;
      read.push(p);
      for (const [k, v] of Object.entries(parse(readFileSync(p, 'utf8')))) {
        if (process.env[k] === undefined) process.env[k] = v;
      }
    }
  }
  return read;
}

export const ENV_FILES = loadEnv();
