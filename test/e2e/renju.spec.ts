import { expect, test } from '@playwright/test';
import {
  cell,
  col,
  expectAllowed,
  expectForbidden,
  keepVideo,
  linger,
  openHome,
  place,
  playAlternating,
  row,
} from './helpers';

/** 흑이 둘 동안 백이 둘 "아무 의미 없는" 자리: 왼쪽 끝 세로줄에 한 칸씩 띄워서 둔다 */
const filler = (n: number) => col(0, Array.from({ length: n }, (_, i) => i * 2));
/** 백이 둘 동안 흑이 둘 자리: 오른쪽 끝 세로줄 */
const fillerRight = (n: number) => col(14, Array.from({ length: n }, (_, i) => i * 2));

test.describe('렌주룰 - 둘이서 두기', () => {
  test.beforeEach(async ({ page }) => {
    await openHome(page, '렌주룰');
    await page.getByRole('button', { name: /둘이서 두기/ }).click();
    await expect(page.locator('.board')).toBeVisible();
    await expect(page.locator('.hint')).toHaveText('렌주룰');
  });

  test.afterEach(async ({ page }, testInfo) => {
    await keepVideo(page, `${testInfo.title}${testInfo.status === 'passed' ? '' : ' (실패)'}`);
  });

  test('33: 열린 3이 두 개 생기는 자리는 흑이 둘 수 없다', async ({ page }) => {
    const black = [...row(7, [5, 6]), ...col(7, [5, 6])];
    await playAlternating(page, black, filler(4));

    await expect(page.locator('.status')).toHaveText('흑 차례');
    await expectForbidden(page, { x: 7, y: 7 });
    await cell(page, { x: 7, y: 7 }).hover({ force: true });
    await linger(page);

    // 다른 자리에는 정상적으로 둘 수 있다
    await place(page, { x: 10, y: 10 }, 'black');
    // 백 차례에는 같은 자리가 금수가 아니다
    await expectAllowed(page, { x: 7, y: 7 });
    await place(page, { x: 7, y: 7 }, 'white');
    await linger(page);
  });

  test('44: 4가 두 개 생기는 자리는 흑이 둘 수 없다', async ({ page }) => {
    const black = [...row(7, [4, 5, 6]), ...col(7, [4, 5, 6])];
    await playAlternating(page, black, filler(6));

    await expectForbidden(page, { x: 7, y: 7 });
    await linger(page);
  });

  test('44: 한 줄 안에서 4가 두 개 생기는 자리(X_XXX_X)도 금수', async ({ page }) => {
    await playAlternating(page, row(7, [3, 5, 7, 9]), filler(4));

    await expectForbidden(page, { x: 6, y: 7 });
    await linger(page);
  });

  test('장목: 6목 이상이 되는 자리는 흑이 둘 수 없다', async ({ page }) => {
    await playAlternating(page, row(7, [2, 3, 4, 6, 7]), filler(5));

    await expectForbidden(page, { x: 5, y: 7 });
    await linger(page);
  });

  test('43은 허용되고, 흑은 정확히 5목이면 승리한다', async ({ page }) => {
    const black = [...row(7, [4, 5, 6]), ...col(7, [5, 6])];
    await playAlternating(page, black, filler(5));

    // 43 자리: 금수가 아니다
    await expectAllowed(page, { x: 7, y: 7 });
    await place(page, { x: 7, y: 7 }, 'black'); // 가로 4 + 세로 3
    await place(page, { x: 0, y: 12 }, 'white');
    await place(page, { x: 8, y: 7 }, 'black'); // 가로 4~8 정확히 5목

    await expect(page.locator('.status')).toHaveText('흑 승리! 오목 완성');
    await expect(page.locator('.stone.win')).toHaveCount(5);
    await linger(page, 2500);
  });

  test('백은 금수가 없고 장목(6목)으로도 승리한다', async ({ page }) => {
    // 흑 먼저 → 흑은 오른쪽 끝에, 백은 가운데 가로줄에
    const white = row(7, [2, 3, 4, 6, 7, 5]);
    await playAlternating(page, fillerRight(6), white);

    await expect(page.locator('.status')).toHaveText('백 승리! 오목 완성');
    await expect(page.locator('.stone.win')).toHaveCount(6);
    await linger(page, 2500);
  });
});

