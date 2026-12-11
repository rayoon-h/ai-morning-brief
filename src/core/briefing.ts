// 화면용 순수 함수: 분야 필터, 출처 안내(FR-28), 이슈 선택(FR-31), 문자형 요약(FR-33), 근거 출처(FR-36)
import { communityLevel, extractKeywords, type KeywordCount } from './issues';
import type { BriefingDataset } from './dataset';
import { addDays } from './period';
import type { Field, Issue, PeriodKey, Tier, WrittenSentence } from './types';
import { buildScript, checkScript, type ScriptIssueInput } from './podcast';

export const FIELD_LABEL: Record<Field, string> = {
  policy: '정책·규제',
  industry: '산업',
  economy: '경제·투자',
  global: '국제',
  society: '사회(고용·교육)',
};
export const FIELD_SHORT: Record<Field, string> = {
  policy: '정책·규제',
  industry: '산업',
  economy: '경제·투자',
  global: '국제',
  society: '사회',
};
export const PERIOD_LABEL: Record<PeriodKey, string> = { '24h': '최근 24시간', week: '최근 일주일', month: '최근 한 달' };
export const PERIOD_SHORT: Record<PeriodKey, string> = { '24h': '24시간', week: '일주일', month: '한 달' };

/** FR-27 문장 미리보기 */
export function previewSentence(period: PeriodKey, fields: Field[]) {
  return {
    period: PERIOD_LABEL[period],
    fields: fields.map((f) => `AI × ${FIELD_LABEL[f]}`).join(', '),
  };
}

export function issuesForFields(ds: BriefingDataset, fields: Field[]): Issue[] {
  return ds.issues.filter((i) => i.fields.some((f) => fields.includes(f)));
}

export function excludedForFields(ds: BriefingDataset, fields: Field[]) {
  return ds.excluded.filter((e) => e.issue.fields.some((f) => fields.includes(f)));
}

export interface TierStat {
  tier: Tier;
  sources: number;
  articles: number;
  names: string[];
}

export interface SourceOverview {
  totalArticles: number;
  totalSources: number;
  issueCount: number;
  tiers: TierStat[];
  failingFields: Field[];
}

/** FR-28 출처 안내. 등급별 기사 수의 합 = 전체 기사 수 */
export function sourceOverview(ds: BriefingDataset, fields: Field[]): SourceOverview {
  const srcById = new Map(ds.sources.map((s) => [s.id, s]));
  const arts = ds.articles.filter((a) => a.fields.some((f) => fields.includes(f)) && srcById.has(a.sourceId));
  const tiers: TierStat[] = (['T1', 'T2', 'T3'] as Tier[]).map((tier) => {
    const ofTier = arts.filter((a) => srcById.get(a.sourceId)!.tier === tier);
    const srcIds = [...new Set(ofTier.map((a) => a.sourceId))];
    const names = srcIds
      .map((id) => ({ id, n: ofTier.filter((a) => a.sourceId === id).length }))
      .sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
      .map((x) => srcById.get(x.id)!.name);
    return { tier, sources: srcIds.length, articles: ofTier.length, names };
  });
  return {
    totalArticles: arts.length,
    totalSources: tiers.reduce((s, t) => s + t.sources, 0),
    issueCount: issuesForFields(ds, fields).length,
    tiers,
    failingFields: failingFields(ds, fields),
  };
}

/** FR-45: 출처 일부 또는 전부가 실패한 분야 */
export function failingFields(ds: Pick<BriefingDataset, 'sources'>, fields: Field[]): Field[] {
  return fields.filter((f) => ds.sources.some((s) => s.fields.includes(f) && s.status !== 'ok'));
}

export function keywordsFor(ds: BriefingDataset, issues: Issue[]): KeywordCount[] {
  const titles = new Map(ds.articles.map((a) => [a.id, a.title]));
  return extractKeywords(
    issues.map((i) => ({ id: i.id, title: headlineOf(ds, i), articleTitles: i.articleIds.map((id) => titles.get(id) ?? '') })),
    ds.keywordDefs,
  );
}

// ── FR-31 이슈 선택 ───────────────────────────────────────────────

export const MAX_SELECTION = 8;

export function toggleSelection(selected: string[], id: string): { selected: string[]; limitHit: boolean } {
  if (selected.includes(id)) return { selected: selected.filter((x) => x !== id), limitHit: false };
  if (selected.length >= MAX_SELECTION) return { selected, limitHit: true };
  return { selected: [...selected, id], limitHit: false };
}

