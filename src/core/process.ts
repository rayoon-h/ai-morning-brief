// 스냅샷 + 추출 주장 + 작성 문장 → 브리핑 데이터. 같은 입력이면 같은 결과 (FR-11).
import { verifyClaims } from './claims';
import { buildReport, type ArticleMeta, type BriefingDataset, type PublicSource } from './dataset';
import { buildIssues, type ClusterConfig, type KeywordDef, type ScoringConfig } from './issues';
import { filterByPeriod, periodRange } from './period';
import type { NameDictionary } from './text';
import type { Article, Claim, Issue, LegalStage, PeriodKey, Source, WrittenSentence } from './types';
import { checkSentences } from './writing';

export interface AnalyzeInput {
  period: PeriodKey;
  endDate: string;
  articles: Article[];
  sources: Source[];
  entities: NameDictionary;
  billStages?: Record<string, LegalStage>;
  history?: string[][];
  cluster?: ClusterConfig;
  scoring?: ScoringConfig;
}

/** 1단계: 기간 필터 → 묶기 → 단일 보도 제외 → 점수 */
export function analyzeIssues(input: AnalyzeInput) {
  const range = periodRange(input.period, input.endDate);
  const readable = new Set(input.sources.filter((s) => s.enabled).map((s) => s.id));
  const articles = filterByPeriod(input.articles, range).filter((a) => readable.has(a.sourceId));
  const built = buildIssues({ ...input, articles });
  return { range, articles, ...built };
}

/** 2단계: 주장 검증 후 이슈 확정 */
export function verifyIssues(input: AnalyzeInput & { claims: Claim[] }, analyzed: ReturnType<typeof analyzeIssues>) {
  const articleIds = new Set(analyzed.articles.map((a) => a.id));
  const verified = verifyClaims({
    claims: input.claims.filter((c) => articleIds.has(c.articleId)),
    articles: analyzed.articles,
    sources: input.sources,
    issues: analyzed.issues,
    entities: input.entities,
    billStages: input.billStages,
  });
  const kept = analyzed.issues.filter((i) => verified.keptIssueIds.includes(i.id));
  const removed = analyzed.issues.filter((i) => verified.removedIssueIds.includes(i.id));
  return { ...verified, issues: kept, removedIssues: removed };
}

export interface AssembleInput extends AnalyzeInput {
  claims: Claim[];
  sentences: WrittenSentence[];
  keywordDefs: KeywordDef[];
  sourceStatus?: Record<string, PublicSource['status']>;
  generatedAt: string;
  lastCollectedAt: string;
  mode: BriefingDataset['mode'];
}

/** 3단계: 작성 문장 검사까지 마친 데이터셋 */
export function assembleDataset(input: AssembleInput): BriefingDataset {
  const analyzed = analyzeIssues(input);
  const v = verifyIssues(input, analyzed);
  const keptIds = new Set(v.issues.map((i) => i.id));
  const sentences = input.sentences
    .filter((s) => keptIds.has(s.issueId))
    .sort((a, b) => a.id.localeCompare(b.id));
  const sc = checkSentences(sentences, { facts: v.facts, entities: input.entities });

  const usedSourceIds = new Set(analyzed.articles.map((a) => a.sourceId));
  const sources: PublicSource[] = input.sources
    .filter((s) => s.enabled && (usedSourceIds.has(s.id) || input.sourceStatus?.[s.id]))
    .map((s) => ({ id: s.id, name: s.name, tier: s.tier, publisher: s.publisher, fields: s.fields, status: input.sourceStatus?.[s.id] ?? 'ok' }));

  const articles: ArticleMeta[] = analyzed.articles
    .map(({ body: _b, wireCredit: _w, ...meta }) => meta)
    .sort((a, b) => a.id.localeCompare(b.id));

  const excluded: BriefingDataset['excluded'] = [
    ...analyzed.excluded.map((e) => ({ issue: e.issue, reason: e.reason })),
    ...v.removedIssues.map((issue: Issue) => ({ issue, reason: 'too_few_facts' as const })),
  ];

  return {
    version: 1,
    mode: input.mode,
    period: input.period,
    range: analyzed.range,
    generatedAt: input.generatedAt,
    lastCollectedAt: input.lastCollectedAt,
    sources,
    articles,
    issues: v.issues,
    excluded,
    facts: v.facts,
    claimVerdicts: v.verdicts,
    sentences,
    sentenceVerdicts: sc.verdicts,
    keywordDefs: input.keywordDefs,
    report: buildReport({
      candidateArticles: analyzed.articles.length,
      issuesBeforeExclusion: analyzed.issues.length + analyzed.excluded.length,
      excludedSingle: analyzed.excluded.filter((e) => e.reason === 'single_report').length,
      removedTooFewFacts: v.removedIssues.length,
      verdicts: v.verdicts,
    }),
  };
}
