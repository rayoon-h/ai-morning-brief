import { describe, expect, it } from 'vitest';
import { parseExtraction, validateClaimShape, verifyClaims } from '../../src/core/claims';
import { missingValues } from '../../src/core/text';
import type { Claim } from '../../src/core/types';
import { art, claim, ENT, issueOf, src } from '../helpers';

const T1 = src('nova', 'T1', { publisher: '노바AI' });
const A = src('ma', 'T2', { publisher: 'A' });
const B = src('mb', 'T2', { publisher: 'B' });
const C = src('mc', 'T3');
const SOURCES = [T1, A, B, C];

function verify(claims: Claim[], articles = ARTS, billStages = {}) {
  return verifyClaims({ claims, articles, sources: SOURCES, issues: [issueOf(articles.map((a) => a.id))], entities: ENT, billStages });
}

const S1 = '노바AI는 2027년 상반기까지 AI 안전법을 제정해야 한다고 요구했다.';
const S2 = '노바AI는 위험한 모델의 출시를 멈출 수 있는 권한을 법에 넣자고 제안했다.';
const ARTS = [
  art('o1', 'nova', `${S1} ${S2} 회사는 C9 칩이 전력 효율이 40% 높다고 밝혔다.`),
  art('m1', 'ma', `업계 반응이 엇갈린다. ${S1} 국회 논의가 시작될 전망이다.`),
  art('m2', 'mb', `규제 논의가 본격화했다. ${S1} 2027년 상반기는 빠듯하다는 평가다.`),
  art('c1', 'mc', `커뮤니티 글. ${S1}`),
];

describe('FR-12 주장 추출 형식', () => {
  it('필드가 빠진 응답은 거부된다', () => {
    const ok = { subject: 's', action: 'a', object: 'o', value: null, unit: null, period: null, type: 'event', evidence: 'e' };
    expect(validateClaimShape(ok)).toEqual([]);
    const { evidence: _e, ...noEvidence } = ok;
    expect(validateClaimShape(noEvidence)).toContain('evidence 없음');
    const { value: _v, ...noValue } = ok;
    expect(validateClaimShape(noValue)).toContain('value 없음');
    expect(validateClaimShape({ ...ok, type: 'rumor' })).toContain('알 수 없는 type');
    const r = parseExtraction('x', { claims: [ok, noEvidence] });
    expect(r.claims).toEqual([]);
    expect(r.errors.length).toBeGreaterThan(0);
    expect(parseExtraction('x', { claims: [ok] }).claims[0]).toMatchObject({ id: 'x-c1', articleId: 'x' });
  });
});

describe('FR-13 근거 문장 존재', () => {
  it('원문에 없는 근거 문장을 가진 주장은 span_not_found로 탈락한다', () => {
    const r = verify([claim('o1', { evidence: '노바AI는 AI 안전법 제정을 2027년까지 요구했다.', value: '2027년' })]);
    expect(r.verdicts[0]).toMatchObject({ passed: false, reason: 'span_not_found' });
  });
  it('공백·따옴표·전각 문자 차이는 정규화해서 찾는다', () => {
    const fancy = '노바AI는  2027년 상반기까지 ＡＩ 안전법을 제정해야 한다고 요구했다.';
    const r = verify([claim('o1', { evidence: fancy, value: '2027년 상반기' })]);
    expect(r.verdicts[0].passed).toBe(true);
  });
});

describe('FR-14 핵심 값 포함', () => {
  it('주장 값이 "2028년"이고 근거 문장에 2027만 있으면 탈락한다', () => {
    const r = verify([claim('o1', { evidence: S1, value: '2028년' })]);
    expect(r.verdicts[0]).toMatchObject({ passed: false, reason: 'value_mismatch' });
  });
  it('고유명사가 근거 문장에 없으면 탈락한다', () => {
    const r = verify([claim('o1', { evidence: S2, subject: '큐브릭스' })]);
    expect(r.verdicts[0]).toMatchObject({ passed: false, reason: 'value_mismatch' });
  });
});

