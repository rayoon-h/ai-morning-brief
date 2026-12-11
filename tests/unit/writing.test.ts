import { describe, expect, it } from 'vitest';
import { buildReport, traceSentence } from '../../src/core/dataset';
import type { VerifiedFact } from '../../src/core/claims';
import type { WrittenSentence } from '../../src/core/types';
import { checkSentence } from '../../src/core/writing';
import { claim, demoDataset, ENT } from '../helpers';

const fact = (over: Partial<VerifiedFact['claim']> = {}): VerifiedFact => {
  const c = claim('o1', { evidence: '노바AI는 2027년 상반기까지 AI 안전법을 제정해야 한다고 요구했다.', value: '2027년 상반기', object: 'AI 안전법 제정', action: '요구했다', ...over });
  return { key: 'k', issueId: 'iss', label: '사실', claim: c, claimIds: [c.id], evidence: [{ claimId: c.id, articleId: 'o1', sourceId: 's', url: 'u', text: c.evidence }] };
};
const sent = (text: string, kind: 'fact' | 'analysis', claimIds: string[]): WrittenSentence => ({ id: 's1', issueId: 'iss', slot: 'what', kind, text, claimIds });

describe('FR-21 작성 후 사실 검사', () => {
  const f = fact();
  const ctx = { facts: [f], entities: ENT };
  it('인용 주장에 있는 값만 쓴 문장은 통과', () => {
    expect(checkSentence(sent('노바AI, 2027년 상반기까지 AI 안전법 제정 요구', 'fact', f.claimIds), ctx).passed).toBe(true);
  });
  it('인용 주장에 없는 숫자를 심은 문장은 삭제된다', () => {
    expect(checkSentence(sent('노바AI, 2028년까지 AI 안전법 제정 요구', 'fact', f.claimIds), ctx)).toMatchObject({ passed: false, reason: 'unsupported_value' });
    expect(checkSentence(sent('노바AI는 벌금 5억 원을 제안했다', 'fact', f.claimIds), ctx)).toMatchObject({ passed: false, reason: 'unsupported_value' });
  });
  it('주장 id가 없는 사실 문장은 삭제된다', () => {
    expect(checkSentence(sent('노바AI가 안전법을 요구했다', 'fact', []), ctx)).toMatchObject({ passed: false, reason: 'no_claim' });
    expect(checkSentence(sent('노바AI가 안전법을 요구했다', 'fact', ['없는-id']), ctx)).toMatchObject({ passed: false, reason: 'no_claim' });
  });
  it('단정 표현이 주장 유형·단계와 맞지 않으면 지운다', () => {
    const stage = fact({ type: 'legal_stage', stage: '위원회 심사', evidence: '개정안은 위원회 심사에 들어갔다.', value: null });
    const c2 = { facts: [stage], entities: ENT };
    expect(checkSentence(sent('개정안은 국회를 통과했다.', 'fact', stage.claimIds), c2)).toMatchObject({ passed: false, reason: 'assertion_mismatch' });
    const passedStage = fact({ type: 'legal_stage', stage: '본회의 통과', evidence: '개정안은 본회의를 통과했다.', value: null });
    expect(checkSentence(sent('개정안은 국회를 통과했다.', 'fact', passedStage.claimIds), { facts: [passedStage], entities: ENT }).passed).toBe(true);
  });
});

describe('FR-22 분석 문장 제한', () => {
  const ctx = { facts: [fact()], entities: ENT };
  it('새 회사명이 들어간 분석 문장은 삭제된다', () => {
    expect(checkSentence(sent('큐브릭스도 곧 같은 요구를 할 전망이다.', 'analysis', []), ctx)).toMatchObject({ passed: false, reason: 'unsupported_name' });
    expect(checkSentence(sent('Zenith Corp도 영향을 받을 수 있다.', 'analysis', []), ctx)).toMatchObject({ passed: false, reason: 'unsupported_name' });
  });
  it('새 숫자 없이 해석만 한 분석 문장은 남는다', () => {
    expect(checkSentence(sent('모델 출시 일정이 규제에 묶일 수 있다.', 'analysis', []), ctx).passed).toBe(true);
  });
});

describe('FR-23 검증 리포트', () => {
  it('고정 입력의 단계별 개수가 기대값과 같다', () => {
    const r = buildReport({
      candidateArticles: 10,
      issuesBeforeExclusion: 4,
      excludedSingle: 1,
      removedTooFewFacts: 1,
      verdicts: [
        { claimId: 'a', passed: true, supportingArticleIds: [] },
        { claimId: 'b', passed: false, reason: 'span_not_found', supportingArticleIds: [] },
        { claimId: 'c', passed: false, reason: 'value_mismatch', supportingArticleIds: [] },
        { claimId: 'd', passed: false, reason: 'insufficient_support', supportingArticleIds: [] },
        { claimId: 'e', passed: false, reason: 'conflict', supportingArticleIds: [] },
        { claimId: 'f', passed: false, reason: 'unverifiable', supportingArticleIds: [] },
      ],
    });
    expect(r).toMatchObject({ candidateArticles: 10, issues: 4, claims: 6, passed: 1, rejected: 5 });
    expect(r.byCategory).toEqual({ '근거 없음': 2, '단일 보도': 1, 충돌: 1, '원문 확인 불가': 1 });
  });
  it('데모 데이터의 리포트도 판정 결과와 일치한다', () => {
    const ds = demoDataset('month');
    expect(ds.report.claims).toBe(ds.claimVerdicts.length);
    expect(ds.report.passed).toBe(ds.claimVerdicts.filter((v) => v.passed).length);
  });
});

describe('FR-24 증거 원장', () => {
  it('결과물의 아무 사실 문장에서 원문 URL까지 찾아갈 수 있다', () => {
    const ds = demoDataset('week');
    const ok = new Set(ds.sentenceVerdicts.filter((v) => v.passed).map((v) => v.sentenceId));
    const facts = ds.sentences.filter((s) => s.kind === 'fact' && ok.has(s.id));
    expect(facts.length).toBeGreaterThan(10);
    for (const s of facts) {
      const trail = traceSentence(ds, s.id);
      expect(trail.length, s.id).toBeGreaterThan(0);
      for (const t of trail) {
        expect(t.url).toMatch(/^https:\/\//);
        expect(t.collectedAt).toBeTruthy();
        expect(t.evidence.length).toBeGreaterThan(5);
      }
    }
  });
});
