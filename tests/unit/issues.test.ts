import { describe, expect, it } from 'vitest';
import { buildIssues, clusterArticles, countIndependent, extractKeywords, rankIssues, scoreIssue } from '../../src/core/issues';
import { analyzeIssues } from '../../src/core/process';
import type { Issue } from '../../src/core/types';
import { loadFixture } from '../../pipeline/run';
import { art, ENT, issueOf, src } from '../helpers';

const LAUNCH = [
  ['k1', 'kr1', '오르빗, 개인 에이전트 루나 유럽 출시', '오르빗은 개인 에이전트 루나를 유럽 12개국에 출시했다. 루나는 여행 예약을 대신한다.'],
  ['k2', 'kr2', '오르빗 루나, 유럽 12개국에 나왔다', '오르빗이 개인 에이전트 루나를 유럽 12개국에서 출시했다고 밝혔다.'],
  ['k3', 'kr3', '개인 비서 루나 유럽 진출…오르빗', '개인 에이전트 루나가 유럽 12개국에 출시됐다. 오르빗의 첫 해외 진출이다.'],
  ['k4', 'en1', 'Orbit launches Luna across Europe', 'Orbit launched its Luna personal agent in 12 European countries on December 6.'],
  ['k5', 'en2', 'Luna, the personal agent from Orbit, arrives in Europe', 'Orbit said Luna is now available in 12 European countries.'],
] as const;

describe('FR-06 사건 클러스터링', () => {
  it('제목·URL이 다른 같은 발표 기사 5건은 1개, 같은 회사의 다른 발표 2건은 2개로 묶인다', () => {
    const same = LAUNCH.map(([id, s, title, body]) => art(id, s, body, { title, eventDate: '2026-12-06' }));
    const other = [
      art('m1', 'kr1', '오르빗은 3분기 매출이 40% 늘었다고 공시했다. 데이터센터 비용 절감이 배경이다.', { title: '오르빗 3분기 매출 40% 증가', eventDate: '2026-12-06' }),
      art('m2', 'kr2', '오르빗은 3분기 매출이 40% 늘었다고 밝혔다.', { title: '오르빗, 3분기 매출 40%↑', eventDate: '2026-12-07' }),
    ];
    const groups = clusterArticles([...same, ...other], ENT);
    expect(groups).toEqual([['k1', 'k2', 'k3', 'k4', 'k5'], ['m1', 'm2']]);
  });

  it('같은 회사라도 날짜가 멀면 따로 둔다', () => {
    const a = art('d1', 's', '오르빗은 개인 에이전트 루나를 유럽 12개국에 출시했다.', { eventDate: '2026-11-01' });
    const b = art('d2', 's', '오르빗은 개인 에이전트 루나를 유럽 12개국에 출시했다.', { eventDate: '2026-12-01' });
    expect(clusterArticles([a, b], ENT)).toHaveLength(2);
  });
});

describe('FR-07 독립성 판정', () => {
  const sources = new Map(
    [src('w1', 'T2', { publisher: 'A' }), src('w2', 'T2', { publisher: 'B' }), src('w3', 'T2', { publisher: 'C' }), src('own', 'T2', { publisher: 'D' }), src('agg', 'T3')].map((s) => [s.id, s]),
  );
  it('같은 통신사 크레딧을 가진 매체 3곳은 독립 출처 1곳으로 센다', () => {
    const wires = ['w1', 'w2', 'w3'].map((s, i) => art(`x${i}`, s, `통신사 기사 버전 ${i} 다른 문장 ${'가나다'[i]}`, { wireCredit: '한빛통신' }));
    expect(countIndependent(wires, sources)).toBe(1);
    expect(countIndependent([...wires, art('y', 'own', '자체 취재로 쓴 완전히 다른 기사 본문입니다')], sources)).toBe(2);
  });
  it('본문 유사도가 0.6 이상이면 같은 출처, 커뮤니티(T3)는 세지 않는다', () => {
    const body = '노바AI는 2027년 상반기까지 AI 안전법을 제정해야 한다고 요구했다 위험한 모델 출시를 멈출 권한';
    expect(countIndependent([art('a', 'w1', body), art('b', 'w2', body)], sources)).toBe(1);
    expect(countIndependent([art('a', 'w1', body), art('c', 'agg', '다른 글')], sources)).toBe(1);
  });
  it('발행사가 같으면 같은 출처', () => {
    const m = new Map([src('p1', 'T2', { publisher: 'P' }), src('p2', 'T2', { publisher: 'P' })].map((s) => [s.id, s]));
    expect(countIndependent([art('a', 'p1', '첫 번째 기사 본문'), art('b', 'p2', '두 번째 전혀 다른 본문')], m)).toBe(1);
  });
});

