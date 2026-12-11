// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BriefingDataset } from '../../src/core/dataset';
import { App } from '../../src/web/App';

let override: ((ds: BriefingDataset) => BriefingDataset) | null = null;
let n = 0;

beforeEach(() => {
  n++;
  // 데이터 캐시를 피하려고 매 테스트마다 모듈을 새로 읽지 않고 URL만 다르게 본다
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const period = String(url).match(/demo\/(\w+)\.json/)![1];
      let ds: BriefingDataset = JSON.parse(readFileSync(`public/data/demo/${period}.json`, 'utf8'));
      if (override) ds = override(ds);
      return new Response(JSON.stringify(ds));
    }),
  );
});
afterEach(() => {
  cleanup();
  override = null;
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function freshApp() {
  // data.ts의 캐시를 비우려고 모듈을 새로 불러온다
  vi.resetModules();
  const mod = await import('../../src/web/App');
  render(<mod.App key={n} />);
  await screen.findByText('2026년 12월 9일 수요일');
}

async function toStep2(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '최근 이슈 찾기 →' }));
  await screen.findByRole('list', { name: '이슈 목록' });
}

describe('1단계 화면', () => {
  it('FR-25 기간 선택: 다른 기간을 누르면 이전 선택이 풀린다 (기본값 일주일)', async () => {
    const user = userEvent.setup();
    await freshApp();
    const group = screen.getByRole('radiogroup', { name: '기간' });
    expect(within(group).getByRole('radio', { name: '일주일' })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(group).getByRole('radio', { name: '한 달' }));
    expect(within(group).getByRole('radio', { name: '한 달' })).toHaveAttribute('aria-checked', 'true');
    expect(within(group).getByRole('radio', { name: '일주일' })).toHaveAttribute('aria-checked', 'false');
  });

  it('FR-26 분야 선택: 분야 0개로는 2단계에 갈 수 없다', async () => {
    const user = userEvent.setup();
    await freshApp();
    await user.click(screen.getByRole('button', { name: /정책·규제/ }));
    await user.click(screen.getByRole('button', { name: /AI × 산업/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('분야를 하나 이상 골라 주세요');
    const next = screen.getByRole('button', { name: '최근 이슈 찾기 →' });
    expect(next).toBeDisabled();
    await user.click(next);
    expect(screen.queryByRole('list', { name: '이슈 목록' })).toBeNull();
  });

  it('FR-27 문장 미리보기: 기간을 한 달로 바꾸면 문장이 "최근 한 달 동안"으로 바뀐다', async () => {
    const user = userEvent.setup();
    await freshApp();
    const preview = screen.getByTestId('preview');
    expect(preview).toHaveTextContent('최근 일주일 동안 AI × 정책·규제, AI × 산업 분야에서 일어난 일을 알아보겠습니다.');
    await user.click(screen.getByRole('radio', { name: '한 달' }));
    expect(preview).toHaveTextContent(/^최근 한 달 동안/);
  });
});

describe('2단계 화면', () => {
  it('FR-28 출처 안내: 등급별 기사 수의 합이 요약 줄의 전체 기사 수와 같다', async () => {
    const user = userEvent.setup();
    await freshApp();
    await toStep2(user);
    const total = Number(screen.getByTestId('summary-line').textContent!.match(/기사 (\d+)건/)![1]);
    const sum = ['T1', 'T2', 'T3']
      .map((t) => Number(screen.getByTestId(`tier-${t}`).textContent!.match(/(?:기사|글) (\d+)건/)![1]))
      .reduce((a, b) => a + b, 0);
    expect(sum).toBe(total);
    expect(screen.getByTestId('tier-T3')).toHaveTextContent('화제성 점수에만 반영');
  });

  it('FR-29 키워드 필터: 필터를 바꿔도 선택 건수가 그대로다', async () => {
    const user = userEvent.setup();
    await freshApp();
    await toStep2(user);
    const boxes = screen.getAllByRole('checkbox');
    await user.click(boxes[0]);
    await user.click(boxes[1]);
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2건 선택');
    const filters = within(screen.getByRole('group', { name: '키워드 필터' })).getAllByRole('button');
    await user.click(filters[filters.length - 1]);
    expect(screen.getAllByRole('checkbox').length).toBeLessThan(boxes.length);
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2건 선택');
    await user.click(screen.getByRole('button', { name: /^전체/ }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(boxes.length);
    expect(screen.getAllByRole('checkbox').filter((b) => (b as HTMLInputElement).checked)).toHaveLength(2);
  });

  it('FR-30 이슈 목록과 검증 배지: 배지가 독립성·단일 보도 판정과 일치한다', async () => {
    const user = userEvent.setup();
    await freshApp();
    await toStep2(user);
    const ds: BriefingDataset = JSON.parse(readFileSync('public/data/demo/week.json', 'utf8'));
    const items = within(screen.getByRole('list', { name: '이슈 목록' })).getAllByRole('listitem');
    const shown = ds.issues.filter((i) => i.fields.some((f) => f === 'policy' || f === 'industry'));
    expect(items).toHaveLength(shown.length);
    shown.forEach((issue, k) => {
      const label = issue.t1Publishers.length ? '공식 발표 확인' : '여러 매체 보도';
      expect(items[k]).toHaveTextContent(label);
      expect(items[k]).toHaveTextContent(`${issue.score!.total}중요도 /100`);
    });
  });

  it('FR-31 화면: 9번째는 고를 수 없고 안내가 나온다', async () => {
    const user = userEvent.setup();
    await freshApp();
    await user.click(screen.getByRole('button', { name: /경제·투자/ }));
    await user.click(screen.getByRole('button', { name: /국제/ }));
    await user.click(screen.getByRole('button', { name: /사회/ }));
    await user.click(screen.getByRole('radio', { name: '한 달' }));
    await toStep2(user);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.length).toBeGreaterThan(8);
    for (const b of boxes.slice(0, 9)) await user.click(b);
    expect(screen.getByTestId('selected-count')).toHaveTextContent('8건 선택');
    expect(screen.getByText('최대 8건까지 고를 수 있어요')).toBeInTheDocument();
  });

  it('FR-32 제외 이슈 보기: 제외 목록의 건수가 단일 보도 판정 결과와 같다', async () => {
    const user = userEvent.setup();
    await freshApp();
    await toStep2(user);
    const ds: BriefingDataset = JSON.parse(readFileSync('public/data/demo/week.json', 'utf8'));
    const expected = ds.excluded.filter((e) => e.reason === 'single_report' && e.issue.fields.some((f) => f === 'policy' || f === 'industry'));
    const box = screen.getByTestId('excluded-single');
    expect(box).toHaveTextContent(`한 매체만 보도해서 뺀 이슈 ${expected.length}건`);
    expect(within(box).getAllByRole('listitem')).toHaveLength(expected.length);
    expect(within(box).queryByRole('checkbox')).toBeNull();
  });

  it('FR-44 빈 결과: 빈 스냅샷으로 2단계에 가면 안내가 보이고 목록이 비어 있다', async () => {
    override = (ds) => ({ ...ds, issues: [], excluded: [], articles: [] });
    const user = userEvent.setup();
    await freshApp();
    await user.click(screen.getByRole('button', { name: '최근 이슈 찾기 →' }));
    expect(await screen.findByText('이 기간·분야에는 검증된 소식이 없어요')).toBeInTheDocument();
    expect(screen.getByText(/기간을 늘려 보세요/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '이슈 목록' })).toBeNull();
    expect(screen.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' })).toBeDisabled();
  });

  it('FR-45 수집 실패 표시: 한 분야의 출처를 모두 실패로 두면 표시가 나타난다', async () => {
    override = (ds) => ({ ...ds, sources: ds.sources.map((s) => (s.fields.length === 1 && s.fields[0] === 'policy' ? { ...s, status: 'failed' as const } : s)) });
    await freshApp();
    expect(screen.getByRole('button', { name: /정책·규제/ })).toHaveTextContent('일부 출처 수집 실패');
    expect(screen.getByRole('button', { name: /국제/ })).not.toHaveTextContent('일부 출처 수집 실패');
  });
});

describe('3단계 화면', () => {
  it('FR-36 근거 출처 목록: 목록의 개수가 검증 결과와 같다', async () => {
    const user = userEvent.setup();
    await freshApp();
    await toStep2(user);
    const boxes = screen.getAllByRole('checkbox');
    for (const b of boxes.slice(0, 3)) await user.click(b);
    await user.click(screen.getByRole('button', { name: '이 이슈로 브리핑 만들기 →' }));
    const ev = await screen.findByTestId('evidence');
    const rows = within(ev).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    const ds: BriefingDataset = JSON.parse(readFileSync('public/data/demo/week.json', 'utf8'));
    const total = rows.reduce((s, r) => s + Number(r.textContent!.match(/요약 문장 (\d+)개/)![1]), 0);
    const dropped = rows.reduce((s, r) => s + Number(r.textContent!.match(/(\d+)개 제외/)?.[1] ?? 0), 0);
    const line = screen.getByTestId('verify-line').textContent!;
    expect(line).toContain(`요약 문장 ${total + dropped}개 중 ${total}개`);
    expect(ds.sentenceVerdicts.length).toBeGreaterThan(0);
  });
});

it('App 모듈을 불러올 수 있다', () => {
  expect(App).toBeTypeOf('function');
});
