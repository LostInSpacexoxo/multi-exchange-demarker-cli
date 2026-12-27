import nock from 'nock';

export const step = 3_600_000;
export const close = Date.parse('2026-04-15T12:00:00Z');
export const start = close - 250 * step;

export function mockCoinbase() {
  // At 12:30 the 12:00 candle is still forming. 11:00 is missing.
  const candles = [0, -3, -2, -4].map((offset, i) => ({
    start: String((close + offset * step) / 1000),
    high: ['900', '14', '16', '12'][i], low: ['7', '9', '9', '10'][i],
    open: '11', close: '11', volume: '1',
  }));
  nock('https://api.coinbase.com')
    .get('/api/v3/brokerage/market/products/BTC-USD/candles')
    .query({ start: start / 1000, end: close / 1000 - 1, granularity: 'ONE_HOUR', limit: 250 })
    .reply(200, { candles });
}

export function mockMarkets() {
  mockCoinbase();
  const data = [-1, -2, -3, -4].map((offset, i) => ({
    t: close + offset * step, h: ['17', '14', '14', '12'][i]!, l: ['2', '8', '9', '10'][i]!,
  }));
  const tuples = data.map(({ t, h, l }) => [String(t), '11', h, l, '11', '1', '1']);
  const gate = data.map(({ t, h, l }) => [String(t / 1000), '1', '11', h, l, '11', '1', 'true']);
  nock('https://api.gateio.ws').get('/api/v4/spot/candlesticks')
    .query({ currency_pair: 'BTC_USDT', interval: '1h', limit: 250 }).reply(200, gate);
  nock('https://api.kucoin.com').get('/api/v1/market/candles')
    .query({ symbol: 'BTC-USDT', type: '1hour', startAt: start / 1000, endAt: close / 1000 - 1 })
    .reply(200, { code: '200000', data: gate.map(row => row.slice(0, 7)) });
  const hyper = nock('https://api.hyperliquid.xyz');
  hyper.post('/info', { type: 'allPerpMetas' }).reply(200, [{ universe: [{ name: 'BTC', szDecimals: 5 }] }]);
  hyper.post('/info', { type: 'spotMeta' }).reply(200, { tokens: [], universe: [] });
  hyper.post('/info', { type: 'perpDexs' }).reply(200, [null]);
  hyper.post('/info', { type: 'candleSnapshot',
    req: { coin: 'BTC', interval: '1h', startTime: start, endTime: close - 1 } })
    .reply(200, data.map(row => ({ ...row, T: row.t + step - 1, i: '1h', s: 'BTC' })));
  nock('https://api.kraken.com').get('/0/public/OHLC')
    .query({ pair: 'XBTUSD', interval: 60, since: start / 1000 })
    .reply(200, { error: [], result: { last: close / 1000, XXBTZUSD:
      data.map(({ t, h, l }) => [t / 1000, '11', h, l, '11', '11', '1', 1]) } });
  nock('https://api-aws.huobi.pro').get('/market/history/kline')
    .query({ symbol: 'btcusdt', period: '60min', size: 250 })
    .reply(200, { status: 'ok', data: data.map(({ t, h, l }) => ({ id: t / 1000, high: +h, low: +l })) });
  nock('https://api.binance.com').get('/api/v3/klines')
    .query({ symbol: 'BTCUSDT', interval: '1h', limit: 250 })
    .reply(200, tuples.map(([t, ...rest]) => [Number(t), ...rest.slice(0, 5), Number(t) + step - 1, '1', 1, '1', '1', '0']));
  nock('https://api.bybit.com').get('/v5/market/kline')
    .query({ category: 'spot', symbol: 'BTCUSDT', interval: '60', limit: 250 })
    .reply(200, { retCode: 0, retMsg: 'OK', result: { list: tuples } });
  nock('https://www.okx.com').get('/api/v5/market/candles')
    .query({ instId: 'BTC-USDT', bar: '1H', limit: 250 })
    .reply(200, { code: '0', msg: '', data: tuples.map(row => [...row, '1', '1']) });
  nock('https://api.bitget.com').get('/api/v3/market/candles')
    .query({ category: 'SPOT', symbol: 'BTCUSDT', interval: '1H', limit: 250 })
    .reply(200, { code: '00000', msg: 'success', data: tuples });
}
