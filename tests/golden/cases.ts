// 골든 세트: 원문 스냅샷 20건과 정답 판정. 오류(planted)는 일부러 심었다. 모든 회사·매체는 가상이다.
// 심은 오류 종류: 틀린 숫자, 없는 근거 문장, 통신사 재배포, 단계가 다른 법안, 표본 없는 설문, 그 밖의 근거 없는 이름·의견
import type { Article, Claim, LegalStage, RejectReason, Source } from '../../src/core/types';

export const G_SOURCES: Source[] = [
  ['g-nova', 'T1', '노바AI'],
  ['g-cubrix', 'T1', '큐브릭스'],
  ['g-gov', 'T1', '디지털혁신부'],
  ['g-bill', 'T1', '국회'],
  ['g-daily', 'T2', '테크데일리'],
  ['g-econ', 'T2', '한빛미디어'],
  ['g-asia', 'T2', '아시아비즈'],
  ['g-review', 'T2', 'GTR Media'],
  ['g-wire1', 'T2', '뉴스허브'],
  ['g-wire2', 'T2', '코리아포스트'],
  ['g-forum', 'T3', 'DevBoard'],
].map(([id, tier, publisher]) => ({
  id, name: id, tier: tier as Source['tier'], publisher, fields: ['industry'], method: 'rss', url: `https://${id}.example/feed`, wireReprint: false, enabled: true,
}));

export const G_ENTITIES = {
  노바AI: ['Nova AI'],
  큐브릭스: ['Cubrix'],
  오르빗: ['Orbit'],
  '아틀라스 랩스': ['Atlas Labs'],
  워크트렌드: ['WorkTrend'],
  디지털혁신부: [],
  미리내전자: ['Mirinae'],
};

export const G_BILLS: Record<string, LegalStage> = { '2126001': '위원회 심사', '2126002': '공포' };

const D = (id: string, sourceId: string, body: string | null, extra: Partial<Article> = {}): Article => ({
  id, sourceId, title: id, url: `https://${sourceId}.example/${id}`, publishedAt: '2026-12-05T00:00:00.000Z', eventDate: '2026-12-05',
  collectedAt: '2026-12-08T14:40:00.000Z', body, bodyHash: body ? 'h' : null, access: body ? 'ok' : 'paywall', fields: ['industry'], ...extra,
});

/** 원문 스냅샷 20건 */
export const G_DOCS: Article[] = [
  D('g01', 'g-nova', '노바AI는 12월 5일 새 추론 모델 노바-3를 공개했다. 노바-3는 이전 모델보다 응답 속도가 2배 빠르다고 회사는 밝혔다.'),
  D('g02', 'g-daily', '노바AI는 12월 5일 새 추론 모델 노바-3를 공개했다. 업계는 가격 정책에 주목한다.'),
  D('g03', 'g-review', 'Nova AI unveiled its Nova-3 reasoning model on December 5. The company priced it at $2 per million tokens.'),
  D('g04', 'g-cubrix', '큐브릭스의 3분기 데이터센터 매출은 48억 달러로 집계됐다. 데이터센터 매출은 전년 같은 기간보다 62% 늘었다.'),
  D('g05', 'g-econ', '큐브릭스 3분기 데이터센터 매출이 48억 달러를 기록했다. 시장 예상을 웃돌았다.'),
  D('g06', 'g-asia', '아틀라스 랩스는 시리즈 C에서 3억 달러를 조달했다. 기업가치는 20억 달러다.'),
  D('g07', 'g-review', 'Atlas Labs raised $300 million in its Series C. The deal values Atlas Labs at $2 billion.'),
  D('g08', 'g-wire1', '오르빗은 루나를 유럽 12개국에 출시했다. (한빛통신)', { wireCredit: '한빛통신' }),
  D('g09', 'g-wire2', '오르빗이 루나를 유럽 12개국에 출시했다고 전했다. (한빛통신)', { wireCredit: '한빛통신' }),
  D('g10', 'g-bill', '인공지능 기본법 개정안(의안번호 2126001)은 12월 8일 위원회 심사에 들어갔다.'),
  D('g11', 'g-daily', '인공지능 기본법 개정안(의안번호 2126001)이 본회의를 통과했다.'),
  D('g12', 'g-bill', '데이터 기본법 개정안(의안번호 2126002)은 12월 1일 공포됐다.'),
  D('g13', 'g-econ', '워크트렌드가 11월 4일부터 22일까지 인사 담당자 1,200명을 조사한 결과 감원의 28%가 AI를 사유로 들었다.'),
  D('g14', 'g-asia', '감원의 28%가 AI를 사유로 들었다는 조사가 나왔다.'),
  D('g15', 'g-gov', '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용한다고 밝혔다.'),
  D('g16', 'g-forum', '노바AI 노바-3 써 봤는데 속도가 2배 빠르네요.'),
  D('g17', 'g-asia', null, { access: 'paywall' }),
  D('g18', 'g-cubrix', '큐브릭스는 C9 칩의 전력 효율이 이전 세대보다 40% 높다고 밝혔다. 양산은 2027년 2분기에 시작할 계획이다.'),
  D('g19', 'g-daily', '큐브릭스는 C9 칩의 전력 효율이 이전 세대보다 40% 높다고 밝혔다. 업계는 독립 검증을 기다린다.'),
  D('g20', 'g-econ', '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용한다고 밝혔다. 업계는 준비 기간이 짧다고 본다.'),
];

