// 파이프라인이 만들고 웹이 읽는 브리핑 데이터 형식 + FR-23 검증 리포트, FR-24 증거 원장
import type { VerifiedFact } from './claims';
import type { ExcludeReason } from './issues';
import type { DateRange } from './period';
import type {
  Access,
  ClaimVerdict,
  Field,
  Issue,
  PeriodKey,
  RejectReason,
  SentenceVerdict,
  Source,
  Tier,
  WrittenSentence,
} from './types';

/** 웹에 공개하는 기사 정보. 원문 본문은 담지 않는다 (9.1). */
export interface ArticleMeta {
  id: string;
  sourceId: string;
  title: string;
  url: string;
  publishedAt: string;
  eventDate?: string;
  collectedAt: string;
  bodyHash: string | null;
  access: Access;
  fields: Field[];
}

export type PublicSource = Pick<Source, 'id' | 'name' | 'tier' | 'publisher' | 'fields'> & {
  status: 'ok' | 'failed' | 'needs_check';
};

export type DatasetExcludeReason = ExcludeReason | 'too_few_facts';

export interface ReportCounts {
  candidateArticles: number;
  issues: number;
  excludedSingle: number;
  removedTooFewFacts: number;
  claims: number;
  passed: number;
  rejected: number;
  byCategory: Record<RejectCategory, number>;
  byReason: Partial<Record<RejectReason, number>>;
}

export type RejectCategory = '근거 없음' | '단일 보도' | '충돌' | '원문 확인 불가';

export interface BriefingDataset {
  version: 1;
  mode: 'demo' | 'live';
  period: PeriodKey;
  range: DateRange;
  generatedAt: string;
  lastCollectedAt: string;
  sources: PublicSource[];
  articles: ArticleMeta[];
  issues: Issue[];
  excluded: Array<{ issue: Issue; reason: DatasetExcludeReason }>;
  facts: VerifiedFact[];
  claimVerdicts: ClaimVerdict[];
  sentences: WrittenSentence[];
  sentenceVerdicts: SentenceVerdict[];
  keywordDefs: Array<{ label: string; aliases: string[] }>;
  report: ReportCounts;
  podcast?: PrebuiltPodcast;
}

export interface PrebuiltPodcast {
  issueIds: string[];
  minutes: number;
  audioPath: string;
  durationSec: number;
  title: string;
}

export function rejectCategory(r: RejectReason): RejectCategory {
  if (r === 'insufficient_support') return '단일 보도';
  if (r === 'conflict') return '충돌';
  if (r === 'unverifiable') return '원문 확인 불가';
  return '근거 없음';
}

/** FR-23: 후보 기사 수 → 이슈 수 → 주장 수 → 통과/탈락 수와 사유별 개수 */
export function buildReport(args: {
  candidateArticles: number;
  issuesBeforeExclusion: number;
  excludedSingle: number;
  removedTooFewFacts: number;
  verdicts: ClaimVerdict[];
}): ReportCounts {
  const byCategory: Record<RejectCategory, number> = { '근거 없음': 0, '단일 보도': 0, 충돌: 0, '원문 확인 불가': 0 };
  const byReason: Partial<Record<RejectReason, number>> = {};
  let passed = 0;
  for (const v of args.verdicts) {
    if (v.passed) {
      passed++;
      continue;
    }
    byCategory[rejectCategory(v.reason!)]++;
    byReason[v.reason!] = (byReason[v.reason!] ?? 0) + 1;
  }
  return {
    candidateArticles: args.candidateArticles,
    issues: args.issuesBeforeExclusion,
    excludedSingle: args.excludedSingle,
    removedTooFewFacts: args.removedTooFewFacts,
    claims: args.verdicts.length,
    passed,
    rejected: args.verdicts.length - passed,
    byCategory,
    byReason,
  };
}

// ── FR-24 증거 원장 ───────────────────────────────────────────────

export interface TraceStep {
  claimId: string;
  claimSummary: string;
  evidence: string;
  url: string;
  bodyHash: string | null;
  collectedAt: string;
  sourceName: string;
  tier: Tier;
}

/** 문장 → 주장 → 근거 문장 → 원문 URL·해시·수집 시각 */
export function traceSentence(ds: Pick<BriefingDataset, 'sentences' | 'facts' | 'articles' | 'sources'>, sentenceId: string): TraceStep[] {
  const s = ds.sentences.find((x) => x.id === sentenceId);
  if (!s) return [];
  const arts = new Map(ds.articles.map((a) => [a.id, a]));
  const srcs = new Map(ds.sources.map((x) => [x.id, x]));
  const out: TraceStep[] = [];
  const claimIds = s.kind === 'fact' ? s.claimIds : s.claimIds.length ? s.claimIds : [];
  for (const cid of claimIds) {
    const fact = ds.facts.find((f) => f.claimIds.includes(cid));
    if (!fact) continue;
    for (const e of fact.evidence) {
      const a = arts.get(e.articleId);
      const src = a ? srcs.get(a.sourceId) : undefined;
      if (!a || !src) continue;
      out.push({
        claimId: e.claimId,
        claimSummary: `${fact.claim.subject} ${fact.claim.action} ${fact.claim.object}`.trim(),
        evidence: e.text,
        url: a.url,
        bodyHash: a.bodyHash,
        collectedAt: a.collectedAt,
        sourceName: src.name,
        tier: src.tier,
      });
    }
  }
  return out;
}
