// FR-06 사건 클러스터링, FR-07 독립성, FR-08 단일 보도 제외, FR-09 중요도, FR-10 키워드, FR-11 정렬
import { addDays, effectiveDate, PERIOD_DAYS } from './period';
import {
  extractValuesWithEnglishDates,
  findDictionaryNames,
  jaccard,
  normalizeText,
  tokenize,
  type NameDictionary,
} from './text';
import type { Article, Badge, Field, Issue, PeriodKey, ScoreBreakdown, Source } from './types';

// ── 설정 ───────────────────────────────────────────────────────────

export interface ClusterConfig {
  /** 묶음 점수 임계값 (0~1) */
  threshold: number;
  /** 사건일 차이가 이보다 크면 같은 사건으로 보지 않는다 */
  maxDayGap: number;
  /** 독립 판정용 본문 유사도 기준 (이상이면 같은 기사로 본다) */
  sameBodySimilarity: number;
}

export const DEFAULT_CLUSTER_CONFIG: ClusterConfig = { threshold: 0.5, maxDayGap: 2, sameBodySimilarity: 0.6 };

export interface ScoringConfig {
  weights: {
    sourceStrength: number;
    independentOutlets: number;
    businessRelevance: number;
    novelty: number;
    communityBuzz: number;
    recency: number;
  };
  caps: { independentOutlets: number; businessRelevance: number; communityBuzz: number };
  /** 경영 관련 키워드 (규제·투자·고용 등) */
  relevanceKeywords: string[];
  /** 커뮤니티 반응 '높음' 기준 (T3 글 수) */
  buzzHighAt: number;
}

export const DEFAULT_SCORING: ScoringConfig = {
  weights: { sourceStrength: 30, independentOutlets: 20, businessRelevance: 20, novelty: 15, communityBuzz: 10, recency: 5 },
  caps: { independentOutlets: 4, businessRelevance: 4, communityBuzz: 3 },
  relevanceKeywords: ['규제', '법안', '투자', '고용', '감원', '인수', '공시', 'regulation', 'investment', 'layoff'],
  buzzHighAt: 2,
};

export interface KeywordDef {
  label: string;
  aliases: string[];
}

// ── FR-06 사건 클러스터링 ──────────────────────────────────────────

interface Features {
  id: string;
  date: string;
  entities: string[];
  tokens: string[];
  values: string[];
}

function features(a: Article, dict: NameDictionary): Features {
  const text = `${a.title}\n${(a.body ?? '').slice(0, 800)}`;
  return {
    id: a.id,
    date: effectiveDate(a).date,
    entities: findDictionaryNames(text, dict),
    tokens: tokenize(text),
    values: extractValuesWithEnglishDates(text),
  };
}

function dayGap(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

/**
 * 두 기사가 같은 사건인지 판정하는 점수 (0~1). 개체 40%, 단어 40%, 값 20%.
 * - 한쪽에 개체가 없으면 개체 항목을 빼고 나머지로 다시 비율을 맞춘다.
 * - 공통 개체가 2개 이상이면(예: 회사 + 제품) 언어가 달라도 같은 사건일 가능성이 높아 가산한다.
 */
export function pairSimilarity(x: Features, y: Features): number {
  const t = Math.min(1, jaccard(x.tokens, y.tokens) * 2);
  const v = x.values.length && y.values.length ? jaccard(x.values, y.values) : 0;
  if (!x.entities.length || !y.entities.length) return (0.4 * t + 0.2 * v) / 0.6;
  const e = jaccard(x.entities, y.entities);
  const shared = x.entities.filter((n) => y.entities.includes(n)).length;
  const bonus = shared >= 2 ? 0.15 : 0;
  return Math.min(1, 0.4 * e + 0.4 * t + 0.2 * v + bonus);
}

export function clusterArticles(
  articles: Article[],
  dict: NameDictionary,
  cfg: ClusterConfig = DEFAULT_CLUSTER_CONFIG,
): string[][] {
  const sorted = [...articles].sort((a, b) => a.id.localeCompare(b.id));
  const feats = sorted.map((a) => features(a, dict));
  const parent = feats.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));

  for (let i = 0; i < feats.length; i++) {
    for (let j = i + 1; j < feats.length; j++) {
      const x = feats[i];
      const y = feats[j];
      if (dayGap(x.date, y.date) > cfg.maxDayGap) continue;
      // 같은 회사라도 행위가 다르면 따로: 공통 개체가 있어도 단어·값이 겹치지 않으면 점수가 임계값을 넘지 못한다
      if (x.entities.length && y.entities.length && jaccard(x.entities, y.entities) === 0) continue;
      if (pairSimilarity(x, y) >= cfg.threshold) {
        const a = find(i);
        const b = find(j);
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
      }
    }
  }
  const groups = new Map<number, string[]>();
  feats.forEach((f, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(f.id);
  });
  return [...groups.values()].map((g) => g.sort()).sort((a, b) => a[0].localeCompare(b[0]));
}