// ── 이슈별 문장 ───────────────────────────────────────────────────

const verdictOk = (ds: Pick<BriefingDataset, 'sentenceVerdicts'>) => {
  const ok = new Set(ds.sentenceVerdicts.filter((v) => v.passed).map((v) => v.sentenceId));
  return (s: WrittenSentence) => ok.has(s.id);
};

export function keptSentences(ds: Pick<BriefingDataset, 'sentences' | 'sentenceVerdicts'>, issueId: string) {
  const ok = verdictOk(ds);
  return ds.sentences.filter((s) => s.issueId === issueId && ok(s));
}

function slot(ds: Pick<BriefingDataset, 'sentences' | 'sentenceVerdicts'>, issueId: string, name: WrittenSentence['slot']) {
  return keptSentences(ds, issueId).filter((s) => s.slot === name);
}

export function headlineOf(ds: Pick<BriefingDataset, 'sentences' | 'sentenceVerdicts'>, issue: Issue): string {
  return slot(ds, issue.id, 'headline')[0]?.text ?? issue.title;
}

export function oneLinerOf(ds: Pick<BriefingDataset, 'sentences' | 'sentenceVerdicts'>, issue: Issue): string {
  return slot(ds, issue.id, 'easy')[0]?.text ?? issue.oneLiner;
}

/** 원문 링크: 제목 문장이 인용한 사실의 근거 중 T1을 먼저 */
export function primaryLink(ds: BriefingDataset, issue: Issue): string {
  const head = slot(ds, issue.id, 'headline')[0] ?? slot(ds, issue.id, 'what')[0];
  const tier = new Map(ds.sources.map((s) => [s.id, s.tier]));
  const rank = { T1: 0, T2: 1, T3: 2 } as const;
  const facts = ds.facts.filter((f) => f.issueId === issue.id && (!head || f.claimIds.some((c) => head.claimIds.includes(c))));
  const ev = facts.flatMap((f) => f.evidence).sort((a, b) => rank[tier.get(a.sourceId) ?? 'T3'] - rank[tier.get(b.sourceId) ?? 'T3'] || a.articleId.localeCompare(b.articleId));
  return ev[0]?.url ?? ds.articles.find((a) => a.id === issue.articleIds[0])?.url ?? '';
}

export function communityLabel(issue: Issue) {
  return communityLevel(issue.communityCount);
}

export function evidenceLine(issue: Issue): string {
  const parts: string[] = [];
  if (issue.t1Publishers.length) parts.push('공식 발표');
  if (issue.independentT2) parts.push(`매체 ${issue.independentT2}곳`);
  const head = parts.join(' + ');
  const c = communityLabel(issue);
  return c ? `${head} · 커뮤니티 반응 ${c}` : head;
}

// ── FR-33 문자형 요약 ─────────────────────────────────────────────

function md(ymd: string) {
  const [, m, d] = ymd.split('-').map(Number);
  return `${m}/${d}`;
}

export function rangeLabel(ds: Pick<BriefingDataset, 'range'>): string {
  return ds.range.start === ds.range.end ? md(ds.range.end) : `${md(ds.range.start)}~${md(ds.range.end)}`;
}

export function rangeLabelKo(ds: Pick<BriefingDataset, 'range'>): string {
  const f = (ymd: string) => {
    const [, m, d] = ymd.split('-').map(Number);
    return { m, d };
  };
  const s = f(ds.range.start);
  const e = f(ds.range.end);
  if (ds.range.start === ds.range.end) return `${e.m}월 ${e.d}일`;
  return s.m === e.m ? `${s.m}월 ${s.d}일~${e.d}일` : `${s.m}월 ${s.d}일~${e.m}월 ${e.d}일`;
}

export interface SummaryItem {
  issueId: string;
  fact: string;
  implication: string | null;
  link: string;
}

export function summaryItems(ds: BriefingDataset, issueIds: string[]): SummaryItem[] {
  return orderedIssues(ds, issueIds).map((issue) => ({
    issueId: issue.id,
    fact: headlineOf(ds, issue),
    implication: slot(ds, issue.id, 'implication')[0]?.text ?? null,
    link: primaryLink(ds, issue),
  }));
}

export function orderedIssues(ds: BriefingDataset, issueIds: string[]): Issue[] {
  return ds.issues.filter((i) => issueIds.includes(i.id));
}

