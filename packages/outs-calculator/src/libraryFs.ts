// Reading library.json off disk - the NODE edge of the library.
//
// This lives apart from library.ts on purpose. The Front Desk brain runs
// at the edge (Cloudflare Worker) where there is no filesystem, so the
// pure functions in library.ts must not drag `node:fs` into the bundle.
// Anything with a disk under it belongs here, and only the CLI, the admin
// server and the tests import it.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Library } from './library.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const CANDIDATE_PATHS = [
  join(HERE, '../../../docs/library.json'), // device: packages/outs-calculator/src -> docs/
  join(HERE, '../../../library.json'),      // container layout
  join(HERE, '../../docs/library.json'),
  join(HERE, '../../library.json'),
];

export function loadLibrary(path?: string): Library {
  const p = path ?? CANDIDATE_PATHS.find((c) => existsSync(c));
  if (!p) throw new Error('library.json not found; pass an explicit path');
  return JSON.parse(readFileSync(p, 'utf8')) as Library;
}
