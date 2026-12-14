// 핵심 도메인 타입. 핵심 로직(src/core)은 React·네트워크·LLM에 의존하지 않는다.

export type Tier = 'T1' | 'T2' | 'T3';
export type Field = 'policy' | 'industry' | 'economy' | 'global' | 'society';
export type CollectMethod = 'rss' | 'api' | 'list_page' | 'search';
export type PeriodKey = '24h' | 'week' | 'month';

export const FIELDS: readonly Field[] = ['policy', 'industry', 'economy', 'global', 'society'];
export const PERIODS: readonly PeriodKey[] = ['24h', 'week', 'month'];

export interface Source {
  id: string;
  name: string;
  tier: Tier;
  publisher: string;
  fields: Field[];
  method: CollectMethod;
  url: string;
  /** 통신사 기사를 재배포하는 매체인지 */
  wireReprint: boolean;
  enabled: boolean;
  /** 일반 피드라서 AI 관련 기사만 골라 받아야 하는지 (scope.ts) */
  aiFilter?: boolean;
  /** method가 list_page일 때: 목록 페이지에서 기사 링크를 찾는 CSS 선택자 */
  list?: ListPageRule;
}

export interface ListPageRule {
  /** 기사 링크(<a href>)를 고르는 선택자 */
  item: string;
  /** 링크 안에서 제목을 고르는 선택자 (없으면 링크 글자 전체) */
  title?: string;
}

export type Access = 'ok' | 'paywall' | 'blocked';

/** 원문 스냅샷 (FR-03) */
export interface Article {
  id: string;
  sourceId: string;
  title: string;
  url: string;
  publishedAt: string; // ISO 8601
  /** 기사가 다루는 사건이 일어난 날 (YYYY-MM-DD, Asia/Seoul). 없으면 발행일 기준 */
  eventDate?: string;
  collectedAt: string; // ISO 8601
  body: string | null;
  bodyHash: string | null;
  access: Access;
  wireCredit?: string;
  fields: Field[];
}

export type ClaimType =
  | 'event'
  | 'figure'
  | 'legal_stage'
  | 'party_claim'
  | 'forecast'
  | 'survey'
  | 'opinion';

export const LEGAL_STAGES = ['발의', '위원회 심사', '본회의 통과', '공포', '시행'] as const;
export type LegalStage = (typeof LEGAL_STAGES)[number];

/** LLM이 추출한 주장 (FR-12). 판정은 하지 않는다. */
export interface Claim {
  id: string;
  articleId: string;
  subject: string;
  action: string;
  object: string;
  value: string | null;
  unit: string | null;
  period: string | null;
  type: ClaimType;
  /** 원문 그대로의 근거 문장 */
  evidence: string;
  // 유형별 추가 필드
  sampleSize?: number | null;
  surveyPeriod?: string | null;
  surveyor?: string | null;
  announcer?: string | null;
  announcedAt?: string | null;
  targetYear?: string | null;
  stage?: LegalStage | null;
  billId?: string | null;
}

export type RejectReason =
  | 'unverifiable' // 원문 확인 불가
  | 'span_not_found' // 근거 문장이 원문에 없음
  | 'value_mismatch' // 핵심 값이 근거 문장에 없음
  | 'missing_fields' // 유형별 필수 항목 누락
  | 'insufficient_support' // T1 1개 또는 독립 T2 2개 미충족
  | 'not_party_source' // 당사자 주장인데 당사자 발표가 아님
  | 'opinion_not_fact'
  | 'legal_stage_mismatch'
  | 'conflict'; // 출처 간 값 충돌로 보류

export type ClaimLabel = '사실' | '주장' | '전망' | '설문';

export interface ClaimVerdict {
  claimId: string;
  passed: boolean;
  reason?: RejectReason;
  label?: ClaimLabel;
  /** 같은 사실을 뒷받침한 기사 id (결정적 순서) */
  supportingArticleIds: string[];
  detail?: string;
}

export type Badge = 'official' | 'multi';

export interface ScoreBreakdown {
  sourceStrength: number;
  independentOutlets: number;
  businessRelevance: number;
  novelty: number;
  communityBuzz: number;
  recency: number;
  total: number;
}

export interface Issue {
  id: string;
  articleIds: string[];
  title: string;
  oneLiner: string;
  fields: Field[];
  eventDate: string;
  /** 사건일이 없어 보도일로 대신했는지 */
  dateIsPublished: boolean;
  t1Publishers: string[];
  independentT2: number;
  communityCount: number;
  badge: Badge | null;
  score: ScoreBreakdown | null;
}

export type SentenceSlot = 'headline' | 'what' | 'why' | 'implication' | 'easy' | 'action';
export type SentenceKind = 'fact' | 'analysis';

/** 작성 LLM의 출력 문장 (FR-20) */
export interface WrittenSentence {
  id: string;
  issueId: string;
  slot: SentenceSlot;
  kind: SentenceKind;
  text: string;
  claimIds: string[];
}

export type SentenceRejectReason = 'no_claim' | 'unsupported_value' | 'unsupported_name' | 'assertion_mismatch';

export interface SentenceVerdict {
  sentenceId: string;
  passed: boolean;
  reason?: SentenceRejectReason;
  detail?: string;
}

export interface SourceHealth {
  sourceId: string;
  consecutiveFailures: number;
  lastNewItemAt: string | null;
  status: 'ok' | 'needs_check';
}