describe('FR-15 값 사전 (언어 간 대조)', () => {
  it('사전에 있는 쌍은 같은 값으로 판정한다', () => {
    expect(missingValues('20억 달러', 'raised at a $2 billion valuation')).toEqual([]);
    expect(missingValues('3억 달러', 'raised $300 million')).toEqual([]);
    expect(missingValues('2027년 상반기', 'by the first half of 2027')).toEqual([]);
    expect(missingValues('3분기', 'in the third quarter')).toEqual([]);
    expect(missingValues('28%', '28 percent of layoffs')).toEqual([]);
    expect(missingValues('12월 8일', 'on December 8')).toEqual([]);
    expect(missingValues('1조 2000억 원', '1조2000억원')).toEqual([]);
    expect(missingValues('20억 달러', '$3 billion')).toEqual(['2000000000']);
    expect(missingValues('상반기', 'second half')).toEqual(['H1']);
  });
});

describe('FR-16 주장 유형별 통과 조건', () => {
  it('사건: T1 1개 또는 독립 T2 2개', () => {
    const viaT1 = verify([claim('o1', { evidence: S1, value: '2027년 상반기' })]);
    expect(viaT1.verdicts[0]).toMatchObject({ passed: true, label: '사실' });
    const t2Only = [art('m1', 'ma', ARTS[1].body!), art('m2', 'mb', ARTS[2].body!)];
    const two = verify([claim('m1', { evidence: S1, value: '2027년 상반기' }), claim('m2', { evidence: S1, value: '2027년 상반기' })], t2Only);
    expect(two.verdicts.every((v) => v.passed)).toBe(true);
    const one = verify([claim('m1', { evidence: S1, value: '2027년 상반기' })], t2Only);
    expect(one.verdicts[0]).toMatchObject({ passed: false, reason: 'insufficient_support' });
  });
  it('커뮤니티 글은 근거가 되지 않는다', () => {
    expect(verify([claim('c1', { evidence: S1, value: '2027년 상반기' })]).verdicts[0]).toMatchObject({ passed: false, reason: 'insufficient_support' });
  });
  it('수치: 단위·기준 기간이 있어야 한다', () => {
    const r = verify([claim('o1', { type: 'figure', evidence: S1, value: '2027년', unit: null, period: null })]);
    expect(r.verdicts[0]).toMatchObject({ passed: false, reason: 'missing_fields' });
  });
  it('당사자 주장: 당사자의 T1 발표면 "주장" 라벨, 아니면 탈락', () => {
    const ev = '회사는 C9 칩이 전력 효율이 40% 높다고 밝혔다.';
    const ok = verify([claim('o1', { type: 'party_claim', subject: '노바AI', evidence: ev, value: '40%' })]);
    expect(ok.verdicts[0]).toMatchObject({ passed: false, reason: 'value_mismatch' }); // 주어가 근거 문장에 없다
    const arts = [art('o1', 'nova', '노바AI는 C9 칩이 전력 효율이 40% 높다고 밝혔다.')];
    const own = verify([claim('o1', { type: 'party_claim', evidence: '노바AI는 C9 칩이 전력 효율이 40% 높다고 밝혔다.', value: '40%' })], arts);
    expect(own.verdicts[0]).toMatchObject({ passed: true, label: '주장' });
    const t2 = [art('m1', 'ma', '노바AI는 C9 칩이 전력 효율이 40% 높다고 밝혔다.')];
    const notOwn = verify([claim('m1', { type: 'party_claim', evidence: '노바AI는 C9 칩이 전력 효율이 40% 높다고 밝혔다.', value: '40%' })], t2);
    expect(notOwn.verdicts[0]).toMatchObject({ passed: false, reason: 'not_party_source' });
  });
  it('전망: 발표 주체·발표일·대상 연도가 있어야 한다', () => {
    const base = { type: 'forecast' as const, evidence: S1, value: '2027년 상반기' };
    expect(verify([claim('o1', base)]).verdicts[0]).toMatchObject({ passed: false, reason: 'missing_fields' });
    const full = verify([claim('o1', { ...base, announcer: '노바AI', announcedAt: '2026-12-05', targetYear: '2027' })]);
    expect(full.verdicts[0]).toMatchObject({ passed: true, label: '전망' });
  });
  it('설문: 표본 수가 없는 설문 주장은 탈락한다', () => {
    const body = '워크트렌드가 인사 담당자 1,200명을 조사한 결과 28%가 AI를 들었다.';
    const arts = [art('m1', 'ma', body)];
    const no = verify([claim('m1', { type: 'survey', subject: '워크트렌드', evidence: body, value: '28%', surveyPeriod: '11월', surveyor: '워크트렌드' })], arts);
    expect(no.verdicts[0]).toMatchObject({ passed: false, reason: 'missing_fields' });
    const yes = verify([claim('m1', { type: 'survey', subject: '워크트렌드', evidence: body, value: '28%', sampleSize: 1200, surveyPeriod: '11월', surveyor: '워크트렌드' })], arts);
    expect(yes.verdicts[0]).toMatchObject({ passed: true, label: '설문' });
    const wrongN = verify([claim('m1', { type: 'survey', subject: '워크트렌드', evidence: body, value: '28%', sampleSize: 5000, surveyPeriod: '11월', surveyor: '워크트렌드' })], arts);
    expect(wrongN.verdicts[0].passed).toBe(false);
  });
  it('의견·평가는 사실 칸에 쓸 수 없다', () => {
    expect(verify([claim('o1', { type: 'opinion', evidence: S2 })]).verdicts[0]).toMatchObject({ passed: false, reason: 'opinion_not_fact' });
  });
});

