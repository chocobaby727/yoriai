import { expect, test, type APIRequestContext, type APIResponse } from '@playwright/test';

// R1.0-03 スレッドの作成（spec/ph-1.0.md）の受け入れ条件 3 つ。
// API の形は spec/ph-1.0.md の「API」、誤りの形は spec/README.md の「API の誤りの形」（RFC 9457）。
// スレッドは板「読書」に作る。ほかの要求のテストは、スレッドが 0 件の板を別に使う。

const BOARD = '読書';
const VALIDATION_ERROR = 'https://yoriai.example/problems/validation-error';
const VALIDATION_ERROR_CODE = 'YBE-400-0001';

function token(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** 板「読書」の id を GET /boards から探す。 */
async function boardId(request: APIRequestContext): Promise<number> {
  const res = await request.get('/boards');
  expect(res.status(), 'GET /boards').toBe(200);
  const board = (await res.json()).boards?.find((b: { name: string }) => b.name === BOARD);
  expect(board, `GET /boards に板「${BOARD}」がない`).toBeTruthy();
  return board.id;
}

/** 板のスレッドの一覧。 */
async function threadsOf(request: APIRequestContext, id: number): Promise<{ id: number; title: string }[]> {
  const res = await request.get(`/boards/${id}/threads`);
  expect(res.status(), `GET /boards/${id}/threads`).toBe(200);
  return (await res.json()).threads;
}

/** 入力の誤り（エラーコード YBE-400-0001、RFC 9457）が返り、errors に pointer の要素があることを確かめる。 */
async function expectValidationError(res: APIResponse, pointer: string) {
  expect(res.status()).toBe(400);
  expect(res.headers()['yoriai-error-code'], 'ヘッダー Yoriai-Error-Code').toBe(VALIDATION_ERROR_CODE);
  expect(res.headers()['content-type'] ?? '').toMatch(/^application\/problem\+json/);
  const problem = await res.json();
  expect(problem.type).toBe(VALIDATION_ERROR);
  expect(problem.status).toBe(400);
  expect(problem.errors?.map((e: { pointer: string }) => e.pointer)).toContain(pointer);
}

/** タイトルを入れて送り、作られないことと、タイトルの誤りが返ることを確かめる。 */
async function expectRejected(request: APIRequestContext, title: string) {
  const id = await boardId(request);
  const before = await threadsOf(request, id);
  const res = await request.post(`/boards/${id}/threads`, {
    data: { name: '', title, body: `本文 ${token()}` },
  });
  await expectValidationError(res, '#/title');
  const after = await threadsOf(request, id);
  expect(after.length, 'スレッドが作られている').toBe(before.length);
}

test.describe('R1.0-03 スレッドの作成', () => {
  test('正しく送ると、201 で作ったスレッドが返り、送った本文が 1 番のレスになっている', async ({ request }) => {
    const id = await boardId(request);
    const title = `作成の確認 ${token()}`;
    const body = `最初の書き込み ${token()}\n2行目`;
    const res = await request.post(`/boards/${id}/threads`, {
      data: { name: '読書好き', title, body },
    });

    expect(res.status()).toBe(201);
    expect(res.headers()['content-type'] ?? '').toMatch(/^application\/json/);
    const created = await res.json();
    expect(created.thread.title).toBe(title);
    expect(created.thread.board_id).toBe(id);
    expect(created.posts).toHaveLength(1);
    expect(created.posts[0].number).toBe(1);
    expect(created.posts[0].body).toBe(body);

    // 作ったスレッドは、板のスレッドの一覧にも入っている。
    expect((await threadsOf(request, id)).map((t) => t.id)).toContain(created.thread.id);
  });

  test('タイトルが空のときは作られず、400 でタイトルの誤りが返る', async ({ request }) => {
    await expectRejected(request, '');
  });

  test('タイトルが 61 文字のときは作られず、400 でタイトルの誤りが返る', async ({ request }) => {
    const t = token();
    const title = t + 'あ'.repeat(61 - t.length);
    expect([...title]).toHaveLength(61);
    await expectRejected(request, title);
  });

  test('空白だけのタイトルは空として扱われる', async ({ request }) => {
    await expectRejected(request, '   ');
  });
});
