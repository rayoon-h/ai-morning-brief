// FR-12 ~ FR-19 주장 검증. 판정은 모두 코드가 한다.
import { countIndependent, DEFAULT_CLUSTER_CONFIG } from './issues';
import {
  containsNormalized,
  extractLatinNames,
  extractValuesWithEnglishDates,
  findDictionaryNames,
  missingValues,
  normalizeText,
  type NameDictionary,
} from './text';
import type {
  Article,
  Claim,
  ClaimLabel,
  ClaimType,
  ClaimVerdict,
  Issue,
  LegalStage,
  RejectReason,
  Source,
} from './types';
import { LEGAL_STAGES } from './types';

// ── FR-12 추출 형식 ───────────────────────────────────────────────

const CLAIM_TYPES: ClaimType[] = ['event', 'figure', 'legal_stage', 'party_claim', 'forecast', 'survey', 'opinion'];
const REQUIRED_STRINGS = ['subject', 'action', 'object', 'type', 'evidence'] as const;
const NULLABLE_STRINGS = ['value', 'unit', 'period'] as const;

/** LLM 응답 한 건을 검사한다. 필드가 빠졌거나 형식이 틀리면 오류 목록을 돌려준다. */
export function validateClaimShape(x: unknown): string[] {
  const e: string[] = [];
  if (!x || typeof x !== 'object') return ['객체가 아님'];
  const o = x as Record<string, unknown>;
  for (const k of REQUIRED_STRINGS) if (typeof o[k] !== 'string' || !(o[k] as string).trim()) e.push(`${k} 없음`);
  for (const k of NULLABLE_STRINGS) if (!(k in o) || (o[k] !== null && typeof o[k] !== 'string')) e.push(`${k} 없음`);
  if (typeof o.type === 'string' && !CLAIM_TYPES.includes(o.type as ClaimType)) e.push('알 수 없는 type');
  if (o.stage != null && !LEGAL_STAGES.includes(o.stage as LegalStage)) e.push('알 수 없는 stage');
  if (o.sampleSize != null && typeof o.sampleSize !== 'number') e.push('sampleSize 형식');
  return e;
}

export interface ExtractionParseResult {
  claims: Claim[];
  errors: string[];
}

/** 문서 한 건의 추출 응답 전체를 검사한다. 한 건이라도 틀리면 응답 전체를 거부한다 (재요청 대상). */
export function parseExtraction(articleId: string, raw: unknown): ExtractionParseResult {
  const list = (raw as { claims?: unknown })?.claims;
  if (!Array.isArray(list)) return { claims: [], errors: ['claims 배열 없음'] };
  const errors: string[] = [];
  list.forEach((c, i) => validateClaimShape(c).forEach((m) => errors.push(`#${i}: ${m}`)));
  if (errors.length) return { claims: [], errors };
  const claims = list.map((c, i) => ({ ...(c as Omit<Claim, 'id' | 'articleId'>), id: `${articleId}-c${i + 1}`, articleId }));
  return { claims, errors: [] };
}

// ── 단위 사전 (FR-15) ─────────────────────────────────────────────

export const UNIT_DICTIONARY: NameDictionary = {
  달러: ['$', 'dollar', 'usd', 'dollars'],
  원: ['₩', 'won', 'krw', '원'],
  유로: ['€', 'euro', 'eur'],
  '%': ['%', 'percent', '퍼센트', 'per cent'],
  명: ['명', 'people', 'employees', 'workers', 'jobs'],
};

function unitPresent(unit: string, evidence: string): boolean {
  const u = normalizeText(unit);
  if (!u) return true;
  for (const [canon, aliases] of Object.entries(UNIT_DICTIONARY)) {
    const all = [canon, ...aliases].map(normalizeText);
    if (all.includes(u) || u.includes(normalizeText(canon))) {
      const ev = normalizeText(evidence);
      return all.some((a) => ev.includes(a));
    }
  }
  return containsNormalized(evidence, unit);
}

// ── FR-13 ~ FR-19 ─────────────────────────────────────────────────

