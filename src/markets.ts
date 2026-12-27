import { RestClient as Gate } from 'gateio-api';
import { SpotClient as Kucoin } from 'kucoin-api';
import { CBAdvancedTradeClient as Coinbase } from 'coinbase-api';
import { RestClient as Hyperliquid } from '@siebly/hyperliquid-api';
import { SpotClient as Kraken } from '@siebly/kraken-api';
import { SpotClient as Htx } from '@siebly/htx-api';
import { MainClient as Binance } from 'binance';
import { RestClientV5 as Bybit } from 'bybit-api';
import { RestClient as Okx } from 'okx-api';
import { RestClientV3 as Bitget } from 'bitget-api';
import type { Candle } from './indicator.js';

export const venues = [
  'gateio', 'kucoin', 'coinbase', 'hyperliquid', 'kraken',
  'htx', 'binance', 'bybit', 'okx', 'bitget',
] as const;
export type Venue = typeof venues[number];
export type Asset = 'BTC' | 'ETH';

export const intervals = {
  '5m': { minutes: 5, kucoin: '5min', coinbase: 'FIVE_MINUTE', bybit: '5', bar: '5m' },
  '15m': { minutes: 15, kucoin: '15min', coinbase: 'FIFTEEN_MINUTE', bybit: '15', bar: '15m' },
  '1h': { minutes: 60, kucoin: '1hour', coinbase: 'ONE_HOUR', bybit: '60', bar: '1H' },
} as const;
export type Interval = keyof typeof intervals;

function numeric(value: unknown): number {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

function candle(time: unknown, high: unknown, low: unknown, scale = 1): Candle {
  return { openTime: numeric(time) * scale, high: numeric(high), low: numeric(low) };
}

function ohlc(row: readonly unknown[]): Candle {
  return candle(row[0], row[2], row[3]);
}

const limit = 250;
const network = { timeout: 12_000 };

export function instruments(asset: Asset) {
  return {
    gateio: `${asset}_USDT`,
    kucoin: `${asset}-USDT`,
    coinbase: `${asset}-USD`,
    hyperliquid: `${asset}-PERP`,
    kraken: asset === 'BTC' ? 'XBTUSD' : 'ETHUSD',
    htx: `${asset}usdt`.toLowerCase(),
    binance: `${asset}USDT`,
    bybit: `${asset}USDT`,
    okx: `${asset}-USDT`,
    bitget: `${asset}USDT`,
  };
}

export async function fetchCandles(
  venue: Venue, symbol: string, interval: Interval, close: number,
): Promise<Candle[]> {
  const config = intervals[interval];
  const start = close - limit * config.minutes * 60_000;
  const startAt = start / 1000;
  const endAt = close / 1000 - 1;
  switch (venue) {
    case 'gateio': {
      const rows = await new Gate({}, network).getSpotCandles({ currency_pair: symbol, interval, limit });
      return rows.filter(row => row[7] == null || String(row[7]) === 'true')
        .map(row => candle(row[0], row[3], row[4], 1000));
    }
    case 'kucoin': {
      const { data } = await new Kucoin({}, network).getKlines({ symbol, type: config.kucoin, startAt, endAt });
      return data.map(row => candle(row[0], row[3], row[4], 1000));
    }
    case 'coinbase': {
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: symbol, start: String(startAt), end: String(endAt), granularity: config.coinbase, limit,
      });
      return candles.map(row => candle(row.start, row.high, row.low, 1000));
    }
    case 'hyperliquid': {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: symbol.split('-')[0]!, interval, startTime: start, endTime: close - 1,
      });
      return rows.map(row => candle(row.t, row.h, row.l));
    }
    case 'kraken': {
      const { result } = await new Kraken({}, network).getCandles({
        pair: symbol, interval: config.minutes, since: startAt,
      });
      // Kraken may return a canonical pair key different from the requested alias.
      for (const rows of Object.values(result)) {
        if (Array.isArray(rows)) return rows.map(row => candle(row[0], row[2], row[3], 1000));
      }
      return [];
    }
    case 'htx': {
      const { data } = await new Htx({}, network).getKlines({
        symbol, period: `${config.minutes}min`, size: limit,
      });
      return data.map(row => candle(row.id, row.high, row.low, 1000));
    }
    case 'binance': {
      const rows = await new Binance({}, network).getKlines({ symbol, interval, limit });
      return rows.map(ohlc);
    }
    case 'bybit': {
      const { retCode, result } = await new Bybit({}, network).getKline({
        symbol, category: 'spot', interval: config.bybit, limit,
      });
      if (retCode !== 0) throw new Error('Bybit request failed');
      return result.list.map(ohlc);
    }
    case 'okx': {
      const rows = await new Okx({}, network).getCandles({
        instId: symbol, bar: config.bar, limit: String(limit),
      });
      return rows.filter(row => row[8] === '1').map(ohlc);
    }
    case 'bitget': {
      const { code, data } = await new Bitget({}, network).getCandles({
        symbol, category: 'SPOT', interval: config.bar, limit: String(limit),
      });
      if (code !== '00000') throw new Error('Bitget request failed');
      return data.map(ohlc);
    }
  }
}
