import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function run(...args: string[]) {
  return spawnSync(process.execPath, [
    '--import', 'tsx', '--import', './test/demo.ts', './src/cli.ts', ...args,
  ], { encoding: 'utf8' });
}

test('CLI reports common UTC close, lag, values and flags', () => {
  const { status, stdout, stderr } = run('--period', '2');
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-04-15T11:00:00.000Z.*lag 1/);
  assert.match(stdout, /coinbase\s+BTC-USD\s+0\.8000\s+high/);
});

test('JSON contains only the requested venues in order', () => {
  const { status, stdout } = run('--period', '2', '--venues', 'coinbase,kraken', '--json');
  assert.equal(status, 0);
  assert.deepEqual(JSON.parse(stdout).results, [
    { venue: 'coinbase', symbol: 'BTC-USD', value: 0.8, exhaustion: 'high' },
    { venue: 'kraken', symbol: 'XBTUSD', value: 0.5, exhaustion: 'none' },
  ]);
});

test('data failure and usage errors have distinct exit codes', () => {
  const failure = run('--venues', 'coinbase');
  assert.equal(failure.status, 1);
  assert.match(failure.stdout, /15 consecutive/);
  const invalid = run('--period', '2.1');
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /period/);
  assert.equal(run('--venues', 'unknown').status, 2);
});