// ── FR-07 독립성 ──────────────────────────────────────────────────

/**
 * T2 기사들의 독립 출처 수. 발행사가 같거나, 통신사 크레딧이 같거나,
 * 본문 유사도가 기준 이상이면 같은 출처로 묶는다. T3는 세지 않는다.
 */
export function countIndependent(
  articles: Article[],
  sources: Map<string, Source>,
  cfg: ClusterConfig = DEFAULT_CLUSTER_CONFIG,
): number {
  const t2 = articles
    .filter((a) => sources.get(a.sourceId)?.tier === 'T2')
    .sort((a, b) => a.id.localeCompare(b.id));
  const parent = t2.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const tokens = t2.map((a) => tokenize(a.body ?? a.title));
  for (let i = 0; i < t2.length; i++) {
    for (let j = i + 1; j < t2.length; j++) {
      const si = sources.get(t2[i].sourceId)!;
      const sj = sources.get(t2[j].sourceId)!;
      const samePublisher = si.publisher === sj.publisher;
      const sameWire =
        !!t2[i].wireCredit && !!t2[j].wireCredit && normalizeText(t2[i].wireCredit!) === normalizeText(t2[j].wireCredit!);
      const sameBody = jaccard(tokens[i], tokens[j]) >= cfg.sameBodySimilarity;
      if (samePublisher || sameWire || sameBody) parent[find(j)] = find(i);
    }
  }
  return new Set(t2.map((_, i) => find(i))).size;
}

// ── 이슈 만들기 + FR-08 + FR-09 ───────────────────────────────────

export type ExcludeReason = 'single_report' | 'no_evidence_source';

export interface ExcludedIssue {
  issue: Issue;
  reason: ExcludeReason;
}

export interface BuildIssuesInput {
  articles: Article[];
  sources: Source[];
  entities: NameDictionary;
  period: PeriodKey;
  endDate: string;
  /** 지난 브리핑 이슈의 토큰 묶음 (새로움 계산용) */
  history?: string[][];
  cluster?: ClusterConfig;
  scoring?: ScoringConfig;
}

export interface BuildIssuesResult {
  issues: Issue[];
  excluded: ExcludedIssue[];
}

export function buildIssues(input: BuildIssuesInput): BuildIssuesResult {
  const cfg = input.cluster ?? DEFAULT_CLUSTER_CONFIG;
  const scoring = input.scoring ?? DEFAULT_SCORING;
  const srcMap = new Map(input.sources.map((s) => [s.id, s]));
  const known = input.articles.filter((a) => srcMap.has(a.sourceId));
  const byId = new Map(known.map((a) => [a.id, a]));
  const groups = clusterArticles(known, input.entities, cfg);

  const issues: Issue[] = [];
  const excluded: ExcludedIssue[] = [];

  for (const ids of groups) {
    const arts = ids.map((id) => byId.get(id)!);
    const tierOf = (a: Article) => srcMap.get(a.sourceId)!.tier;
    // T3(커뮤니티)만 있는 묶음은 이슈 후보가 아니다 — 화제성 점수는 이슈에 붙을 때만 쓴다
    const t1 = arts.filter((a) => tierOf(a) === 'T1');
    const t3 = arts.filter((a) => tierOf(a) === 'T3');
    const t1Publishers = [...new Set(t1.map((a) => srcMap.get(a.sourceId)!.publisher))].sort();
    const independentT2 = countIndependent(arts, srcMap, cfg);
    const rep = representative(arts, srcMap);
    const dates = arts.map((a) => effectiveDate(a));
    const repDate = effectiveDate(rep);
    const fields = [...new Set(arts.flatMap((a) => a.fields))].sort(byFieldOrder);

    const badge: Badge | null = t1Publishers.length > 0 ? 'official' : independentT2 >= 2 ? 'multi' : null;
    const issue: Issue = {
      id: `iss-${ids[0]}`,
      articleIds: ids,
      title: rep.title,
      oneLiner: firstSentence(rep.body ?? ''),
      fields,
      eventDate: repDate.date,
      dateIsPublished: dates.every((d) => d.isPublished),
      t1Publishers,
      independentT2,
      communityCount: t3.length,
      badge,
      score: null,
    };

    if (!badge) {
      if (t1.length + independentT2 === 0) {
        excluded.push({ issue, reason: 'no_evidence_source' });
      } else {
        excluded.push({ issue, reason: 'single_report' });
      }
      continue;
    }
    issue.score = scoreIssue(issue, arts, input, scoring);
    issues.push(issue);
  }

  return { issues: rankIssues(issues), excluded: excluded.sort((a, b) => a.issue.id.localeCompare(b.issue.id)) };
}

