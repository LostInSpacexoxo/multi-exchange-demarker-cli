import assert from 'node:assert/strict';
import test from 'node:test';
import { demarker, exhaustion, closedWindows, commonClose } from '../src/indicator.js';

const start = { high: 12, low: 10 };
test('uses only positive high rises and low drops in the last N changes', () => {
  const bars = [{ high: 100, low: 90 }, start, { high: 16, low: 11 },
    { high: 14, low: 9 }, { high: 15, low: 7 }];
  assert.equal(demarker(bars, 3), 5 / 9);
  assert.equal(demarker([start, { high: 14, low: 11 }], 1), 1);
  assert.equal(demarker([start, { high: 11, low: 9 }], 1), 0);
  assert.equal(demarker([start, { high: 11, low: 11 }], 1), null);
});

test('default period requires 15 valid candles', () => {
  const bars = Array.from({ length: 15 }, (_, i) => ({ high: 12 + i, low: 10 }));
  assert.equal(demarker(bars), 1);
  assert.throws(() => demarker(bars.slice(1)), /15/);
  for (const n of [-1, 0, 1.1, NaN]) assert.throws(() => demarker(bars, n));
  assert.throws(() => demarker([start, { high: 1, low: 2 }], 1));
  assert.throws(() => demarker([start, { high: Infinity, low: 2 }], 1));
});

test('exhaustion thresholds are strict', () => {
  assert.deepEqual([0, .299, .3, .7, .701, 1].map(exhaustion),
    ['low', 'low', 'none', 'none', 'high', 'high']);
});

const bar = (openTime: number) => ({ openTime, ...start });
test('sorts, deduplicates, skips open bars and restarts after missing buckets', () => {
  const rows = [70, 60, 50, 40, 40, 20, 10, 0].map(bar);
  const windows = closedWindows(rows, 10, 75, 2);
  assert.deepEqual([...windows.keys()], [30, 70]);
  assert.deepEqual(windows.get(70), [bar(40), bar(50), bar(60)]);
  assert.throws(() => closedWindows([bar(1)], 10, 75, 2), /aligned/);
  assert.throws(() => closedWindows([bar(0), { ...bar(0), high: 13 }], 10, 75, 2), /conflicting/);
});

test('requires a common contiguous window, even if latest timestamps match', () => {
  const windows = (times: number[]) => closedWindows(times.map(bar), 10, 80, 2);
  const a = windows([0, 10, 20, 30, 40, 50, 60, 70]);
  const b = windows([0, 10, 20, 30, 40, 60, 70]);
  assert.equal(commonClose([a, b]), 50);
  assert.equal(commonClose([b, windows([50, 60, 70])]), null);
  assert.equal(commonClose([]), null);
});