describe('FR-17 법·정책 단계 대조', () => {
  const body = '인공지능 기본법 개정안(의안번호 2126001)이 본회의를 통과했다.';
  const arts = [art('o1', 'nova', body)];
  const c = (stage: '본회의 통과' | '위원회 심사') => claim('o1', { type: 'legal_stage', subject: '인공지능 기본법 개정안', evidence: body, stage, billId: '2126001' });
  it('기사는 "통과", API는 "위원회 심사"이면 탈락한다', () => {
    expect(verify([c('본회의 통과')], arts, { '2126001': '위원회 심사' }).verdicts[0]).toMatchObject({ passed: false, reason: 'legal_stage_mismatch' });
  });
  it('API와 같으면 통과, API 값이 없으면 확인 불가', () => {
    expect(verify([c('본회의 통과')], arts, { '2126001': '본회의 통과' }).verdicts[0].passed).toBe(true);
    expect(verify([c('본회의 통과')], arts, {}).verdicts[0]).toMatchObject({ passed: false, reason: 'unverifiable' });
  });
});

describe('FR-18 출처 간 충돌', () => {
  const a1 = art('m1', 'ma', '아틀라스 랩스는 3억 달러를 조달했다.');
  const a2 = art('m2', 'mb', '아틀라스 랩스는 3억5000만 달러를 조달했다.');
  const a3 = art('m3', 'ma', '아틀라스 랩스는 3억 달러를 조달했다고 다시 전했다.');
  const mk = (id: string, ev: string, v: string) => claim(id, { type: 'figure', subject: '아틀라스 랩스', object: '투자 금액', evidence: ev, value: v, unit: '달러', period: '시리즈 C' });
  it('T1 없이 값이 두 개인 주장은 보류되고 검증 리포트에 남는다', () => {
    const r = verify([mk('m1', a1.body!, '3억 달러'), mk('m2', a2.body!, '3억5000만 달러'), mk('m3', a3.body!, '3억 달러')], [a1, a2, a3]);
    expect(r.verdicts.map((v) => v.reason)).toEqual(['conflict', 'conflict', 'conflict']);
    expect(r.facts).toEqual([]);
  });
  it('T1이 있으면 T1 값을 쓴다', () => {
    const o = art('o1', 'nova', '아틀라스 랩스는 3억 달러를 조달했다.');
    const r = verify([mk('o1', o.body!, '3억 달러'), mk('m2', a2.body!, '3억5000만 달러')], [o, a2]);
    expect(r.verdicts.find((v) => v.claimId.startsWith('o1'))!.passed).toBe(true);
    expect(r.verdicts.find((v) => v.claimId.startsWith('m2'))).toMatchObject({ passed: false, reason: 'conflict' });
  });
});

describe('FR-19 이슈 최소 조건', () => {
  it('통과 주장이 1개인 이슈는 목록에 없다', () => {
    const one = verify([claim('o1', { evidence: S1, value: '2027년 상반기' })]);
    expect(one.keptIssueIds).toEqual([]);
    expect(one.removedIssueIds).toEqual(['iss-o1']);
    const two = verify([claim('o1', { evidence: S1, value: '2027년 상반기' }), claim('o1', { evidence: S2, object: '출시 중단 권한' })]);
    expect(two.keptIssueIds).toEqual(['iss-o1']);
  });
});
