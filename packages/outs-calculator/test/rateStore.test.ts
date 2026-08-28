import { describe, it, expect } from 'vitest';
import { seedStore, setRate, setPaper, reviewDue, toRateBook, removeRate } from '../src/rateStore.js';
import { quoteJob } from '../src/quote.js';

describe('admin rate store', () => {
  it('seeds every engine rate, papers keyed by kind+thickness', () => {
    const s = seedStore();
    expect(Object.keys(s.rates).filter((k) => k.startsWith('paper:')).length).toBeGreaterThanOrEqual(5);
    expect(s.rates['gluingPerPc'].value).toBe(0.5);
    expect(s.rates['paper:Foldcoate 18 sand'].cadence).toBe('weekly');
    expect(s.rates['ctpPerPlate'].cadence).toBe('monthly');
  });

  it('records an audit entry on every change and re-confirms the date', () => {
    let s = seedStore();
    s = setRate(s, 'gluingPerPc', 0.7, 'Sam', 'gluer raised price');
    expect(s.rates['gluingPerPc'].value).toBe(0.7);
    expect(s.audit.at(-1)).toMatchObject({ by: 'Sam', key: 'gluingPerPc', from: 0.5, to: 0.7 });
    expect(s.rates['gluingPerPc'].stale).toBe(false);
  });

  it('admin adds a new paper stock by kind and thickness', () => {
    let s = seedStore();
    s = setPaper(s, 'Foldcoate 22 sand', 28.75, 'Sam');
    expect(toRateBook(s).paperPerLarge['Foldcoate 22 sand'].value).toBe(28.75);
  });

  it('flags rates past their review cadence as due, and stale in quotes', () => {
    const s = seedStore();
    const due = reviewDue(s, '2027-01-01');           // a year later
    expect(due[0].dueInDays).toBeLessThan(0);          // overdue
    const book = toRateBook(s, '2027-01-01');
    expect(book.ctpPerPlate.stale).toBe(true);         // auto-stale, nobody had to remember
  });

  it('a freshly confirmed rate is NOT stale, and drives the quote', () => {
    let s = seedStore();
    s = setPaper(s, 'Foldcoate 18 sand', 26.5, 'Sam', 'weekly supplier call');
    const q = quoteJob({
      spec: { L: 3.5, W: 2.4, H: 4.1, unit: 'in' }, quantity: 5000,
      material: 'Foldcoate 18 sand', layout: { upsPerRunning: 3, bedLength: 27, bedWidth: 15.5 },
      newDie: false, rates: toRateBook(s),
    });
    expect(q.staleRateWarnings.some((w) => w.includes('Foldcoate 18 sand'))).toBe(false);
    const paperLine = q.lines.find((l) => l.name === 'Paper')!;
    expect(paperLine.detail).toContain('26.5');
  });

  it('removing a stock takes it out of the quote wizard', () => {
    let s = seedStore();
    s = removeRate(s, 'paper:Carrier 20', 'Sam');
    expect(toRateBook(s).paperPerLarge['Carrier 20']).toBeUndefined();
    expect(s.audit.at(-1)?.reason).toBe('removed');
  });
});
