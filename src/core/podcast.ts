// FR-37 팟캐스트 길이 제한, FR-38 대본 생성·재검사, 숫자 읽기 사전
import { extractValuesWithEnglishDates } from './text';

export const PODCAST_LENGTHS = [5, 10, 15, 30] as const;
export type PodcastMinutes = (typeof PODCAST_LENGTHS)[number];

/** 고른 이슈 수 → 만들 수 있는 최대 길이 (0이면 만들 수 없음) */
export function maxPodcastMinutes(issueCount: number): PodcastMinutes | 0 {
  if (issueCount <= 0) return 0;
  if (issueCount <= 2) return 5;
  if (issueCount <= 4) return 10;
  if (issueCount <= 6) return 15;
  return 30;
}

/** 길이마다 열려 있는지와, 잠겼다면 몇 건부터 열리는지 */
export function lengthOptions(issueCount: number) {
  const max = maxPodcastMinutes(issueCount);
  const unlockAt: Record<PodcastMinutes, number> = { 5: 1, 10: 3, 15: 5, 30: 7 };
  return PODCAST_LENGTHS.map((m) => ({ minutes: m, enabled: max >= m, unlockAt: unlockAt[m] }));
}

export function lockReason(issueCount: number): string {
  const max = maxPodcastMinutes(issueCount);
  if (max === 0) return '이슈를 1건 이상 골라야 만들 수 있어요.';
  const next = lengthOptions(issueCount).filter((o) => !o.enabled);
  const tail = next.map((o) => `${o.unlockAt}건 이상이면 ${o.minutes}분`).join(', ');
  return `고른 이슈가 ${issueCount}건이라 ${max}분까지 만들 수 있어요.${tail ? ` ${tail}이 열려요.` : ''}`;
}

export const CHARS_PER_MINUTE = 300;

// ── 대본 ──────────────────────────────────────────────────────────

export type Speaker = 'host' | 'analyst';
export const SPEAKER_LABEL: Record<Speaker, string> = { host: '사회자', analyst: '해설자' };

export interface ScriptTurn {
  speaker: Speaker;
  text: string;
}

export interface ScriptIssueInput {
  headline: string;
  what: string[];
  why: string | null;
  implication: string | null;
}

/** 검증된 요약 문장만으로 2인 대화 대본을 짠다 (결정적 템플릿). */
export function buildScript(issues: ScriptIssueInput[], minutes: number, rangeLabel: string): ScriptTurn[] {
  const turns: ScriptTurn[] = [
    { speaker: 'host', text: `AI 모닝 브리프입니다. ${rangeLabel} AI 소식 가운데 ${issues.length}가지를 골라 정리해 드릴게요.` },
  ];
  const ordinal = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'];
  issues.forEach((it, i) => {
    turns.push({ speaker: 'host', text: `${ordinal[i] ?? `${i + 1}번째`} 번째 소식입니다. ${it.headline}` });
    if (it.what.length) turns.push({ speaker: 'analyst', text: it.what.join(' ') });
    if (it.why) {
      turns.push({ speaker: 'host', text: '이게 왜 중요한가요?' });
      turns.push({ speaker: 'analyst', text: `제 해석으로는, ${it.why}` });
    }
    if (it.implication) {
      turns.push({ speaker: 'host', text: '그럼 우리는 무엇을 검토해야 할까요?' });
      turns.push({ speaker: 'analyst', text: it.implication });
    }
  });
  turns.push({ speaker: 'host', text: '오늘 브리프는 여기까지입니다. 모든 사실은 원문과 대조를 마친 내용이에요.' });
  return fitToLength(turns, minutes * CHARS_PER_MINUTE);
}

/** 목표 글자 수를 넘으면 뒤쪽 해설(왜 중요한가)부터 줄인다. 모자라면 그대로 둔다 (같은 말을 반복하지 않는다). */
function fitToLength(turns: ScriptTurn[], targetChars: number): ScriptTurn[] {
  const len = (t: ScriptTurn[]) => t.reduce((s, x) => s + x.text.length, 0);
  const out = [...turns];
  for (let i = out.length - 1; i > 0 && len(out) > targetChars * 1.1; i--) {
    if (out[i].text.startsWith('제 해석으로는') && out[i - 1]?.text === '이게 왜 중요한가요?') {
      out.splice(i - 1, 2);
      i--;
    }
  }
  return out;
}

/** FR-38: 요약 문장에 없는 숫자를 가진 턴은 지운다. 화자는 두 명뿐. */
export function checkScript(turns: ScriptTurn[], summaryTexts: string[]): { kept: ScriptTurn[]; removed: ScriptTurn[] } {
  const have = new Set(summaryTexts.flatMap((t) => extractValuesWithEnglishDates(t)));
  const kept: ScriptTurn[] = [];
  const removed: ScriptTurn[] = [];
  for (const t of turns) {
    const okSpeaker = t.speaker === 'host' || t.speaker === 'analyst';
    const vals = extractValuesWithEnglishDates(t.text);
    (okSpeaker && vals.every((v) => have.has(v)) ? kept : removed).push(t);
  }
  return { kept, removed };
}

// ── 숫자 읽기 사전 (TTS용) ────────────────────────────────────────

const DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL = ['', '십', '백', '천'];
const BIG = ['', '만', '억', '조'];

/** 정수를 한자어 수사로 읽는다: 2027 → 이천이십칠 */
export function readSinoKorean(n: number): string {
  if (n === 0) return '영';
  if (!Number.isFinite(n) || n < 0) return String(n);
  let out = '';
  let group = 0;
  while (n > 0) {
    const chunk = n % 10000;
    if (chunk) {
      let s = '';
      let c = chunk;
      for (let p = 0; c > 0; p++, c = Math.floor(c / 10)) {
        const d = c % 10;
        if (!d) continue;
        s = (d === 1 && p > 0 ? '' : DIGITS[d]) + SMALL[p] + s;
      }
      // "일만"은 "만"으로 읽는다
      if (group === 1 && chunk === 1) s = '';
      out = s + BIG[group] + out;
    }
    n = Math.floor(n / 10000);
    group++;
  }
  return out;
}

function readDecimal(s: string): string {
  const [i, f] = s.split('.');
  const intPart = readSinoKorean(Number(i.replace(/,/g, '')));
  if (!f) return intPart;
  return `${intPart} 점 ${[...f].map((d) => (d === '0' ? '영' : DIGITS[+d])).join('')}`;
}

/** 대본 문장의 숫자를 한국어 발음으로 바꾼다 */
export function toSpokenKorean(text: string): string {
  return text
    .replace(/(\d+(?:\.\d+)?)\s*%/g, (_, n) => `${readDecimal(n)} 퍼센트`)
    .replace(/\$\s?(\d+(?:\.\d+)?)\s*(billion|million)/gi, (_, n, u) => `${readDecimal(n)} ${u.toLowerCase() === 'billion' ? '빌리언' : '밀리언'} 달러`)
    .replace(/\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?/g, (m) => readDecimal(m));
}
