import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const scratch = resolve('.scratch');
mkdirSync(scratch, { recursive: true });
const dir = mkdtempSync(join(scratch, 'package-'));
const env = { ...process.env, TMPDIR: dir, NODE_PATH: '' };
const run = (cmd, args, cwd = dir) => execFileSync(cmd, args, { cwd, env, encoding: 'utf8' });
const npm = (args, cwd) => run(process.execPath, [process.env.npm_execpath, ...args], cwd);

const forbidden = [
  /[\\/](?:home|Users|workspace|private[\\/]var|tmp|root)[\\/]/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:api[_-]?key|password|passphrase|secret|token|_authToken)["']?\s*[:=]\s*["']?[^\s"']{6,}/i,
  /(?:gh[pousr]_|github_pat_|npm_|AKIA)[A-Za-z0-9_]{16,}/,
  /https?:\/\/[^\s/]+:[^\s/]+@/,
];

try {
  const root = process.cwd();
  npm(['run', 'build'], root);
  const [pack] = JSON.parse(npm(['pack', '--json', '--ignore-scripts', '--pack-destination', dir], root));
  const archive = join(dir, pack.filename);
  for (const { path } of pack.files) {
    assert.match(path, /^(LICENSE|README\.md|package\.json|dist\/(cli|index|indicator|markets)\.(js|d\.ts))$/);
    const contents = run('tar', ['-xOzf', archive, `package/${path}`]);
    if (contents.includes(root) || forbidden.some(pattern => pattern.test(contents))) {
      throw new Error(`Potential secret or private path in ${path}`);
    }
  }
  console.log(`PASS scanned ${pack.files.length} files in ${pack.filename}`);

  writeFileSync(join(dir, 'package.json'), '{"private":true,"type":"module"}');
  npm(['install', '--ignore-scripts', '--no-audit', '--no-fund', '--omit=dev', archive]);
  npm(['ls', '--all', '--omit=dev']);
  // Block module fallback to the checkout's node_modules.
  const permission = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
  const sandbox = [permission, `--allow-fs-read=${dir}`];
  run(process.execPath, [...sandbox, '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { compare, demarker, venues } from 'multi-exchange-demarker-cli';
    assert.equal(typeof compare, 'function');
    assert.equal(venues.length, 10);
    assert.equal(demarker([{ high: 12, low: 10 }, { high: 15, low: 9 }], 1), 0.75);
  `]);
  const bin = join(dir, 'node_modules', '.bin', 'demarker');
  assert.match(run(bin, ['--help']), /Usage: demarker/);
  console.log('PASS isolated production install, ESM import, calculation and CLI');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
