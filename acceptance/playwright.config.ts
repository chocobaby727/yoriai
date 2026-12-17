import { defineConfig } from '@playwright/test';
import { loadContract } from './lib/contract.mjs';

// 試行のフォルダは scripts/run.mjs が YORIAI_APP_DIR に入れて渡す。
const appDir = process.env.YORIAI_APP_DIR;
if (!appDir) {
  throw new Error('npm test -- <試行のフォルダ> で実行する（YORIAI_APP_DIR が空）');
}
const app = loadContract(appDir);
const baseURL = `http://localhost:${app.port}`;

// テストは HTTP のリクエストだけを送る（Playwright の request を使い、ブラウザは起動しない）。
export default defineConfig({
  testDir: './tests',
  // どのテストも同じデータを使うので、1つずつ順に走らせる。
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 30_000,
  reporter: [['list'], ['json', { outputFile: 'reports/last.json' }]],
  use: { baseURL },
  webServer: {
    command: app.start,
    cwd: app.dir,
    // GET /boards が応答したら、起動したとみなす。
    url: `${baseURL}/boards`,
    env: { PORT: String(app.port) },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
