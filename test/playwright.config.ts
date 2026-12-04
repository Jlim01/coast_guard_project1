import { defineConfig, devices } from '@playwright/test';

/**
 * 배포된 오목 사이트를 대상으로 하는 E2E 테스트.
 * 다른 주소(예: 로컬 http://localhost:5173)를 시험하려면 E2E_BASE_URL 환경 변수를 지정한다.
 */
export default defineConfig({
  testDir: './e2e',
  outputDir: './results',
  // Render 무료 플랜은 잠들어 있으면 첫 접속에 1분 가까이 걸린다
  timeout: 180_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list'], ['html', { outputFolder: './report', open: 'never' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'https://omok-g10k.onrender.com',
    navigationTimeout: 120_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 900 },
        // 영상에서 한 수씩 눈으로 따라갈 수 있도록 동작 사이에 간격을 둔다
        launchOptions: { slowMo: 200 },
        video: { mode: 'on', size: { width: 1280, height: 900 } },
      },
    },
  ],
});
