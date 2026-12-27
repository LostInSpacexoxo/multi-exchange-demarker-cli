#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { compare, venues, type Asset, type Interval, type Report, type Venue } from './index.js';

function table(report: Report): string {
  const { asset, interval, period, closeTime, lagBuckets, results } = report;
  const time = closeTime ? `close ${closeTime}  lag ${lagBuckets} bucket${lagBuckets === 1 ? "" : "s"}` : 'no shared close';
  const lines = [
    `${asset}  ${interval}  DeMarker(${period})  ${time}`,
    'Venue         Market      DeMarker  Exhaustion',
  ];
  for (const row of results) {
    const market = `${row.venue.padEnd(14)}${row.symbol.padEnd(12)}`;
    const reading = row.value === null
      ? `ERROR     ${row.error}`
      : `${row.value.toFixed(4)}    ${row.exhaustion}`;
    lines.push(market + reading);
  }
  return lines.join('\n');
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: 'boolean', short: 'h' },
      asset: { type: 'string' },
      interval: { type: 'string' },
      period: { type: 'string' },
      venues: { type: 'string' },
      json: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(`Usage: demarker [options]

Compare public candles at the latest shared UTC close.
  --asset BTC|ETH      Base asset (default BTC)
  --interval 5m|15m|1h Candle duration (default 1h)
  --period N           Changes per reading, 1 to 200 (default 14)
  --venues LIST        Comma-separated venues (default all)
  --json               Print JSON
  -h, --help           Show this help

Venues: ${venues.join(', ')}`);
    return;
  }
  const report = await compare({
    asset: values.asset?.toUpperCase() as Asset | undefined,
    interval: values.interval as Interval | undefined,
    period: values.period === undefined ? undefined : Number(values.period),
    venues: values.venues?.split(',') as Venue[] | undefined,
  });
  console.log(values.json ? JSON.stringify(report) : table(report));
  if (report.results.some(row => row.value === null)) process.exitCode = 1;
}

main().catch(error => {
  console.error(`demarker: ${error.message}`);
  process.exitCode = 2;
});