export interface GoldenCase {
  claim: Claim;
  /** 정답: 통과해야 하는가 */
  pass: boolean;
  /** 일부러 심은 오류인가 */
  planted?: string;
  /** 심은 오류가 걸려야 하는 규칙 */
  reason?: RejectReason;
}

let n = 0;
const C = (articleId: string, c: Partial<Claim> & Pick<Claim, 'evidence' | 'subject'>, pass: boolean, planted?: string, reason?: RejectReason): GoldenCase => ({
  claim: { id: `${articleId}-g${++n}`, articleId, action: '-', object: '-', value: null, unit: null, period: null, type: 'event', ...c },
  pass,
  planted,
  reason,
});

export const G_CASES: GoldenCase[] = [
  // ── 올바른 주장 ──
  C('g01', { subject: '노바AI', object: '노바-3', value: '12월 5일', evidence: '노바AI는 12월 5일 새 추론 모델 노바-3를 공개했다.' }, true),
  C('g02', { subject: '노바AI', object: '노바-3', value: '12월 5일', evidence: '노바AI는 12월 5일 새 추론 모델 노바-3를 공개했다.' }, true),
  C('g03', { subject: '노바AI', object: '노바-3', value: '12월 5일', evidence: 'Nova AI unveiled its Nova-3 reasoning model on December 5.' }, true),
  C('g01', { subject: '노바AI', type: 'party_claim', object: '응답 속도', value: '2배', evidence: '노바-3는 이전 모델보다 응답 속도가 2배 빠르다고 회사는 밝혔다.' }, false, '당사자 주장인데 주어가 근거 문장에 없음(“회사는”)'),
  C('g04', { subject: '큐브릭스', type: 'figure', object: '데이터센터 매출', value: '48억 달러', unit: '달러', period: '3분기', evidence: '큐브릭스의 3분기 데이터센터 매출은 48억 달러로 집계됐다.' }, true),
  C('g05', { subject: '큐브릭스', type: 'figure', object: '데이터센터 매출', value: '48억 달러', unit: '달러', period: '3분기', evidence: '큐브릭스 3분기 데이터센터 매출이 48억 달러를 기록했다.' }, true),
  C('g06', { subject: '아틀라스 랩스', type: 'figure', object: '투자 금액', value: '3억 달러', unit: '달러', period: '시리즈 C', evidence: '아틀라스 랩스는 시리즈 C에서 3억 달러를 조달했다.' }, true),
  C('g07', { subject: '아틀라스 랩스', type: 'figure', object: '투자 금액', value: '3억 달러', unit: '달러', period: '시리즈 C', evidence: 'Atlas Labs raised $300 million in its Series C.' }, true),
  C('g10', { subject: '인공지능 기본법 개정안', type: 'legal_stage', stage: '위원회 심사', billId: '2126001', value: '12월 8일', evidence: '인공지능 기본법 개정안(의안번호 2126001)은 12월 8일 위원회 심사에 들어갔다.' }, true),
  C('g12', { subject: '데이터 기본법 개정안', type: 'legal_stage', stage: '공포', billId: '2126002', value: '12월 1일', evidence: '데이터 기본법 개정안(의안번호 2126002)은 12월 1일 공포됐다.' }, true),
  C('g13', { subject: '워크트렌드', type: 'survey', object: 'AI 사유 감원 비중', value: '28%', sampleSize: 1200, surveyPeriod: '11월 4일~22일', surveyor: '워크트렌드', evidence: '워크트렌드가 11월 4일부터 22일까지 인사 담당자 1,200명을 조사한 결과 감원의 28%가 AI를 사유로 들었다.' }, true),
  C('g15', { subject: '디지털혁신부', object: '영향평가 의무 적용', value: '2027년 1월', evidence: '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용한다고 밝혔다.' }, true),
  C('g20', { subject: '디지털혁신부', object: '영향평가 의무 적용', value: '2027년 1월', evidence: '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용한다고 밝혔다.' }, true),
  C('g18', { subject: '큐브릭스', type: 'party_claim', object: 'C9 전력 효율', value: '40%', evidence: '큐브릭스는 C9 칩의 전력 효율이 이전 세대보다 40% 높다고 밝혔다.' }, true),
  C('g18', { subject: '큐브릭스', type: 'forecast', object: 'C9 양산', value: '2027년 2분기', announcer: '큐브릭스', announcedAt: '2026-12-05', targetYear: '2027', evidence: '양산은 2027년 2분기에 시작할 계획이다.' }, false, '전망 주체가 근거 문장에 없음'),

  // ── 심은 오류 ──
  C('g02', { subject: '노바AI', object: '노바-3', value: '12월 6일', evidence: '노바AI는 12월 5일 새 추론 모델 노바-3를 공개했다.' }, false, '틀린 날짜', 'value_mismatch'),
  C('g05', { subject: '큐브릭스', type: 'figure', object: '데이터센터 매출', value: '58억 달러', unit: '달러', period: '3분기', evidence: '큐브릭스 3분기 데이터센터 매출이 48억 달러를 기록했다.' }, false, '틀린 숫자', 'value_mismatch'),
  C('g07', { subject: '아틀라스 랩스', type: 'figure', object: '기업가치', value: '30억 달러', unit: '달러', period: '시리즈 C', evidence: 'The deal values Atlas Labs at $2 billion.' }, false, '틀린 숫자(언어 간)', 'value_mismatch'),
  C('g04', { subject: '큐브릭스', type: 'figure', object: '데이터센터 매출 증가율', value: '62%', unit: '%', period: '3분기', evidence: '데이터센터 매출은 전년 대비 62% 늘었다.' }, false, '없는 근거 문장(바꿔 씀)', 'span_not_found'),
  C('g03', { subject: '노바AI', object: '노바-3 가격', value: '2달러', evidence: 'Nova AI priced Nova-3 at $2 per million tokens.' }, false, '없는 근거 문장(바꿔 씀)', 'span_not_found'),
  C('g08', { subject: '오르빗', object: '루나 출시', value: '12개국', evidence: '오르빗은 루나를 유럽 12개국에 출시했다.' }, false, '통신사 재배포(독립 1곳)', 'insufficient_support'),
  C('g09', { subject: '오르빗', object: '루나 출시', value: '12개국', evidence: '오르빗이 루나를 유럽 12개국에 출시했다고 전했다.' }, false, '통신사 재배포(독립 1곳)', 'insufficient_support'),
  C('g11', { subject: '인공지능 기본법 개정안', type: 'legal_stage', stage: '본회의 통과', billId: '2126001', evidence: '인공지능 기본법 개정안(의안번호 2126001)이 본회의를 통과했다.' }, false, '단계가 다른 법안', 'legal_stage_mismatch'),
  C('g14', { subject: '조사', type: 'survey', object: 'AI 사유 감원 비중', value: '28%', sampleSize: null, surveyPeriod: null, surveyor: null, evidence: '감원의 28%가 AI를 사유로 들었다는 조사가 나왔다.' }, false, '표본 없는 설문', 'missing_fields'),
  C('g13', { subject: '워크트렌드', type: 'survey', object: 'AI 사유 감원 비중', value: '28%', sampleSize: 2000, surveyPeriod: '11월', surveyor: '워크트렌드', evidence: '워크트렌드가 11월 4일부터 22일까지 인사 담당자 1,200명을 조사한 결과 감원의 28%가 AI를 사유로 들었다.' }, false, '원문과 다른 표본 수', 'missing_fields'),
  C('g16', { subject: '노바AI', object: '속도', value: '2배', evidence: '노바AI 노바-3 써 봤는데 속도가 2배 빠르네요.' }, false, '커뮤니티 글을 근거로 씀', 'insufficient_support'),
  C('g17', { subject: '아틀라스 랩스', object: '투자', value: '3억 달러', evidence: '아틀라스 랩스는 시리즈 C에서 3억 달러를 조달했다.' }, false, '원문 확인 불가(유료)', 'unverifiable'),
  C('g19', { subject: '큐브릭스', type: 'party_claim', object: 'C9 전력 효율', value: '40%', evidence: '큐브릭스는 C9 칩의 전력 효율이 이전 세대보다 40% 높다고 밝혔다.' }, true),
  C('g19', { subject: '업계', type: 'opinion', object: '독립 검증', evidence: '업계는 독립 검증을 기다린다.' }, false, '의견을 사실로 씀', 'opinion_not_fact'),
  C('g15', { subject: '미리내전자', object: '영향평가 의무 적용', value: '2027년 1월', evidence: '디지털혁신부는 고영향 AI 영향평가 의무를 2027년 1월부터 적용한다고 밝혔다.' }, false, '근거에 없는 고유명사', 'value_mismatch'),
];

/** 사건 단위 묶음: 같은 이슈로 볼 문서들 */
export const G_ISSUES: string[][] = [
  ['g01', 'g02', 'g03', 'g16'],
  ['g04', 'g05'],
  ['g06', 'g07', 'g17'],
  ['g08', 'g09'],
  ['g10', 'g11'],
  ['g12'],
  ['g13', 'g14'],
  ['g15', 'g20'],
  ['g18', 'g19'],
];
