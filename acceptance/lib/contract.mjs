// 約束のファイル（<試行のフォルダ>/acceptance.json）を読み、中身を確かめる。
// 書き方は acceptance/README.md の「約束のファイル」を参照。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function loadContract(appDir) {
  const dir = resolve(appDir);
  const file = resolve(dir, 'acceptance.json');
  const c = JSON.parse(readFileSync(file, 'utf8'));
  const errors = [];
  if (typeof c.start !== 'string' || !c.start.trim()) errors.push('start（起動のコマンド）がない');
  if (!Number.isInteger(c.port) || c.port < 1 || c.port > 65535) errors.push('port（ポート番号）が 1〜65535 の整数でない');
  if (typeof c.reset !== 'string' || !c.reset.trim()) errors.push('reset（データを初期状態に戻すコマンド）がない');
  if (c.setup !== undefined && typeof c.setup !== 'string') errors.push('setup（依存を入れるコマンド）は文字列で書く');
  if (errors.length) throw new Error(`${file}: ${errors.join('、')}`);
  return { dir, start: c.start, port: c.port, reset: c.reset, setup: c.setup };
}
