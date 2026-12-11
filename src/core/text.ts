// 문자열 정규화와 값 추출. 모두 순수 함수.

/** 공백·따옴표·전각 문자만 정규화한다 (FR-13). 대소문자도 맞춘다. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFKC') // 전각 → 반각
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″«»「」『』]/g, '"')
    .replace(/[\u00A0\u2000-\u200B\u3000]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function containsNormalized(haystack: string, needle: string): boolean {
  const n = normalizeText(needle);
  if (!n) return false;
  return normalizeText(haystack).includes(n);
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'is', 'are', 'was', 'were', 'with', 'by', 'at',
  'as', 'its', 'it', 'that', 'this', 'from', 'be', 'has', 'have', 'will', 'said', '밝혔다', '했다', '있다', '등',
  '및', '이', '그', '위해', '대한', '통해',
]);

/** 비교용 토큰. 한국어 조사는 끝 1~2자를 떼어 어간을 맞춘다. */
export function tokenize(s: string): string[] {
  const words = normalizeText(s)
    .replace(/[^\p{L}\p{N}%.$]+/gu, ' ')
    .split(' ')
    .filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    const t = stripJosa(w.replace(/^\.+|\.+$/g, ''));
    if (t.length < 2 || STOPWORDS.has(t)) continue;
    out.push(t);
  }
  return out;
}

const JOSA = ['으로', '에서', '에게', '까지', '부터', '이다', '은', '는', '이', '가', '을', '를', '의', '에', '와', '과', '도', '로', '만'];

function stripJosa(w: string): string {
  if (!/[가-힣]$/.test(w)) return w;
  for (const j of JOSA) {
    if (w.length > j.length + 1 && w.endsWith(j)) return w.slice(0, -j.length);
  }
  return w;
}

export function jaccard<T>(a: Iterable<T>, b: Iterable<T>): number {
  const A = new Set(a);
  const B = new Set(b);
  if (A.size === 0 && B.size === 0) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

// ── 값 추출과 값 사전 (FR-14, FR-15) ────────────────────────────────

const KO_UNITS: Record<string, number> = { 천: 1e3, 만: 1e4, 억: 1e8, 조: 1e12 };
const EN_UNITS: Record<string, number> = {
  thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, mn: 1e6, billion: 1e9, bn: 1e9, b: 1e9, trillion: 1e12, tn: 1e12,
};

/**
 * 문장에서 비교 가능한 값 토큰을 뽑는다.
 * - 숫자는 배수를 반영해 정규화: "20억 달러" → "2000000000", "$2 billion" → "2000000000"
 * - 연도: "2027년", "2027" → "2027"
 * - 퍼센트: "28%", "28 percent", "28퍼센트" → "28%"
 * - 반기·분기: "상반기" = "first half" → "H1"
 */
export function extractValues(s: string): string[] {
  const text = s.normalize('NFKC');
  const out: string[] = [];
  const consumed: Array<[number, number]> = [];
  const take = (re: RegExp, fn: (m: RegExpExecArray) => string | null) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const start = m.index;
      const end = start + m[0].length;
      if (consumed.some(([a, b]) => start < b && end > a)) continue;
      const v = fn(m);
      if (v !== null) {
        out.push(v);
        consumed.push([start, end]);
      }
    }
  };

  // 퍼센트
  take(/(\d+(?:\.\d+)?)\s*(?:%|퍼센트|percent|per cent)/gi, (m) => `${trimNum(m[1])}%`);
  // 한국어 배수 (예: 20억, 1조 2000억, 3천만)
  take(/(\d+(?:[.,]\d+)?)\s*(조|억|만|천)(?:\s*(\d+(?:[.,]\d+)?)\s*(억|만|천))?/g, (m) => {
    let v = toNum(m[1]) * KO_UNITS[m[2]];
    if (m[3] && m[4]) v += toNum(m[3]) * KO_UNITS[m[4]];
    return String(Math.round(v));
  });
  // 영어 배수 (예: $2 billion, 2bn, 1.5 million)
  take(/\$?\s?(\d+(?:[.,]\d+)?)\s*(thousand|million|billion|trillion|bn|mn|tn|[kmb])\b/gi, (m) => {
    return String(Math.round(toNum(m[1]) * EN_UNITS[m[2].toLowerCase()]));
  });
  // 연도
  take(/\b((?:19|20)\d{2})\s*년?/g, (m) => m[1]);
  // 반기·분기
  take(/상반기|first half|\bH1\b/gi, () => 'H1');
  take(/하반기|second half|\bH2\b/gi, () => 'H2');
  take(/([1-4])\s*분기|\bQ([1-4])\b|(first|second|third|fourth) quarter/gi, (m) => {
    const ord: Record<string, string> = { first: '1', second: '2', third: '3', fourth: '4' };
    return `Q${m[1] ?? m[2] ?? ord[m[3].toLowerCase()]}`;
  });
  // 월·일 (예: 11월, 12월 8일)
  take(/(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/g, (m) => (m[2] ? `M${+m[1]}D${+m[2]}` : `M${+m[1]}`));
  // 나머지 숫자
  take(/\d+(?:[.,]\d+)*/g, (m) => {
    const n = toNum(m[0]);
    return Number.isFinite(n) ? trimNum(String(n)) : null;
  });
  return out;
}