export interface VerifyInput {
  claims: Claim[];
  articles: Article[];
  sources: Source[];
  issues: Issue[];
  entities: NameDictionary;
  /** 국회 의안정보 API의 법안 단계 (billId → 단계) */
  billStages?: Record<string, LegalStage>;
}

export interface VerifiedFact {
  key: string;
  issueId: string;
  label: ClaimLabel;
  claim: Claim; // 대표 주장 (T1 우선, id 오름차순)
  claimIds: string[];
  evidence: Array<{ claimId: string; articleId: string; sourceId: string; url: string; text: string }>;
}

export interface VerifyResult {
  verdicts: ClaimVerdict[];
  facts: VerifiedFact[];
  /** 통과한 사실이 2개 이상인 이슈 (FR-19) */
  keptIssueIds: string[];
  removedIssueIds: string[];
}

export const MIN_FACTS_PER_ISSUE = 2;

function canonicalName(s: string, dict: NameDictionary): string {
  return findDictionaryNames(s, dict)[0] ?? normalizeText(s);
}

/** 같은 사실인지 묶는 열쇠: 주체 + 유형 + 값 */
export function factKey(c: Claim, dict: NameDictionary): string {
  const vals = [...new Set(extractValuesWithEnglishDates(`${c.value ?? ''} ${c.period ?? ''} ${c.targetYear ?? ''}`))].sort();
  const base = vals.length ? vals.join(',') : normalizeText(c.object).slice(0, 40);
  return `${canonicalName(c.subject, dict)}|${c.type === 'figure' ? 'event' : c.type}|${base}`;
}

/** 같은 주체·지표·기간이면 값이 같아야 한다 (FR-18) */
function conflictKey(c: Claim, dict: NameDictionary): string {
  return `${canonicalName(c.subject, dict)}|${normalizeText(c.object)}|${normalizeText(c.period ?? '')}`;
}

/** 근거 문장 단위 검사 (FR-13, FR-14). 통과면 null. */
export function checkEvidence(
  c: Claim,
  article: Article | undefined,
  dict: NameDictionary,
): { reason: RejectReason; detail: string } | null {
  if (!article || article.access !== 'ok' || !article.body) {
    return { reason: 'unverifiable', detail: article ? `원문 ${article.access}` : '원문 없음' };
  }
  if (!containsNormalized(article.body, c.evidence)) {
    return { reason: 'span_not_found', detail: '근거 문장이 원문에 없음' };
  }
  const valueText = [c.value, c.period, c.targetYear].filter(Boolean).join(' ');
  const missing = missingValues(valueText, c.evidence);
  if (missing.length) return { reason: 'value_mismatch', detail: `근거에 없는 값: ${missing.join(', ')}` };
  if (c.unit && !unitPresent(c.unit, c.evidence)) return { reason: 'value_mismatch', detail: `근거에 없는 단위: ${c.unit}` };

  // 고유명사: 사전의 이름은 별칭까지, 사전 밖 라틴 이름은 글자 그대로
  const nameText = `${c.subject} ${c.object}`;
  const evNames = new Set(findDictionaryNames(c.evidence, dict));
  for (const n of findDictionaryNames(nameText, dict)) {
    if (!evNames.has(n)) return { reason: 'value_mismatch', detail: `근거에 없는 이름: ${n}` };
  }
  const dictAliases = new Set(Object.entries(dict).flatMap(([k, v]) => [k, ...v].map(normalizeText)));
  for (const n of extractLatinNames(nameText)) {
    if (dictAliases.has(normalizeText(n))) continue;
    if (!containsNormalized(c.evidence, n)) return { reason: 'value_mismatch', detail: `근거에 없는 이름: ${n}` };
  }
  return null;
}

function labelFor(t: ClaimType): ClaimLabel {
  if (t === 'party_claim') return '주장';
  if (t === 'forecast') return '전망';
  if (t === 'survey') return '설문';
  return '사실';
}