describe('FR-08 단일 보도 제외 · FR-30 배지', () => {
  it('매체 1곳만 다룬 이슈는 목록에 없고 제외 목록에 있다', () => {
    const fx = loadFixture('data/fixtures/demo');
    const r = analyzeIssues({ ...fx.config, articles: fx.articles, sources: fx.sources, entities: fx.config.entities, period: 'week' });
    const listed = r.issues.map((i) => i.id);
    const single = r.excluded.filter((e) => e.reason === 'single_report').map((e) => e.issue.id);
    expect(single).toEqual(['iss-i08a', 'iss-i09a', 'iss-i10a']); // i08: 통신사 재배포 3곳 = 1곳
    for (const id of single) expect(listed).not.toContain(id);
    // 배지는 독립성 판정과 일치한다
    for (const i of r.issues) {
      expect(i.badge).toBe(i.t1Publishers.length ? 'official' : 'multi');
      if (i.badge === 'multi') expect(i.independentT2).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('FR-09 중요도 점수', () => {
  it('고정 입력의 총점과 항목별 점수가 기대값과 같다', () => {
    const arts = [art('a', 't1', '노바AI는 규제 법안과 투자 계획을 발표했다', { eventDate: '2026-12-08' })];
    const issue = issueOf(['a'], { t1Publishers: ['노바AI'], independentT2: 2, communityCount: 1, eventDate: '2026-12-08' });
    const s = scoreIssue(issue, arts, { entities: ENT, history: [], period: 'week', endDate: '2026-12-08' });
    // 출처 30 + 독립 매체 2/4×20=10 + 관련성 (노바AI, 규제, 법안, 투자)=4/4×20=20 + 새로움 15 + 화제성 1/3×10≈3 + 최신성 5
    expect(s).toEqual({ sourceStrength: 30, independentOutlets: 10, businessRelevance: 20, novelty: 15, communityBuzz: 3, recency: 5, total: 83 });
  });
  it('지난 브리핑과 겹치면 새로움 점수가 줄어든다', () => {
    const arts = [art('a', 't1', 'x', { title: '노바AI 안전법 요구' })];
    const s = scoreIssue(issueOf(['a']), arts, { entities: ENT, history: [['노바ai', '안전법', '요구']], period: 'week', endDate: '2026-12-08' });
    expect(s.novelty).toBe(0);
  });
});

describe('FR-10 키워드 추출', () => {
  it('같은 이슈 목록이면 항상 같은 키워드가 같은 순서로 나온다', () => {
    const issues = [
      { id: 'a', title: '에이전트 표준 서약' },
      { id: 'b', title: '개인 에이전트 출시' },
      { id: 'c', title: 'AI 안전법 요구' },
      { id: 'd', title: '데이터센터 투자' },
    ];
    const defs = [
      { label: '투자', aliases: [] },
      { label: '에이전트', aliases: ['agent'] },
      { label: '안전법', aliases: [] },
      { label: '없는말', aliases: [] },
    ];
    const r1 = extractKeywords(issues, defs);
    const r2 = extractKeywords([...issues].reverse(), [...defs].reverse());
    expect(r1).toEqual(r2);
    expect(r1.map((k) => `${k.label}:${k.count}`)).toEqual(['에이전트:2', '안전법:1', '투자:1']);
  });
  it('최대 6개', () => {
    const defs = Array.from({ length: 9 }, (_, i) => ({ label: `k${i}`, aliases: [] }));
    expect(extractKeywords([{ id: 'x', title: defs.map((d) => d.label).join(' ') }], defs)).toHaveLength(6);
  });
});

describe('FR-11 정렬과 재현성', () => {
  it('점수 내림차순, 같으면 id 오름차순', () => {
    const mk = (id: string, total: number) => ({ ...issueOf([id]), id, score: { total } }) as unknown as Issue;
    expect(rankIssues([mk('b', 50), mk('c', 70), mk('a', 50)]).map((i) => i.id)).toEqual(['c', 'a', 'b']);
  });
  it('같은 스냅샷으로 두 번 돌리면 이슈 순서가 같다 (입력 순서를 섞어도)', () => {
    const fx = loadFixture('data/fixtures/demo');
    const run = (articles: typeof fx.articles) =>
      buildIssues({ articles, sources: fx.sources, entities: fx.config.entities, period: 'month', endDate: '2026-12-08' });
    const a = run(fx.articles);
    const b = run([...fx.articles].reverse());
    expect(b).toEqual(a);
    expect(a.issues.length).toBeGreaterThan(5);
  });
});
