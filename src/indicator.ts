export interface HighLow {
  high: number;
  low: number;
}

export interface Candle extends HighLow {
  /** UTC bucket start, in milliseconds since the Unix epoch. */
  openTime: number;
}

function validate({ high, low }: HighLow) {
  if (!Number.isFinite(high) || !Number.isFinite(low) || high < low) {
    throw new RangeError('invalid candle high or low');
  }
}

/** Latest DeMarker for consecutive bars in chronological order. Null if both means are zero. */
export function demarker(bars: readonly HighLow[], period = 14): number | null {
  if (!Number.isSafeInteger(period) || period < 1) {
    throw new RangeError('period must be a positive integer');
  }
  if (bars.length <= period) throw new RangeError(`need at least ${period + 1} candles`);
  let previous = bars[bars.length - period - 1]!;
  validate(previous);
  let deMax = 0;
  let deMin = 0;
  for (let i = bars.length - period; i < bars.length; i++) {
    const current = bars[i]!;
    validate(current);
    deMax += Math.max(current.high - previous.high, 0);
    deMin += Math.max(previous.low - current.low, 0);
    previous = current;
  }
  // The two SMA divisors cancel in the ratio.
  const total = deMax + deMin;
  return total === 0 ? null : deMax / total;
}

export function exhaustion(value: number) {
  if (value > 0.7) return 'high';
  if (value < 0.3) return 'low';
  return 'none';
}

export type Windows = Map<number, Candle[]>;

/** Index complete, uninterrupted windows by their exclusive UTC close. */
export function closedWindows(bars: Candle[], step: number, now: number, period: number): Windows {
  const windows: Windows = new Map();
  const run: Candle[] = [];
  for (const bar of bars.sort((a, b) => a.openTime - b.openTime)) {
    if (!Number.isSafeInteger(bar.openTime) || bar.openTime < 0 || bar.openTime % step !== 0) {
      throw new Error('invalid or unaligned bucket start');
    }
    const close = bar.openTime + step;
    if (close > now) continue;
    validate(bar);
    const prev = run.at(-1);
    if (prev?.openTime === bar.openTime) {
      if (bar.low !== prev.low || bar.high !== prev.high) throw new Error('conflicting duplicate candle');
      continue;
    }
    if (prev && prev.openTime + step !== bar.openTime) run.length = 0;
    run.push(bar);
    if (run.length > period) windows.set(close, run.slice(-period - 1));
  }
  return windows;
}

export function commonClose(series: Windows[]): number | null {
  let latest = null;
  for (const close of series[0]?.keys() ?? []) {
    if (series.every(windows => windows.has(close))) latest = close;
  }
  return latest;
}