const FIELD_ORDER: Field[] = ['policy', 'industry', 'economy', 'global', 'society'];
function byFieldOrder(a: Field, b: Field) {
  return FIELD_ORDER.indexOf(a) - FIELD_ORDER.indexOf(b);
}

function representative(arts: Article[], src: Map<string, Source>): Article {
  const rank = { T1: 0, T2: 1, T3: 2 } as const;
  return [...arts].sort(
    (a, b) =>
      rank[src.get(a.sourceId)!.tier] - rank[src.get(b.sourceId)!.tier] ||
      a.publishedAt.localeCompare(b.publishedAt) ||
      a.id.localeCompare(b.id),
  )[0];
}

function firstSentence(body: string): string {
  const m = body.trim().match(/^.+?(?:[.!?。](?=\s|$)|다\.(?=\s|$))/s);
  return (m ? m[0] : body.slice(0, 120)).trim();
}

export function scoreIssue(
  issue: Issue,
  arts: Article[],
  input: Pick<BuildIssuesInput, 'entities' | 'history' | 'period' | 'endDate'>,
  cfg: ScoringConfig = DEFAULT_SCORING,
): ScoreBreakdown {
  const w = cfg.weights;
  const text = arts.map((a) => `${a.title} ${a.body ?? ''}`).join('\n');

  const strength = issue.t1Publishers.length > 0 ? 1 : issue.independentT2 >= 3 ? 0.5 : 0;
  const outlets = Math.min(issue.independentT2, cfg.caps.independentOutlets) / cfg.caps.independentOutlets;
  const norm = normalizeText(text);
  const hits =
    findDictionaryNames(text, input.entities).length +
    cfg.relevanceKeywords.filter((k) => norm.includes(normalizeText(k))).length;
  const relevance = Math.min(hits, cfg.caps.businessRelevance) / cfg.caps.businessRelevance;

  const toks = tokenize(arts.map((a) => a.title).join(' '));
  const maxPrev = Math.max(0, ...(input.history ?? []).map((h) => jaccard(toks, h)));
  const novelty = 1 - Math.min(1, maxPrev * 2);

  const buzz = Math.min(issue.communityCount, cfg.caps.communityBuzz) / cfg.caps.communityBuzz;
  const days = PERIOD_DAYS[input.period];
  const age = Math.max(0, (Date.parse(`${input.endDate}T00:00:00Z`) - Date.parse(`${issue.eventDate}T00:00:00Z`)) / 86_400_000);
  const recency = Math.max(0, 1 - age / days);

  const parts = {
    sourceStrength: Math.round(w.sourceStrength * strength),
    independentOutlets: Math.round(w.independentOutlets * outlets),
    businessRelevance: Math.round(w.businessRelevance * relevance),
    novelty: Math.round(w.novelty * novelty),
    communityBuzz: Math.round(w.communityBuzz * buzz),
    recency: Math.round(w.recency * recency),
  };
  const total = Object.values(parts).reduce((s, x) => s + x, 0);
  return { ...parts, total };
}

// ── FR-11 정렬 ────────────────────────────────────────────────────

export function rankIssues(issues: Issue[]): Issue[] {
  return [...issues].sort((a, b) => (b.score?.total ?? 0) - (a.score?.total ?? 0) || a.id.localeCompare(b.id));
}

// ── FR-10 키워드 ──────────────────────────────────────────────────

export interface KeywordCount {
  label: string;
  count: number;
  issueIds: string[];
}

/** 이슈 제목(와 묶인 기사 제목)에서 사전의 명사구를 찾아, 언급된 이슈 수 순 상위 N개. LLM 없음. */
export function extractKeywords(
  issues: Array<Pick<Issue, 'id' | 'title'> & { articleTitles?: string[] }>,
  defs: KeywordDef[],
  limit = 6,
): KeywordCount[] {
  const out: KeywordCount[] = [];
  for (const d of defs) {
    const needles = [d.label, ...d.aliases].map(normalizeText);
    const ids = issues
      .filter((i) => {
        const t = normalizeText([i.title, ...(i.articleTitles ?? [])].join(' '));
        return needles.some((n) => t.includes(n));
      })
      .map((i) => i.id)
      .sort();
    if (ids.length) out.push({ label: d.label, count: ids.length, issueIds: ids });
  }
  return out.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko')).slice(0, limit);
}

export function communityLevel(count: number, cfg: ScoringConfig = DEFAULT_SCORING): '높음' | '보통' | null {
  if (count <= 0) return null;
  return count >= cfg.buzzHighAt ? '높음' : '보통';
}

export { addDays };
