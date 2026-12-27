import assert from 'node:assert/strict';
import test, { afterEach, before } from 'node:test';
import nock from 'nock';
import { compare, venues } from '../src/index.js';
import { close, mockCoinbase, mockMarkets, step } from './fixtures.js';

before(() => nock.disableNetConnect());
afterEach(() => {
  const pending = nock.pendingMocks();
  nock.cleanAll();
  assert.deepEqual(pending, []);
});

test('ten real SDKs normalize public candles and align to the delayed Coinbase close', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: close + step / 2 });
  mockMarkets();
  const report = await compare({ period: 2 });
  assert.equal(report.closeTime, '2026-04-15T11:00:00.000Z');
  assert.equal(report.lagBuckets, 1);
  assert.equal(report.results.length, 10);
  assert.deepEqual(report.results.map(r => r.venue), venues);
  for (const row of report.results) {
    assert.equal(row.value, row.venue === 'coinbase' ? 0.8 : 0.5, row.venue);
    assert.equal(row.exhaustion, row.venue === 'coinbase' ? 'high' : 'none');
  }
});

test('failed venue does not suppress successful readings or leak SDK response bodies', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: close + step / 2 });
  mockCoinbase();
  nock('https://api.bybit.com').get('/v5/market/kline').query(true)
    .reply(200, { retCode: 10001, retMsg: 'detail from server', result: {} });
  const { results } = await compare({ period: 2, venues: ['bybit', 'coinbase'] });
  assert.match(results[0]!.error!, /request|response/);
  assert.doesNotMatch(JSON.stringify(results), /detail from server/);
  assert.equal(results[1]!.value, 0.8);
});

test('ignores unconfirmed candles and returns an error for a flat window', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: close + step / 2 });
  const times = [-1, -2, -3].map(offset => close + offset * step);
  nock('https://api.gateio.ws').get('/api/v4/spot/candlesticks')
    .query(true).reply(200, times.map((ts, i) => [
      String(ts / 1000), '1', '11', '12', '10', '11', '1', i !== 0,
    ]));
  nock('https://www.okx.com').get('/api/v5/market/candles')
    .query(true).reply(200, { code: '0', msg: '', data: times.map((ts, i) => [
      String(ts), '11', String(15 - i), '10', '11', '1', '1', '1', i ? '1' : '0',
    ]) });
  for (const venue of ['gateio', 'okx'] as const) {
    const report = await compare({ period: 1, venues: [venue] });
    assert.equal(report.lagBuckets, 1);
    if (venue === 'gateio') assert.match(report.results[0]!.error!, /zero/);
    else assert.equal(report.results[0]!.value, 1);
  }
});

test('rejects invalid options before requests', async () => {
  await assert.rejects(compare({ venues: [] }), /venues/);
  await assert.rejects(compare({ venues: ['htx', 'htx'] }), /venues/);
  await assert.rejects(compare({ period: 201 }), /period/);
});

test('missing history never gets padded', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: close + step / 2 });
  mockCoinbase();
  const report = await compare({ venues: ['coinbase'] });
  assert.equal(report.closeTime, null);
  assert.match(report.results[0]!.error!, /15 consecutive/);
});

test('Coinbase uses the latest elapsed close with 15 newest-first bars and an open bar', async t => {
  const quarter = 900_000;
  t.mock.timers.enable({ apis: ['Date'], now: close + quarter / 2 });
  const candles = Array.from({ length: 16 }, (_, i) => ({
    start: String((close - i * quarter) / 1000),
    high: String(50 - i), low: String(i === 0 ? 1 : 10),
    open: '20', close: '20', volume: '2',
  }));
  nock('https://api.coinbase.com')
    .get('/api/v3/brokerage/market/products/ETH-USD/candles')
    .query({
      start: (close - 250 * quarter) / 1000, end: close / 1000 - 1,
      granularity: 'FIFTEEN_MINUTE', limit: 250,
    })
    .reply(200, { candles });
  const report = await compare({ asset: 'ETH', interval: '15m', venues: ['coinbase'] });
  assert.equal(report.period, 14);
  assert.equal(report.closeTime, new Date(close).toISOString());
  assert.equal(report.lagBuckets, 0);
  assert.equal(report.results[0]!.value, 1);
});
