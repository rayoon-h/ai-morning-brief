import { expect, test, type Page } from '@playwright/test';

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;

async function pickIssues(page: Page, n = 3) {
  await page.getByRole('button', { name: '최근 이슈 찾기 →' }).click();
  const boxes = page.getByRole('checkbox');
  for (let i = 0; i < n; i++) await boxes.nth(i).check();
}

test('FR-42 데모 모드: 1~4단계를 끝까지 진행하는 동안 외부 요청이 0건이다', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname !== 'localhost' && u.protocol !== 'data:' && u.protocol !== 'blob:') external.push(r.url());
  });
  await page.goto('/');
  await expect(page.getByText('데모 모드 · 12월 8일 수집본')).toBeAttached();
  await pickIssues(page);
  await page.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' }).click();
  await expect(page.getByRole('heading', { name: '브리핑이 준비됐어요' })).toBeVisible();
  await page.getByRole('button', { name: '팟캐스트도 만들기 →' }).click();
  await page.getByRole('button', { name: /팟캐스트 만들기/ }).click();
  await expect(page.getByTestId('mp3')).toBeVisible();
  // 모든 화면에 데모 표시
  await expect(page.getByText('데모 모드 · 12월 8일 수집본')).toBeAttached();
  expect(external).toEqual([]);
});

test('FR-41 진행 단계: 3단계에서 2단계로 돌아가면 고른 이슈가 그대로 체크되어 있다', async ({ page }) => {
  await page.goto('/');
  await pickIssues(page, 2);
  await page.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' }).click();
  await expect(page.getByRole('heading', { name: '브리핑이 준비됐어요' })).toBeVisible();
  await page.getByRole('button', { name: '← 이슈 다시 고르기' }).click();
  await expect(page.getByRole('checkbox').nth(0)).toBeChecked();
  await expect(page.getByRole('checkbox').nth(1)).toBeChecked();
  await expect(page.getByRole('checkbox').nth(2)).not.toBeChecked();
  if (!isMobile(page)) {
    // 끝난 단계를 눌러서 돌아가고, 고른 값을 보여 준다
    const nav = page.getByRole('navigation', { name: '진행 단계' });
    await expect(nav).toContainText('일주일 · 정책·규제, 산업');
    await nav.getByRole('button', { name: /1단계/ }).click();
    await expect(page.getByRole('heading', { name: '오늘, 무엇을 알아야 할까요?' })).toBeVisible();
  }
});

test('FR-34 요약 편집과 복사: 고친 뒤 복사하면 클립보드에 고친 내용이 들어간다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await pickIssues(page);
  await page.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' }).click();
  const box = page.getByRole('textbox', { name: '보고용 요약' });
  await expect(box).toHaveValue(/^\[AI 브리프 12\/2~12\/8\] 핵심 3건/);
  await box.fill('대표님 보고: 고친 문장입니다.');
  // 탭을 바꿔도 고친 내용이 유지된다
  await page.getByRole('tab', { name: '단톡방 전달용' }).click();
  await expect(page.getByRole('textbox', { name: '단톡방 전달용 요약' })).toHaveValue(/자세히 보기:/);
  await page.getByRole('tab', { name: '보고용' }).click();
  await expect(box).toHaveValue('대표님 보고: 고친 문장입니다.');
  await page.getByRole('button', { name: '복사하기' }).click();
  await expect(page.getByRole('button', { name: '복사했어요' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('대표님 보고: 고친 문장입니다.');
});

test('FR-35 PDF 2종: 보고서형 2쪽, 자료집형 4쪽, 파일 이름에 날짜', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'PDF 출력은 Chromium에서만');
  await page.goto('/');
  await pickIssues(page);
  await page.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' }).click();
  for (const [kind, pages, name] of [['report', 2, '보고서'], ['dossier', 4, '자료집']] as const) {
    const href = await page.getByTestId(`pdf-${kind}`).getAttribute('href');
    const p2 = await page.context().newPage();
    await p2.goto(`${href}&noprint`);
    await expect(p2).toHaveTitle(`AI브리프_${name}_2026-12-08`);
    // 해석 문장은 PDF에서도 '분석' 표시를 유지한다 (자료집형은 사실만 담는다)
    if (kind === 'report') await expect(p2.locator('.tag-analysis').first()).toBeVisible();
    else await expect(p2.locator('.tag-analysis')).toHaveCount(0);
    await p2.emulateMedia({ media: 'print' });
    const pdf = await p2.pdf({ format: 'A4', printBackground: true });
    const count = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(count, kind).toBe(pages);
    await p2.close();
  }
});

test('FR-40 재생과 다운로드: 재생 버튼으로 소리가 나고 MP3가 내려받아진다', async ({ page }) => {
  await page.goto('/');
  await pickIssues(page);
  await page.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' }).click();
  await page.getByRole('button', { name: '팟캐스트도 만들기 →' }).click();
  // FR-37 화면: 3건이면 15·30분이 잠긴다
  await expect(page.getByRole('radio', { name: '15분' })).toBeDisabled();
  await expect(page.getByRole('radio', { name: '10분' })).toBeEnabled();
  await page.getByRole('button', { name: /10분짜리 팟캐스트 만들기/ }).click();
  for (const s of ['대본 쓰기', '숫자·이름 원문 재확인', '목소리 입히기', '한 편으로 완성']) await expect(page.getByText(`✓ ${s}`)).toBeVisible();
  await page.getByRole('button', { name: '재생', exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), { timeout: 10_000 }).toBeGreaterThan(0.2);
  await page.getByRole('button', { name: '일시 정지' }).click();
  await page.getByRole('button', { name: /재생 속도/ }).click();
  expect(await page.evaluate(() => document.querySelector('audio')!.playbackRate)).toBe(1.5);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('mp3').click()]);
  expect(dl.suggestedFilename()).toBe('AI브리프_팟캐스트_2026-12-08.mp3');
  const head = await (await page.request.get(await page.getByTestId('mp3').getAttribute('href') as string)).body();
  expect(head.length).toBeGreaterThan(10_000);
  await expect(page.getByText('대본 미리보기')).toBeVisible();
});

test('FR-43 모바일 대응: 가로 스크롤 없이 보이고, 다음 버튼은 아래 고정, 누르는 영역 44px 이상', async ({ page }) => {
  test.skip(!isMobile(page), '모바일 프로젝트에서만');
  await page.goto('/');
  const checkScreen = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('main button, main [role=radio], main a.btn-outline, main input[type=checkbox]')]
        .filter((el) => (el as HTMLElement).offsetParent !== null && !el.closest('.tabs-row .label'))
        .map((el) => {
          const target = el.tagName === 'INPUT' ? el.closest('label')! : el;
          const r = target.getBoundingClientRect();
          return { t: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20), h: Math.round(r.height) };
        })
        .filter((x) => x.h < 44 && !x.t.includes('처음 문장으로')),
    );
    expect(small).toEqual([]);
  };
  await checkScreen();
  await page.getByRole('button', { name: '최근 이슈 찾기 →' }).click();
  const boxes = page.getByRole('checkbox');
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await checkScreen();
  // 화면 아래 고정: 스크롤 맨 위에서도 버튼이 보인다
  await page.evaluate(() => window.scrollTo(0, 0));
  const btn = page.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' });
  await expect(btn).toBeInViewport();
  await btn.click();
  await checkScreen();
  await page.getByRole('button', { name: '팟캐스트도 만들기 →' }).click();
  await page.getByRole('button', { name: /팟캐스트 만들기/ }).click();
  await expect(page.getByRole('button', { name: /재생 속도/ })).toBeVisible();
  await checkScreen();
});
