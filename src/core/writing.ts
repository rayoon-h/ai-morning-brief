// FR-21 작성 후 사실 검사, FR-22 분석 문장 제한
import type { VerifiedFact } from './claims';
import { extractLatinNames, extractValuesWithEnglishDates, findDictionaryNames, normalizeText, type NameDictionary } from './text';
import type { Claim, SentenceVerdict, WrittenSentence } from './types';

function claimText(c: Claim, evidence: string[]): string {
  return [c.subject, c.action, c.object, c.value, c.unit, c.period, c.targetYear, c.announcer, c.surveyor, c.surveyPeriod,
    c.sampleSize != null ? String(c.sampleSize) : '', c.stage, ...evidence]
    .filter(Boolean)
    .join(' \n ');
}

/** 단정 표현 → 그 표현을 쓸 수 있는 근거 조건 */
const ASSERTIONS: Array<{ word: RegExp; ok: (c: Claim) => boolean }> = [
  { word: /통과(했|됐|되었|한|된)/, ok: (c) => c.type === 'legal_stage' && ['본회의 통과', '공포', '시행'].includes(c.stage ?? '') },
  { word: /시행(했|됐|되었|한|된|에 들어)/, ok: (c) => (c.type === 'legal_stage' && c.stage === '시행') || /시행|take effect|in force/i.test(c.action) },
  { word: /출시(했|됐|되었|한|된)/, ok: (c) => /출시|launch|release|롤아웃|공개/i.test(`${c.action} ${c.evidence}`) && c.type !== 'forecast' },
];

export interface CheckContext {
  facts: VerifiedFact[];
  entities: NameDictionary;
}

/**
 * 문장의 숫자·날짜·고유명사가 인용한 주장 안에 있는지 본다.
 * 사실 문장: 인용한 주장 안에서만. 분석 문장: 같은 이슈의 통과한 주장 전체 안에서만.
 */
export function checkSentence(s: WrittenSentence, ctx: CheckContext): SentenceVerdict {
  const issueFacts = ctx.facts.filter((f) => f.issueId === s.issueId);
  const claimsById = new Map(issueFacts.flatMap((f) => f.claimIds.map((id) => [id, f] as const)));

  let pool: VerifiedFact[];
  if (s.kind === 'fact') {
    if (!s.claimIds.length) return { sentenceId: s.id, passed: false, reason: 'no_claim', detail: '사실 문장에 주장 id 없음' };
    const cited = s.claimIds.map((id) => claimsById.get(id));
    if (cited.some((c) => !c)) return { sentenceId: s.id, passed: false, reason: 'no_claim', detail: '통과하지 않은 주장 인용' };
    pool = [...new Set(cited as VerifiedFact[])];
  } else {
    pool = issueFacts;
  }
  const source = pool.map((f) => claimText(f.claim, f.evidence.map((e) => e.text))).join('\n');

  const have = new Set(extractValuesWithEnglishDates(source));
  const missing = [...new Set(extractValuesWithEnglishDates(s.text))].filter(
    (v) => !have.has(v) && !(/^M\d+$/.test(v) && [...have].some((h) => h.startsWith(v + 'D'))),
  );
  if (missing.length) return { sentenceId: s.id, passed: false, reason: 'unsupported_value', detail: missing.join(', ') };

  const srcNames = new Set(findDictionaryNames(source, ctx.entities));
  const newNames = findDictionaryNames(s.text, ctx.entities).filter((n) => !srcNames.has(n));
  const aliasSet = new Set(Object.entries(ctx.entities).flatMap(([k, v]) => [k, ...v].map(normalizeText)));
  const normSource = normalizeText(source);
  const newLatin = extractLatinNames(s.text).filter((n) => !aliasSet.has(normalizeText(n)) && !normSource.includes(normalizeText(n)));
  if (newNames.length || newLatin.length)
    return { sentenceId: s.id, passed: false, reason: 'unsupported_name', detail: [...newNames, ...newLatin].join(', ') };

  for (const a of ASSERTIONS) {
    if (a.word.test(s.text) && !pool.some((f) => a.ok(f.claim))) {
      return { sentenceId: s.id, passed: false, reason: 'assertion_mismatch', detail: `단정 표현: ${a.word.source}` };
    }
  }
  return { sentenceId: s.id, passed: true };
}

export function checkSentences(sentences: WrittenSentence[], ctx: CheckContext) {
  const verdicts = sentences.map((s) => checkSentence(s, ctx));
  const ok = new Set(verdicts.filter((v) => v.passed).map((v) => v.sentenceId));
  return { verdicts, kept: sentences.filter((s) => ok.has(s.id)) };
}
