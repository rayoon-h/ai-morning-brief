import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { verifyClaims } from '../../src/core/claims';
import { computeSourceHealth, effectiveDate, filterByPeriod, periodRange, seoulDate } from '../../src/core/period';
import { countByTier, isReadable, loadRegistry } from '../../src/core/registry';
import { isAiRelated } from '../../src/core/scope';
import { makeSnapshot, normalizeUrl, sha256 } from '../../pipeline/snapshot';
import { art, claim, ENT, issueOf, src } from '../helpers';

describe('FR-01 출처 레지스트리', () => {
  it('형식이 틀린 항목은 로드 시 거부된다', () => {
    const r = loadRegistry({
      sources: [
        { id: 'ok', name: 'OK', tier: 'T1', publisher: 'P', fields: ['policy'], method: 'rss', url: 'https://a.example' },
        { id: 'no-tier', name: 'X', publisher: 'P', fields: ['policy'], method: 'rss', url: 'https://a.example' },
        { id: 'bad-tier', name: 'X', tier: 'T9', publisher: 'P', fields: ['policy'], method: 'rss', url: 'https://a.example' },
        { id: 'bad-url', name: 'X', tier: 'T2', publisher: 'P', fields: ['policy'], method: 'rss', url: 'ftp://a' },
        { id: 'bad-field', name: 'X', tier: 'T2', publisher: 'P', fields: ['sports'], method: 'rss', url: 'https://a.example' },
        { id: 'ok', name: 'dup', tier: 'T2', publisher: 'P', fields: ['policy'], method: 'rss', url: 'https://a.example' },
      ],
    });
    expect(r.sources.map((s) => s.id)).toEqual(['ok']);
    expect(r.rejected.map((x) => x.id)).toEqual(['no-tier', 'bad-tier', 'bad-url', 'bad-field', 'ok']);
  });

  it('등급별 출처 수가 설정과 같다 (실제 레지스트리)', () => {
    const raw = parse(readFileSync('config/sources.yaml', 'utf8'));
    const r = loadRegistry(raw);
    expect(r.rejected).toEqual([]);
    const expected = { T1: 0, T2: 0, T3: 0 };
    for (const s of raw.sources) expected[s.tier as 'T1' | 'T2' | 'T3']++;
    expect(countByTier(r.sources)).toEqual(expected);
  });

  it('등급이 없거나 꺼진 출처는 읽지 않는다', () => {
    const sources = [src('a', 'T1'), src('b', 'T2', { enabled: false })];
    expect(isReadable('a', sources)).toBe(true);
    expect(isReadable('b', sources)).toBe(false);
    expect(isReadable('zzz', sources)).toBe(false);
  });
});

describe('다루는 범위: AI 관련 기사만 (일반 피드)', () => {
  it.each([
    'OpenAI releases new model',
    'EU lawmakers agree on AI rules',
    'Nvidia GPU demand surges',
    '정부, 인공지능 기본법 시행령 발표',
    '삼성, 생성형 비서 탑재',
    '오픈AI, 새 모델 공개',
    'AI가 바꾸는 채용 시장',
    'Gen AI spending rises',
  ])('포함: %s', (t) => expect(isAiRelated(t)).toBe(true));

  it.each(['Senate passes farm aid bill', 'AIDS research funding', 'He said the market fell', '프로야구 개막전 일정 발표', '환율 1,400원 돌파'])(
    '제외: %s',
    (t) => expect(isAiRelated(t)).toBe(false),
  );

  it('ai_filter 형식이 틀리면 거부되고, 기본값은 false다', () => {
    const base = { name: 'X', tier: 'T2', publisher: 'P', fields: ['industry'], method: 'rss', url: 'https://a.example' };
    const r = loadRegistry({ sources: [{ id: 'a', ...base, ai_filter: true }, { id: 'b', ...base }, { id: 'c', ...base, ai_filter: 'yes' }] });
    expect(r.sources.map((x) => [x.id, x.aiFilter])).toEqual([['a', true], ['b', false]]);
    expect(r.rejected.map((x) => x.id)).toEqual(['c']);
  });
});