export function reportText(ds: BriefingDataset, issueIds: string[]): string {
  const items = summaryItems(ds, issueIds);
  const lines = [`[AI 브리프 ${rangeLabel(ds)}] 핵심 ${items.length}건`, ''];
  items.forEach((it, i) => {
    lines.push(`${i + 1}. ${it.fact}`);
    if (it.implication) lines.push(` → ${it.implication}`);
    lines.push(` ${it.link}`, '');
  });
  return lines.join('\n').trimEnd();
}

export function chatText(ds: BriefingDataset, issueIds: string[], archiveUrl: string): string {
  const issues = orderedIssues(ds, issueIds);
  const lines = [`[AI 브리프 ${rangeLabel(ds)}] 꼭 알아둘 AI 소식 ${issues.length}가지`, ''];
  issues.forEach((issue, i) => lines.push(`${i + 1}. ${oneLinerOf(ds, issue)}`));
  lines.push('', `자세히 보기: ${archiveUrl}`);
  return lines.join('\n');
}

// ── 3단계 검증 결과와 근거 출처 (FR-36) ───────────────────────────

export function sentenceStats(ds: BriefingDataset, issueIds: string[]) {
  const sents = ds.sentences.filter((s) => issueIds.includes(s.issueId));
  const ids = new Set(sents.map((s) => s.id));
  const verdicts = ds.sentenceVerdicts.filter((v) => ids.has(v.sentenceId));
  const failed = verdicts.filter((v) => !v.passed);
  return {
    total: sents.length,
    passed: verdicts.length - failed.length,
    failed: failed.length,
    valueFailures: failed.filter((v) => v.reason === 'unsupported_value').length,
    nameFailures: failed.filter((v) => v.reason === 'unsupported_name').length,
    otherFailures: failed.filter((v) => v.reason !== 'unsupported_value' && v.reason !== 'unsupported_name').length,
  };
}

export interface EvidenceRow {
  issueId: string;
  badge: Issue['badge'];
  label: string;
  sources: string[];
  confirmed: number;
  dropped: number;
}

export function evidenceRows(ds: BriefingDataset, issueIds: string[]): EvidenceRow[] {
  const src = new Map(ds.sources.map((s) => [s.id, s]));
  return orderedIssues(ds, issueIds).map((issue) => {
    const sents = ds.sentences.filter((s) => s.issueId === issue.id);
    const kept = keptSentences(ds, issue.id);
    const usedSources = [
      ...new Set(
        ds.facts
          .filter((f) => f.issueId === issue.id)
          .flatMap((f) => f.evidence.map((e) => src.get(e.sourceId)?.name ?? e.sourceId)),
      ),
    ].sort();
    return {
      issueId: issue.id,
      badge: issue.badge,
      label: headlineOf(ds, issue),
      sources: usedSources,
      confirmed: kept.length,
      dropped: sents.length - kept.length,
    };
  });
}

// ── 날짜 표시 ─────────────────────────────────────────────────────

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
export function longKoreanDate(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${WEEKDAY[d.getUTCDay()]}요일`;
}

export function nextDay(ymd: string) {
  return addDays(ymd, 1);
}

// ── 팟캐스트 대본 (FR-38): 검증된 요약 문장만 쓴다 ────────────────

export function scriptInputs(ds: BriefingDataset, issueIds: string[]): ScriptIssueInput[] {
  return orderedIssues(ds, issueIds).map((issue) => ({
    headline: headlineOf(ds, issue),
    what: slot(ds, issue.id, 'what').map((s) => s.text),
    why: slot(ds, issue.id, 'why')[0]?.text ?? null,
    implication: slot(ds, issue.id, 'implication')[0]?.text ?? null,
  }));
}

export function podcastScript(ds: BriefingDataset, issueIds: string[], minutes: number) {
  const inputs = scriptInputs(ds, issueIds);
  const turns = buildScript(inputs, minutes, PERIOD_LABEL[ds.period]);
  const summaryTexts = [
    ...inputs.flatMap((i) => [i.headline, ...i.what, i.why ?? '', i.implication ?? '']),
    PERIOD_LABEL[ds.period],
    `${inputs.length}가지`,
  ];
  return checkScript(turns, summaryTexts);
}

export function podcastTitle(ds: BriefingDataset, issueIds: string[]): string {
  const first = orderedIssues(ds, issueIds)[0];
  const lead = first ? FIELD_SHORT[first.fields[0]] : 'AI';
  return `${PERIOD_LABEL[ds.period].replace('최근 ', '이번 ')} AI, ${lead} 소식부터`;
}
