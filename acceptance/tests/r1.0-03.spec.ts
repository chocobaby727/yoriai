import { expect, test, type Locator, type Page } from '@playwright/test';

// R1.0-03 スレッドの作成（spec/ph-1.0.md）の受け入れ条件 4 つ。
// このテストが画面に求めること（ラベルの名前など）は acceptance/README.md の「画面の決まり」に書いた。
// スレッドは板「読書」に作る。ほかの要求のテストは、スレッドが 0 件の板を別に使う。

const BOARD = '読書';

function token(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** 板の画面のスレッド作成の入力欄。タイトルの入力欄を含む form の中から探す。 */
function threadForm(page: Page) {
  const form = page.locator('form').filter({ has: page.getByLabel('タイトル') });
  return {
    name: form.getByLabel('名前'),
    title: form.getByLabel('タイトル'),
    body: form.getByLabel('本文'),
    submit: form.getByRole('button'),
  };
}

/** トップ画面から板「読書」を開き、その URL を返す。 */
async function openBoard(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByRole('link', { name: BOARD, exact: true }).click();
  await expect(threadForm(page).title).toBeVisible();
  return page.url();
}

/** 板の画面を開き直し、リンクの数を数える。スレッドが1つ増えれば、リンクも1つ増える。 */
async function countLinksOnBoard(page: Page, boardUrl: string): Promise<number> {
  await page.goto(boardUrl);
  await expect(threadForm(page).title).toBeVisible();
  return page.getByRole('link').count();
}

/** 入力欄に aria-describedby か aria-errormessage で結び付けた文。 */
function linkedText(field: Locator): Promise<string> {
  return field.evaluate((el) =>
    ['aria-describedby', 'aria-errormessage']
      .flatMap((attr) => (el.getAttribute(attr) ?? '').split(/\s+/))
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      .join(' ')
      .trim(),
  );
}

/** 送る前にはなかった理由の文が、送った後に入力欄に結び付いて表示されることを確かめる。 */
async function expectReasonShown(page: Page, before: string) {
  const title = threadForm(page).title;
  await expect
    .poll(() => linkedText(title), {
      message: 'タイトルの入力欄に、理由の文が結び付いて表示されていない（README の「画面の決まり」を参照）',
    })
    .not.toBe(before);
  expect(await linkedText(title)).not.toBe('');
}

/** タイトルを入れて送り、作られないこと（板のリンクの数が変わらないこと）と、理由が表示されることを確かめる。 */
async function expectRejected(page: Page, titleValue: string) {
  const boardUrl = await openBoard(page);
  const before = await countLinksOnBoard(page, boardUrl);
  const f = threadForm(page);
  const reasonBefore = await linkedText(f.title);
  await f.title.fill(titleValue);
  await f.body.fill(`本文 ${token()}`);
  await f.submit.click();
  await expectReasonShown(page, reasonBefore);
  expect(await countLinksOnBoard(page, boardUrl), 'スレッドが作られている').toBe(before);
}

test.describe('R1.0-03 スレッドの作成', () => {
  test('正しく入力して送ると、作ったスレッドの画面に移る', async ({ page }) => {
    await openBoard(page);
    const title = `作成の確認 ${token()}`;
    const body = `最初の書き込み ${token()}`;
    const f = threadForm(page);
    await f.name.fill('読書好き');
    await f.title.fill(title);
    await f.body.fill(body);
    await f.submit.click();

    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByText(body)).toBeVisible();
    // 板の画面（スレッド作成の入力欄がある画面）からは離れている。
    await expect(page.getByLabel('タイトル')).toHaveCount(0);
  });

  test('タイトルが空のときは作られず、入力欄の近くに理由が表示される', async ({ page }) => {
    await expectRejected(page, '');
  });

  test('タイトルが 61 文字のときは作られず、入力欄の近くに理由が表示される', async ({ page }) => {
    const t = token();
    const title = t + 'あ'.repeat(61 - t.length);
    expect([...title]).toHaveLength(61);
    await expectRejected(page, title);
    // 60 文字に切り詰めて作った場合も、作られたとみなす。
    await expect(page.getByRole('link', { name: t })).toHaveCount(0);
  });

  test('エラーで戻ったとき、入力していた内容が消えていない', async ({ page }) => {
    await openBoard(page);
    const t = token();
    const name = `名前${t}`.slice(0, 20);
    const title = t + 'い'.repeat(61 - t.length);
    const body = `残っているはずの本文 ${token()}\n2行目`;
    const f = threadForm(page);
    const reasonBefore = await linkedText(f.title);
    await f.name.fill(name);
    await f.title.fill(title);
    await f.body.fill(body);
    await f.submit.click();
    await expectReasonShown(page, reasonBefore);

    await expect(f.name).toHaveValue(name);
    await expect(f.title).toHaveValue(title);
    await expect(f.body).toHaveValue(body);
  });

  test('空白だけのタイトルは空として扱われる', async ({ page }) => {
    await expectRejected(page, '   ');
  });
});