describe('FR-03 원문 스냅샷', () => {
  it('같은 본문은 같은 해시를 낸다', () => {
    const base = { id: 'x', sourceId: 's', title: 't', url: 'https://A.example/p?utm_source=x#frag', publishedAt: '2026-12-05T00:00:00Z', collectedAt: '2026-12-08T00:00:00Z', fields: [] };
    const a = makeSnapshot({ ...base, body: '본문입니다' });
    const b = makeSnapshot({ ...base, id: 'y', body: '본문입니다' });
    expect(a.bodyHash).toBe(b.bodyHash);
    expect(a.bodyHash).toBe(sha256('본문입니다'));
    expect(makeSnapshot({ ...base, body: '다른 본문' }).bodyHash).not.toBe(a.bodyHash);
    expect(a.url).toBe('https://a.example/p');
  });

  it('본문이 없는 문서의 주장은 통과하지 않는다', () => {
    const base = { id: 'p1', sourceId: 't1', title: 't', url: 'https://a.example/p', publishedAt: '2026-12-05T00:00:00Z', collectedAt: '2026-12-08T00:00:00Z', fields: [] };
    const noBody = makeSnapshot({ ...base, body: null, access: 'paywall' });
    expect(noBody.access).toBe('paywall');
    expect(noBody.bodyHash).toBeNull();
    const c = claim('p1', { evidence: '노바AI는 신제품을 발표했다.' });
    const r = verifyClaims({ claims: [c], articles: [noBody], sources: [src('t1', 'T1')], issues: [issueOf(['p1'])], entities: ENT });
    expect(r.verdicts[0]).toMatchObject({ passed: false, reason: 'unverifiable' });
  });

  it('URL 정규화는 추적 쿼리를 지운다', () => {
    expect(normalizeUrl('https://x.example/a/?b=2&utm_medium=m&a=1')).toBe('https://x.example/a?a=1&b=2');
  });
});

describe('FR-04 기간 필터', () => {
  it('기간 밖 사건일을 가진 기사는 발행일이 기간 안이어도 빠진다', () => {
    const r = periodRange('week', '2026-12-08');
    expect(r).toEqual({ start: '2026-12-02', end: '2026-12-08' });
    const inside = art('a', 's', 'x', { eventDate: '2026-12-05', publishedAt: '2026-12-05T00:00:00Z' });
    const oldEvent = art('b', 's', 'x', { eventDate: '2026-11-20', publishedAt: '2026-12-06T00:00:00Z' });
    expect(filterByPeriod([inside, oldEvent], r).map((a) => a.id)).toEqual(['a']);
  });

  it('사건일이 없으면 발행일(서울 기준)을 쓰고 표시한다', () => {
    // 12월 1일 15:30 UTC = 12월 2일 00:30 KST
    const a = art('c', 's', 'x', { eventDate: undefined, publishedAt: '2026-12-01T15:30:00Z' });
    expect(effectiveDate(a)).toEqual({ date: '2026-12-02', isPublished: true });
    expect(filterByPeriod([a], periodRange('week', '2026-12-08'))).toHaveLength(1);
    expect(seoulDate('2026-12-08T14:59:00Z')).toBe('2026-12-08');
    expect(seoulDate('2026-12-08T15:00:00Z')).toBe('2026-12-09');
  });

  it('24시간·한 달 범위', () => {
    expect(periodRange('24h', '2026-12-08')).toEqual({ start: '2026-12-08', end: '2026-12-08' });
    expect(periodRange('month', '2026-12-08').start).toBe('2026-11-09');
  });
});

describe('FR-05 출처 상태 점검', () => {
  it('실패 3회를 넣으면 상태가 점검 필요로 바뀐다', () => {
    const at = (h: number) => new Date(Date.UTC(2026, 11, 8, h)).toISOString();
    const attempts = [
      { sourceId: 's', at: at(0), ok: true, newItems: 2 },
      { sourceId: 's', at: at(1), ok: false, newItems: 0 },
      { sourceId: 's', at: at(2), ok: false, newItems: 0 },
    ];
    expect(computeSourceHealth(attempts, at(3))[0].status).toBe('ok');
    const h = computeSourceHealth([...attempts, { sourceId: 's', at: at(3), ok: false, newItems: 0 }], at(4))[0];
    expect(h.consecutiveFailures).toBe(3);
    expect(h.status).toBe('needs_check');
  });

  it('24시간 동안 새 글이 0건이면 점검 필요', () => {
    const attempts = [
      { sourceId: 's', at: '2026-12-07T00:00:00Z', ok: true, newItems: 3 },
      { sourceId: 's', at: '2026-12-07T12:00:00Z', ok: true, newItems: 0 },
      { sourceId: 's', at: '2026-12-08T00:00:00Z', ok: true, newItems: 0 },
    ];
    expect(computeSourceHealth(attempts, '2026-12-08T00:00:00Z')[0].status).toBe('needs_check');
    expect(computeSourceHealth(attempts, '2026-12-07T23:00:00Z')[0].status).toBe('ok');
  });
});

