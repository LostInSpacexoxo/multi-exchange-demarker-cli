# multi-exchange-demarker-cli

Compare DeMarker on the same closed candle across ten public markets. This
Node.js CLI and ESM library uses public REST data only. It needs no credentials
and has no order or account commands.

## Install and run

Use Node.js 22.12 or newer and npm. From the repository root, build and run
the CLI locally.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands read public production market data. The first uses BTC,
one-hour buckets, a period of 14 and all ten venues.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --interval 15m --period 20 --venues coinbase,kraken --json
```

To install the local release in a separate project, run the following from the
repository root after `npm ci`. The package includes TypeScript declarations.

```sh
npm pack
mkdir -p .scratch/consumer
cd .scratch/consumer
npm init -y
npm install ../../multi-exchange-demarker-cli-0.1.0.tgz
npx --no-install demarker --help
npx --no-install demarker --venues coinbase,bybit
```

| Option | Values | Default |
| --- | --- | --- |
| `--asset` | `BTC`, `ETH` | `BTC` |
| `--interval` | `5m`, `15m`, `1h` | `1h` |
| `--period` | Integer from 1 to 200 | `14` |
| `--venues` | Comma-separated venue IDs from the SDK table | All |
| `--json` | Print an unrounded JSON report | Table |
| `-h`, `--help` | Show usage and exit | |

## Reproduce an offline comparison

From the repository root after building, preload the fixed clock and mock
HTTP responses. The real SDKs handle the requests and responses. The example
blocks outbound connections.

```sh
node --import tsx --import ./test/demo.ts dist/cli.js --period 2
```

Actual CLI output with these fixtures follows. Coinbase lacks the bucket
ending at 12:00 UTC, so every row uses 11:00 UTC.

```text
BTC  1h  DeMarker(2)  close 2026-04-15T11:00:00.000Z  lag 1 bucket
Venue         Market      DeMarker  Exhaustion
gateio        BTC_USDT    0.5000    none
kucoin        BTC-USDT    0.5000    none
coinbase      BTC-USD     0.8000    high
hyperliquid   BTC-PERP    0.5000    none
kraken        XBTUSD      0.5000    none
htx           btcusdt     0.5000    none
binance       BTCUSDT     0.5000    none
bybit         BTCUSDT     0.5000    none
okx           BTC-USDT    0.5000    none
bitget        BTCUSDT     0.5000    none
```

## Reading the results

For a period of N changes, each window needs N+1 consecutive candles.
For each adjacent pair the calculation uses

```text
DeMax = max(high - previousHigh, 0)
DeMin = max(previousLow - low, 0)
DeMarker = SMA(DeMax, N) / (SMA(DeMax, N) + SMA(DeMin, N))
```

A value strictly above 0.7 flags `high` exhaustion and one strictly below
0.3 flags `low`. The endpoints count as `none`. Flags use the unrounded
value. If both averages are zero the reading is undefined.

The comparison takes one clock snapshot, normalizes timestamps to UTC,
sorts by bucket start and ignores forming or unconfirmed candles. It
collapses identical duplicates and rejects conflicting highs or lows.
A missing bucket breaks the sequence. From the requested history
(250 buckets), the comparison picks the latest close with a complete
window on every venue that supplied at least one such window.
`closeTime` is the exclusive end in UTC. `lagBuckets` counts intervals
between that close and the latest elapsed boundary. A positive lag means
the readings are older than the most recently closed bucket.

An unavailable venue gets a null value and an error. Other venues can
still be compared. If complete windows have no common close, the report
has no readings and `closeTime` is null. Exit codes are 0 for success,
1 for any unavailable reading and 2 for invalid arguments.

## ESM

After installing the package, save this as `example.mjs` and run
`node example.mjs`. The first calculation uses local data. The comparison
reads public markets.

```js
import { compare, demarker, exhaustion } from 'multi-exchange-demarker-cli';

const value = demarker([{ high: 12, low: 10 }, { high: 15, low: 9 }], 1);
if (value !== null) console.log(value, exhaustion(value)); // 0.75 high

const report = await compare({ venues: ['coinbase', 'kraken'] });
console.log(report.closeTime, report.results);
```

`demarker(bars, period = 14)` expects consecutive highs and lows in
chronological order. It uses the last period+1 entries and returns
`null` for a zero denominator. `compare(options)` handles timestamps
and gaps for SDK data. It accepts the same asset, interval and period as
the CLI and an array of venue IDs.

## Markets and SDKs

This project uses the Siebly SDKs because their typed clients make it easy
to check interval names, request parameters and response fields. The SDKs
handle request serialization and provide signing for authenticated calls.
These public reads require no signing. The CLI leaves SDK broker and
referral settings unchanged.

Most markets are spot pairs. Hyperliquid uses the native perpetual.
Prices can differ across instruments and quote currencies.

| Venue ID | BTC market | npm | GitHub |
| --- | --- | --- | --- |
| gateio | BTC_USDT | [gateio-api](https://www.npmjs.com/package/gateio-api) | [Source](https://github.com/sieblyio/gateio-api) |
| kucoin | BTC-USDT | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [Source](https://github.com/sieblyio/kucoin-api) |
| coinbase | BTC-USD | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [Source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | BTC-PERP | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | XBTUSD | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [Source](https://github.com/sieblyio/kraken-api) |
| htx | btcusdt | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [Source](https://github.com/sieblyio/htx-api) |
| binance | BTCUSDT | [binance](https://www.npmjs.com/package/binance) | [Source](https://github.com/sieblyio/binance) |
| bybit | BTCUSDT | [bybit-api](https://www.npmjs.com/package/bybit-api) | [Source](https://github.com/sieblyio/bybit-api) |
| okx | BTC-USDT | [okx-api](https://www.npmjs.com/package/okx-api) | [Source](https://github.com/sieblyio/okx-api) |
| bitget | BTCUSDT | [bitget-api](https://www.npmjs.com/package/bitget-api) | [Source](https://github.com/sieblyio/bitget-api) |

## Checks

From the repository root, run the following. The package check uses
`tar` and npm registry access to scan the archive for potential secrets
and private paths, install it in isolation and exercise both entry points.

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

`npm run test:live` skips unless explicitly enabled. The following command
contacts all ten public production venues, prints PASS or FAIL per venue
and exits nonzero on any failure, including a lag exceeding one bucket.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

## License

[MIT](LICENSE)