export function verifyClaims(input: VerifyInput): VerifyResult {
  const dict = input.entities;
  const artById = new Map(input.articles.map((a) => [a.id, a]));
  const srcById = new Map(input.sources.map((s) => [s.id, s]));
  const issueOfArticle = new Map<string, string>();
  for (const iss of input.issues) for (const id of iss.articleIds) issueOfArticle.set(id, iss.id);

  const claims = [...input.claims]
    .filter((c) => issueOfArticle.has(c.articleId))
    .sort((a, b) => a.id.localeCompare(b.id));
  const verdicts = new Map<string, ClaimVerdict>();
  const reject = (c: Claim, reason: RejectReason, detail?: string, support: string[] = []) =>
    verdicts.set(c.id, { claimId: c.id, passed: false, reason, detail, supportingArticleIds: support });

  // 1단계: 근거 문장·값 검사와 유형별 필수 항목
  const stage1: Claim[] = [];
  for (const c of claims) {
    const art = artById.get(c.articleId);
    const tier = art ? srcById.get(art.sourceId)?.tier : undefined;
    const ev = checkEvidence(c, art, dict);
    if (ev) {
      reject(c, ev.reason, ev.detail);
      continue;
    }
    if (c.type === 'opinion') {
      reject(c, 'opinion_not_fact', '의견·평가는 사실 칸에 쓸 수 없음');
      continue;
    }
    if (tier === 'T3') {
      reject(c, 'insufficient_support', '커뮤니티 출처는 근거로 쓰지 않음');
      continue;
    }
    const missing = requiredMissing(c, art!);
    if (missing.length) {
      reject(c, 'missing_fields', `빠진 항목: ${missing.join(', ')}`);
      continue;
    }
    stage1.push(c);
  }

  // 2단계: 출처 간 충돌 (FR-18). 같은 주체·지표·기간에 값이 다르면 T1 값을 쓰고, T1이 없으면 모두 보류한다.
  const tierOfClaim = (c: Claim) => srcById.get(artById.get(c.articleId)!.sourceId)?.tier;
  const valueSig = (c: Claim) => extractValuesWithEnglishDates(c.value!).sort().join(',');
  const byConflict = new Map<string, Claim[]>();
  for (const c of stage1.filter((x) => (x.type === 'event' || x.type === 'figure') && x.value)) {
    const k = `${issueOfArticle.get(c.articleId)}#${conflictKey(c, dict)}`;
    if (!byConflict.has(k)) byConflict.set(k, []);
    byConflict.get(k)!.push(c);
  }
  const conflicted = new Set<string>();
  for (const [, group] of byConflict) {
    if (new Set(group.map(valueSig)).size < 2) continue;
    const t1Values = new Set(group.filter((c) => tierOfClaim(c) === 'T1').map(valueSig));
    for (const c of group) {
      if (t1Values.size === 1 && t1Values.has(valueSig(c))) continue; // T1 값을 쓴다
      conflicted.add(c.id);
      reject(c, 'conflict', t1Values.size === 1 ? 'T1 값과 다름' : '출처 간 값이 달라 보류');
    }
  }
  const stage1b = stage1.filter((c) => !conflicted.has(c.id));

  // 3단계: 같은 사실끼리 모아 지지 출처 판정 (FR-16, FR-17)
  const groups = new Map<string, Claim[]>();
  for (const c of stage1b) {
    const k = `${issueOfArticle.get(c.articleId)}#${factKey(c, dict)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(c);
  }
  for (const [, group] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const supportArts = [...new Set(group.map((c) => c.articleId))].sort().map((id) => artById.get(id)!);
    const hasT1 = supportArts.some((a) => srcById.get(a.sourceId)?.tier === 'T1');
    const indep = countIndependent(supportArts, srcById, DEFAULT_CLUSTER_CONFIG);
    const supportIds = supportArts.map((a) => a.id);
    for (const c of group) {
      const art = artById.get(c.articleId)!;
      const src = srcById.get(art.sourceId)!;
      if (c.type === 'party_claim') {
        // 당사자의 T1 발표여야 하고, 주어가 명시돼야 한다
        const subj = canonicalName(c.subject, dict);
        const own = supportArts.some((a) => {
          const s = srcById.get(a.sourceId)!;
          return s.tier === 'T1' && canonicalName(s.publisher, dict) === subj;
        });
        if (!own) {
          reject(c, 'not_party_source', '당사자의 공식 발표가 아님', supportIds);
          continue;
        }
      } else if (c.type === 'legal_stage') {
        const official = c.billId ? input.billStages?.[c.billId] : undefined;
        if (!official) {
          reject(c, 'unverifiable', '의안정보 API에 법안 단계가 없음', supportIds);
          continue;
        }
        if (official !== c.stage) {
          reject(c, 'legal_stage_mismatch', `기사: ${c.stage}, 의안정보: ${official}`, supportIds);
          continue;
        }
      } else if (c.type === 'event' || c.type === 'figure') {
        if (!hasT1 && indep < 2) {
          reject(c, 'insufficient_support', `T1 없음, 독립 T2 ${indep}곳`, supportIds);
          continue;
        }
      } else if (src.tier !== 'T1' && src.tier !== 'T2') {
        reject(c, 'insufficient_support', '근거 등급 부족', supportIds);
        continue;
      }
      verdicts.set(c.id, { claimId: c.id, passed: true, label: labelFor(c.type), supportingArticleIds: supportIds });
    }
  }

  // 사실 묶음 만들기
  const passed = claims.filter((c) => verdicts.get(c.id)?.passed);
  const factGroups = new Map<string, Claim[]>();
  for (const c of passed) {
    const k = `${issueOfArticle.get(c.articleId)}#${factKey(c, dict)}`;
    if (!factGroups.has(k)) factGroups.set(k, []);
    factGroups.get(k)!.push(c);
  }
  const tierRank = (c: Claim) => ({ T1: 0, T2: 1, T3: 2 })[srcById.get(artById.get(c.articleId)!.sourceId)!.tier];
  const facts: VerifiedFact[] = [...factGroups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, group]) => {
      const sorted = [...group].sort((a, b) => tierRank(a) - tierRank(b) || a.id.localeCompare(b.id));
      const rep = sorted[0];
      return {
        key: k,
        issueId: issueOfArticle.get(rep.articleId)!,
        label: labelFor(rep.type),
        claim: rep,
        claimIds: sorted.map((c) => c.id),
        evidence: sorted.map((c) => {
          const a = artById.get(c.articleId)!;
          return { claimId: c.id, articleId: a.id, sourceId: a.sourceId, url: a.url, text: c.evidence };
        }),
      };
    });

  // FR-19 이슈 최소 조건
  const factCount = new Map<string, number>();
  for (const f of facts) factCount.set(f.issueId, (factCount.get(f.issueId) ?? 0) + 1);
  const keptIssueIds: string[] = [];
  const removedIssueIds: string[] = [];
  for (const iss of input.issues) ((factCount.get(iss.id) ?? 0) >= MIN_FACTS_PER_ISSUE ? keptIssueIds : removedIssueIds).push(iss.id);

  return {
    verdicts: claims.map((c) => verdicts.get(c.id)!),
    facts: facts.filter((f) => keptIssueIds.includes(f.issueId)),
    keptIssueIds,
    removedIssueIds,
  };
}

function requiredMissing(c: Claim, article: Article): string[] {
  const m: string[] = [];
  const empty = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && !v.trim());
  if (c.type === 'figure') {
    if (empty(c.unit)) m.push('단위');
    if (empty(c.period)) m.push('기준 기간');
  }
  if (c.type === 'forecast') {
    if (empty(c.announcer)) m.push('발표 주체');
    if (empty(c.announcedAt)) m.push('발표일');
    if (empty(c.targetYear)) m.push('대상 연도');
  }
  if (c.type === 'survey') {
    if (empty(c.sampleSize)) m.push('표본 수');
    else if (!extractValuesWithEnglishDates(article.body ?? '').includes(String(c.sampleSize))) m.push('표본 수(원문에 없음)');
    if (empty(c.surveyPeriod)) m.push('조사 기간');
    if (empty(c.surveyor)) m.push('조사 주체');
  }
  if (c.type === 'legal_stage' && empty(c.stage)) m.push('법안 단계');
  return m;
}
