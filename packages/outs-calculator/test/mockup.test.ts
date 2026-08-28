// The fold model: the same dieline, standing up.
//
// A mockup that always looks fine proves nothing. These pin the checks
// that make the proof skin worth having - and two of them are findings,
// not decoration.

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { foldModelFromSpec, foldModelFromDieline } from '../src/mockup/foldModel.js';
import { analyzeDxf } from '../src/dieline/analyze.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const DXF = join(HERE, 'fixtures', 'becf1110d.dxf');
const count = (p: { children: unknown[] }): number =>
  1 + (p.children as { children: unknown[] }[]).reduce((a, c) => a + count(c), 0);

describe('folding a generated Style A blank', () => {
  const m = foldModelFromSpec({ L: 3.5, W: 2.36, H: 4.14, unit: 'in' });

  it('produces a four-panel wrap plus a glue flap, a lid and a tuck', () => {
    const ids: string[] = [];
    const walk = (p: { id: string; children: { id: string; children: unknown[] }[] }) => {
      ids.push(p.id); p.children.forEach((c) => walk(c as never));
    };
    walk(m.root as never);
    for (const id of ['p1', 'p2', 'p3', 'p4', 'glue', 'lid', 'tuck']) expect(ids).toContain(id);
    expect(count(m.root as never)).toBeGreaterThan(10);
  });

  it('agrees with the flat blank it was folded from', () => {
    expect(m.blank.width).toBeCloseTo(12.496, 3);
    expect(m.blank.height).toBeCloseTo(9.29, 3);
  });

  it('every fold is 90 degrees - a carton, not an accordion', () => {
    const angles: number[] = [];
    const walk = (p: { foldDeg: number; children: unknown[] }) => {
      angles.push(p.foldDeg); (p.children as { foldDeg: number; children: unknown[] }[]).forEach(walk);
    };
    (m.root.children as never[]).forEach(walk);
    expect([...new Set(angles)]).toEqual([90]);
  });
});

describe('the checks earn their place', () => {
  it('FINDING: the golden case dust flaps collide by 0.08"', () => {
    // 2 x 1.79" of dust flap swinging into a 3.5" opening. The Style A
    // defaults were fitted to one die and do not scale - the mockup makes
    // that visible instead of leaving it buried in a spreadsheet.
    const m = foldModelFromSpec({ L: 3.5, W: 2.36, H: 4.14, unit: 'in' });
    const dust = m.checks.find((c) => c.what === 'dust flaps')!;
    expect(dust.severity).toBe('warn');
    expect(dust.detail).toContain('collide');
  });

  it('FINDING: a 10x10x5 box CANNOT be this construction - the bottom will not lock', () => {
    // Lock flaps reach 4.04" across a 10" opening. This is the geometric
    // proof of the tray hypothesis in docs/NESTING.md: the pastry box was
    // never a tuck-top carton, so the engine has been costing the wrong
    // box, not the wrong press.
    const m = foldModelFromSpec({ L: 10, W: 10, H: 5, unit: 'in' });
    const lock = m.checks.find((c) => c.what === 'bottom lock')!;
    expect(lock.severity).toBe('error');
    expect(lock.detail).toContain('will not lock');
  });

  it('passes a box the construction genuinely suits', () => {
    const m = foldModelFromSpec({ L: 3.5, W: 2.36, H: 4.14, unit: 'in' });
    expect(m.checks.filter((c) => c.severity === 'error')).toEqual([]);
    expect(m.checks.find((c) => c.what === 'lid reach')!.severity).toBe('ok');
    expect(m.checks.find((c) => c.what === 'blank width')!.severity).toBe('ok');
  });
});

describe.skipIf(!existsSync(DXF))('folding a die we MEASURED', () => {
  const a = analyzeDxf(readFileSync(DXF, 'utf8'), 'becf1110d.dxf');
  const m = foldModelFromDieline(a);

  it('recovers the box the file was generated from, through geometry alone', () => {
    // The filename says a=100 b=50 c=150 mm. Nothing read the filename.
    expect(m.box.L).toBeCloseTo(3.937, 2);   // 100 mm
    expect(m.box.W).toBeCloseTo(1.969, 2);   //  50 mm
    expect(m.box.H).toBeCloseTo(5.906, 2);   // 150 mm
  });

  it('says where it came from, so a measured model is never mistaken for a guess', () => {
    expect(m.measuredFrom).toBe('becf1110d.dxf');
  });

  it('confirms the wrap squares up - opposite panels match', () => {
    expect(m.checks.find((c) => c.what === 'opposite panels')!.severity).toBe('ok');
  });
});
