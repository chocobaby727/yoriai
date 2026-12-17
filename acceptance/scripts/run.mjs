// 使い方：npm test -- <試行のフォルダ> [--setup] [--expect-all-fail] [Playwright に渡す引数...]
//   --setup           約束のファイルの setup を先に実行する（CI で使う）
//   --expect-all-fail すべてのテストが落ちたら成功とする（実装のない相手で、テストが実際に走るかを確かめる）
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContract } from '../lib/contract.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a === '--setup' || a === '--expect-all-fail'));
const rest = args.filter((a) => !flags.has(a));
const appDir = rest.shift();
if (!appDir) {
  console.error('使い方：npm test -- <試行のフォルダ> [--setup] [--expect-all-fail]');
  process.exit(2);
}
const app = loadContract(appDir);

function sh(label, cmd) {
  console.log(`[${label}] (${app.dir}) ${cmd}`);
  const r = spawnSync(cmd, { cwd: app.dir, shell: true, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`[${label}] が失敗した（終了コード ${r.status}）`);
    process.exit(1);
  }
}

if (flags.has('--setup') && app.setup) sh('setup', app.setup);
sh('reset', app.reset);

const reportFile = resolve(root, 'reports/last.json');
rmSync(reportFile, { force: true });
const pw = spawnSync('npx', ['playwright', 'test', ...rest], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, YORIAI_APP_DIR: app.dir },
});

if (!flags.has('--expect-all-fail')) process.exit(pw.status ?? 1);

// 実装のない相手に走らせたときの確かめ：テストが1つ以上走り、そのすべてが落ちたか。
const report = JSON.parse(readFileSync(reportFile, 'utf8'));
const s = report.stats ?? {};
const total = (s.expected ?? 0) + (s.unexpected ?? 0) + (s.flaky ?? 0) + (s.skipped ?? 0);
if ((report.errors ?? []).length > 0) {
  console.error('テストより前の段階で失敗した（起動やテストの読み込み）。上の出力を見る。');
  process.exit(1);
}
if (total === 0 || s.unexpected !== total) {
  console.error(`期待と違う：${total} 個のうち、落ちたのは ${s.unexpected ?? 0} 個`);
  process.exit(1);
}
console.log(`期待どおり：${total} 個のテストが走り、すべて落ちた`);
