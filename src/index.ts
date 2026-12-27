import { closedWindows, commonClose, demarker, exhaustion, type Windows } from './indicator.js';
import { fetchCandles, instruments, intervals, venues, type Asset, type Interval, type Venue } from './markets.js';

export { demarker, exhaustion, type HighLow } from './indicator.js';
export { venues, type Asset, type Interval, type Venue } from './markets.js';

export interface Options {
  asset?: Asset;
  interval?: Interval;
  period?: number;
  venues?: readonly Venue[];
}

export type Reading = { venue: Venue; symbol: string } & (
  | { value: number; exhaustion: ReturnType<typeof exhaustion>; error?: never }
  | { value: null; exhaustion: null; error: string }
);

export interface Report {
  asset: Asset;
  interval: Interval;
  period: number;
  closeTime: string | null;
  lagBuckets: number | null;
  results: Reading[];
}

export async function compare({
  asset = 'BTC', interval = '1h', period = 14, venues: selected = venues,
}: Options = {}): Promise<Report> {
  if (asset !== 'BTC' && asset !== 'ETH') throw new RangeError('asset must be BTC or ETH');
  if (!Object.hasOwn(intervals, interval)) throw new RangeError('interval must be 5m, 15m or 1h');
  if (!Number.isInteger(period) || period < 1 || period > 200) {
    throw new RangeError('period must be an integer from 1 to 200');
  }
  if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length ||
      selected.some(v => !venues.includes(v))) {
    throw new RangeError(`select unique venues from ${venues.join(', ')}`);
  }

  const step = intervals[interval].minutes * 60_000;
  const close = Math.floor(Date.now() / step) * step;
  const symbols = instruments(asset);
  const series = await Promise.all(selected.map(async (venue: Venue) => {
    const symbol = symbols[venue];
    let windows: Windows = new Map();
    let error = 'public request failed or invalid response';
    try {
      const bars = await fetchCandles(venue, symbol, interval, close);
      windows = closedWindows(bars, step, close, period);
      error = windows.size ? 'no common close' : `need ${period + 1} consecutive closed candles`;
    } catch {
      // SDK errors can include the entire request configuration. Only return a safe summary.
    }
    return { venue, symbol, windows, error };
  }));

  const shared = commonClose(series.map(s => s.windows).filter(w => w.size));
  const results = series.map(({ venue, symbol, windows, error }): Reading => {
    const bars = shared === null ? undefined : windows.get(shared);
    if (!bars) return { venue, symbol, value: null, exhaustion: null, error };
    const value = demarker(bars, period);
    if (value === null) {
      return { venue, symbol, value, exhaustion: null, error: 'both averages are zero' };
    }
    return { venue, symbol, value, exhaustion: exhaustion(value) };
  });
  return {
    asset, interval, period,
    closeTime: shared === null ? null : new Date(shared).toISOString(),
    lagBuckets: shared === null ? null : (close - shared) / step,
    results,
  };
}
