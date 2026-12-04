import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export const SIZE = 15;

export interface Pt {
  x: number;
  y: number;
}

export const row = (y: number, xs: number[]): Pt[] => xs.map((x) => ({ x, y }));
export const col = (x: number, ys: number[]): Pt[] => ys.map((y) => ({ x, y }));

/** (x, y) 교차점 버튼. 좌표는 0부터, 왼쪽 위가 (0,0) */
export const cell = (page: Page, p: Pt) => page.locator('.board .cell').nth(p.y * SIZE + p.x);

/** 홈 화면을 열고 규칙을 고른다. 첫 접속은 서버가 깨어나는 시간까지 기다린다 */
export async function openHome(page: Page, rule: '자유룰' | '렌주룰') {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '오목' })).toBeVisible({ timeout: 120_000 });
  await page.getByRole('radio', { name: new RegExp(rule) }).check();
}

/** 돌을 두고, 그 자리에 해당 색 돌이 생겼는지 확인한다 */
export async function place(page: Page, p: Pt, stone: 'black' | 'white') {
  await cell(page, p).click();
  await expect(cell(page, p).locator(`.stone.${stone}`)).toBeVisible();
}

/** 한 화면에서 흑·백을 번갈아 둔다 (흑 먼저). 두 배열의 길이는 같거나 흑이 하나 많아야 한다 */
export async function playAlternating(page: Page, black: Pt[], white: Pt[]) {
  for (let i = 0; i < black.length; i++) {
    await place(page, black[i], 'black');
    if (white[i]) await place(page, white[i], 'white');
  }
}

/** 금수 자리: ✕가 보이고 클릭할 수 없다 */
export async function expectForbidden(page: Page, p: Pt) {
  const c = cell(page, p);
  await expect(c.locator('.forbidden')).toBeVisible();
  await expect(c).toBeDisabled();
  await expect(c).toHaveAttribute('aria-label', /금수/);
}

export async function expectAllowed(page: Page, p: Pt) {
  const c = cell(page, p);
  await expect(c.locator('.forbidden')).toHaveCount(0);
  await expect(c).toBeEnabled();
}

/**
 * 영상을 test/videos/<이름>.webm 으로 보관한다 (test/results는 실행할 때마다 지워지므로).
 * 영상은 페이지가 닫혀야 완성되므로 페이지를 먼저 닫는다.
 */
export async function keepVideo(page: Page, name: string) {
  const video = page.video();
  if (!video) return;
  if (!page.isClosed()) await page.close();
  const safe = name.replace(/[\\/:*?"<>|]/g, '_');
  await video.saveAs(path.join(VIDEO_DIR, `${safe}.webm`));
}

const VIDEO_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'videos');

/** 영상에서 결과 화면을 잠깐 보여 주기 위한 대기 */
export const linger = (page: Page, ms = 1500) => page.waitForTimeout(ms);
