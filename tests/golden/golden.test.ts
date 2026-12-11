// 12장 품질 기준: 골든 세트의 심은 오류는 100% 차단, 올바른 주장은 80% 이상 통과.
import { describe, expect, it } from 'vitest';
import { verifyClaims } from '../../src/core/claims';
import { issueOf } from '../helpers';
import { G_BILLS, G_CASES, G_DOCS, G_ENTITIES, G_ISSUES, G_SOURCES } from './cases';

describe('골든 세트', () => {
  const r = verifyClaims({
    claims: G_CASES.map((c) => c.claim),
    articles: G_DOCS,
    sources: G_SOURCES,
    issues: G_ISSUES.map((ids) => issueOf(ids)),
    entities: G_ENTITIES,
    billStages: G_BILLS,
  });
  const verdict = new Map(r.verdicts.map((v) => [v.claimId, v]));

  it('원문 스냅샷 20건', () => {
    expect(G_DOCS).toHaveLength(20);
  });

  it('심어 둔 오류는 100% 차단된다', () => {
    const planted = G_CASES.filter((c) => c.planted);
    expect(planted.length).toBeGreaterThanOrEqual(10);
    const leaked = planted.filter((c) => verdict.get(c.claim.id)?.passed).map((c) => `${c.claim.id}: ${c.planted}`);
    expect(leaked).toEqual([]);
  });

  it('심은 오류는 의도한 규칙에 걸린다', () => {
    const off = G_CASES.filter((c) => c.reason && verdict.get(c.claim.id)?.reason !== c.reason).map(
      (c) => `${c.claim.id} ${c.planted}: 기대 ${c.reason}, 실제 ${verdict.get(c.claim.id)?.reason}`,
    );
    expect(off).toEqual([]);
  });

  it('올바른 주장은 80% 이상 통과한다', () => {
    const good = G_CASES.filter((c) => c.pass);
    const passed = good.filter((c) => verdict.get(c.claim.id)?.passed);
    const missed = good.filter((c) => !verdict.get(c.claim.id)?.passed).map((c) => `${c.claim.id} ${verdict.get(c.claim.id)?.reason}`);
    expect(passed.length / good.length, missed.join(', ')).toBeGreaterThanOrEqual(0.8);
  });

  it('정답 판정과 모두 일치한다', () => {
    const wrong = G_CASES.filter((c) => verdict.get(c.claim.id)?.passed !== c.pass).map(
      (c) => `${c.claim.id} 기대 ${c.pass} 실제 ${verdict.get(c.claim.id)?.passed} (${verdict.get(c.claim.id)?.reason}) ${c.planted ?? ''}`,
    );
    expect(wrong).toEqual([]);
  });
});
