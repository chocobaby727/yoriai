// 判定の仕組みを確かめるための相手。ヨリアイの機能を何も持たず、どの URL にも同じ空のページを返す。
// これに走らせると、どのテストも落ちるはず（scripts/run.mjs の --expect-all-fail で確かめる）。
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 4999);
createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html lang="ja"><title>blank</title><p>実装はありません。</p></html>');
}).listen(port);
