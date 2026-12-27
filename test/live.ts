import { compare } from '../src/index.js';

if (process.env.RUN_LIVE_TESTS !== '1') {
  console.log('SKIP live reads (requires RUN_LIVE_TESTS=1)');
} else {
  const report = await compare();
  for (const row of report.results) {
    if (row.value === null || !Number.isFinite(row.value) || row.value < 0 || row.value > 1 ||
        report.lagBuckets === null || report.lagBuckets > 1) {
      console.error(`FAIL ${row.venue} ${row.error ?? 'invalid or stale comparison'}`);
      process.exitCode = 1;
    } else {
      console.log(`PASS ${row.venue} ${row.symbol} ${report.closeTime} ${row.value.toFixed(4)} ${row.exhaustion}`);
    }
  }
}