const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** 영어 날짜 표기(December 8, Dec. 8)도 값으로 뽑는다 */
export function extractValuesWithEnglishDates(s: string): string[] {
  const out = extractValues(s);
  const re = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const mi = MONTHS_EN.findIndex((x) => x.startsWith(m![1].toLowerCase()));
    out.push(`M${mi + 1}D${+m[2]}`, `M${mi + 1}`);
  }
  return out;
}

function toNum(s: string): number {
  // "1,200" → 1200, "1.5" → 1.5
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  return Number(s.replace(',', '.'));
}

function trimNum(s: string): string {
  const n = Number(s);
  return Number.isInteger(n) ? String(n) : String(n);
}

/** a의 모든 값이 b의 값 안에 있는지 (값 사전 적용). 없는 값 목록을 돌려준다. */
export function missingValues(claimText: string, evidence: string): string[] {
  const have = new Set(extractValuesWithEnglishDates(evidence));
  // 퍼센트 값은 숫자만으로도 일치로 보지 않는다. 연도는 "2027"이 근거에 있으면 통과.
  return unique(extractValuesWithEnglishDates(claimText)).filter((v) => !have.has(v) && !matchesLoosely(v, have));
}

function matchesLoosely(v: string, have: Set<string>): boolean {
  // "M12D8"를 요구할 때 근거에 같은 날이 있으면 통과, "M12"는 "M12D8"로도 통과
  if (/^M\d+$/.test(v)) return [...have].some((h) => h.startsWith(v + 'D'));
  return false;
}

export function unique<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/** 라틴 문자 고유명사 후보 (대문자로 시작하거나 대문자가 섞인 단어) */
export function extractLatinNames(s: string): string[] {
  const m = s.normalize('NFKC').match(/\b[A-Z][A-Za-z0-9]*(?:[-.][A-Za-z0-9]+)*\b/g) ?? [];
  return unique(m.filter((w) => w.length >= 2 && !LATIN_COMMON.has(w)));
}

const LATIN_COMMON = new Set(['AI', 'The', 'A', 'An', 'In', 'On', 'It', 'CEO', 'CTO', 'API', 'US', 'EU', 'UK', 'IT']);

/** 사전에 있는 이름(별칭 포함)을 찾아 대표 이름으로 돌려준다 */
export function findDictionaryNames(s: string, dict: NameDictionary): string[] {
  const t = normalizeText(s);
  const out: string[] = [];
  for (const [canonical, aliases] of Object.entries(dict)) {
    if ([canonical, ...aliases].some((a) => t.includes(normalizeText(a)))) out.push(canonical);
  }
  return out.sort();
}

export type NameDictionary = Record<string, string[]>;

/** 문자열 → 32비트 FNV-1a 해시 (id용, 암호용 아님) */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