test.describe('렌주룰 - 온라인 대전', () => {
  test('두 브라우저가 렌주룰 방에서 대결하고, 흑 화면에만 금수가 표시된다', async ({ browser }, testInfo) => {
    const videoDir = testInfo.outputPath('videos');
    const video = { dir: videoDir, size: { width: 1280, height: 900 } };
    const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: video });
    const guestCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: video });
    const host = await hostCtx.newPage();
    const guest = await guestCtx.newPage();

    try {
      // 방장: 렌주룰로 방 만들기
      await openHome(host, '렌주룰');
      await host.getByRole('button', { name: /온라인 대전/ }).click();
      await host.getByLabel('닉네임').fill('방장');
      await host.getByRole('button', { name: /방 만들기/ }).click();
      const code = (await host.locator('.room-code').textContent())!.trim();
      expect(code).toMatch(/^[A-Z0-9]{4}$/);

      // 손님: 초대 링크로 입장
      await guest.goto(`/?room=${code}`);
      await guest.getByLabel('닉네임').fill('손님');
      await expect(guest.locator('.code-input')).toHaveValue(code);
      await guest.getByRole('button', { name: '입장' }).click();

      await expect(host.locator('.board')).toBeVisible();
      await expect(guest.locator('.board')).toBeVisible();
      await expect(host.locator('.hint').last()).toContainText('렌주룰');

      // 색은 무작위: '내 차례입니다'가 뜬 쪽이 흑
      await expect(host.locator('.status')).toHaveText(/내 차례입니다|님의 차례/);
      const hostIsBlack = (await host.locator('.status').textContent()) === '내 차례입니다';
      const black = hostIsBlack ? host : guest;
      const white = hostIsBlack ? guest : host;

      // 33 모양 만들기 (백은 왼쪽 끝에)
      const blackMoves = [...row(7, [5, 6]), ...col(7, [5, 6])];
      const whiteMoves = filler(4);
      for (let i = 0; i < blackMoves.length; i++) {
        await place(black, blackMoves[i], 'black');
        await expect(cell(white, blackMoves[i]).locator('.stone.black')).toBeVisible(); // 상대 화면에도 반영
        await place(white, whiteMoves[i], 'white');
        await expect(cell(black, whiteMoves[i]).locator('.stone.white')).toBeVisible();
      }

      // 흑 화면: 금수 표시 / 백 화면: 표시 없음
      await expect(black.locator('.status')).toHaveText('내 차례입니다');
      await expectForbidden(black, { x: 7, y: 7 });
      await expect(white.locator('.board .forbidden')).toHaveCount(0);
      await linger(black);

      // 흑이 다른 곳에 두면 백 차례가 되고 금수 표시가 사라진다
      await place(black, { x: 10, y: 10 }, 'black');
      await expect(black.locator('.board .forbidden')).toHaveCount(0);
      await expectAllowed(white, { x: 7, y: 7 });
      await place(white, { x: 7, y: 7 }, 'white');
      await expect(cell(black, { x: 7, y: 7 }).locator('.stone.white')).toBeVisible();
      await linger(white);

      // 마무리: 방장이 나가면 손님이 승리
      await host.getByRole('button', { name: '나가기' }).click();
      await expect(guest.locator('.status')).toContainText('승리');
      await linger(guest, 2000);
    } finally {
      const suffix = testInfo.status === 'passed' || testInfo.status === undefined ? '' : ' (실패)';
      await keepVideo(host, `온라인 대전 - 방장 화면${suffix}`);
      await keepVideo(guest, `온라인 대전 - 손님 화면${suffix}`);
      await hostCtx.close();
      await guestCtx.close();
    }
  });
});
